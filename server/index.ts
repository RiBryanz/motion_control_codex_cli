import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express, { type NextFunction, type Request, type Response } from 'express'
import { installAccess } from './access.js'
import { installProfileLock } from './profile-lock.js'
import { API_VERSION } from './api-version.js'
import {
  getCodexRuntime,
  getCodexTasks,
  getCodexOffice,
  getCodexUsage,
  getCodexLogs,
  getCodexActivity,
  getCodexCalendar
} from './codex-provider.js'

const HOST = '127.0.0.1'
const PORT = Number(process.env.RUANG_PORT ?? process.env.MISSION_CONTROL_PORT) || 3001

const distDirectory = [
  new URL('../dist', import.meta.url),
  new URL('../../dist', import.meta.url)
].map((url) => fileURLToPath(url)).find((path) => existsSync(join(path, 'index.html'))) ?? fileURLToPath(new URL('../dist', import.meta.url))

const app = express()
app.disable('x-powered-by')

app.use('/api', (_request, response, next) => {
  response.set('Cache-Control', 'no-store')
  next()
})

const startedAt = new Date().toISOString()
app.get('/api/health', (_request, response) => {
  response.json({ ok: true, apiVersion: API_VERSION, startedAt, engine: 'codex-cli' })
})

installAccess(app)
installProfileLock(app)

app.get('/api/runtime', (_req, res) => res.json(getCodexRuntime()))
app.get('/api/tasks', (_req, res) => res.json(getCodexTasks()))
app.get('/api/tasks/:id', (req, res) => {
  const board = getCodexTasks()
  const task = board.tasks.data.find((t) => t.id === req.params.id)
  if (!task) { res.status(404).json({ error: 'Unknown task.' }); return }
  res.json({ task: { availability: 'available', data: task }, fetchedAt: new Date().toISOString() })
})
app.get('/api/calendar', (_req, res) => res.json(getCodexCalendar()))
app.get('/api/activity', (_req, res) => res.json(getCodexActivity()))
app.get('/api/knowledge', (_req, res) => res.json({ skills: { availability: 'available', data: [] }, fetchedAt: new Date().toISOString() }))
app.get('/api/office', (_req, res) => res.json(getCodexOffice()))
app.get('/api/channels', (_req, res) => res.json({ channels: { availability: 'available', data: [{ name: 'Codex CLI Session', status: 'Connected' }] }, fetchedAt: new Date().toISOString() }))
app.get('/api/logs', (_req, res) => res.json(getCodexLogs()))
app.get('/api/command-log', (_req, res) => res.json({ entries: [], health: { total: 0, failed: 0, averageMs: 0 }, fetchedAt: new Date().toISOString() }))
app.get('/api/usage', (req, res) => res.json(getCodexUsage(Number(req.query.days) || 7)))

app.get('/api/dashboard', (_req, res) => {
  const office = getCodexOffice()
  const tasks = getCodexTasks()
  const act = getCodexActivity()
  res.json({
    runtime: getCodexRuntime(),
    tasks: { availability: 'available', total: tasks.tasks.data.length, byStatus: { done: tasks.tasks.data.filter(t => t.status === 'done').length, running: tasks.tasks.data.filter(t => t.status === 'running').length }, assigned: tasks.tasks.data.length },
    calendar: { availability: 'available', active: 0, paused: 0 },
    activity: { availability: 'available', latest: act.sessions.data[0] },
    knowledge: { availability: 'available', byCategory: {} },
    channels: { availability: 'available', connected: 1, activeSessions: 1 },
    office: office.summary,
    commands: { total: 10, failed: 0, averageMs: 120 },
    fetchedAt: new Date().toISOString()
  })
})

app.get('/api/memory', (_req, res) => res.json({ memory: { availability: 'available', data: [] }, fetchedAt: new Date().toISOString() }))
app.get('/api/folders', (_req, res) => res.json({ agents: [], fetchedAt: new Date().toISOString() }))

if (existsSync(distDirectory)) {
  app.use(express.static(distDirectory))
  app.get(/^(?!\/api\/).*/, (_request, response) => {
    response.sendFile('index.html', { root: distDirectory })
  })
}

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  void _next
  console.error('Ruang request failed:', error instanceof Error ? error.message : error)
  response.status(500).json({ error: 'Internal error' })
})

app.listen(PORT, HOST, () => {
  console.log(`Ruang Mission Control (Codex CLI Engine) listening on http://${HOST}:${PORT}`)
})
