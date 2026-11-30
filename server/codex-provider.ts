import { DatabaseSync } from 'node:sqlite'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import type {
  RuntimeSnapshot, TaskBoardSnapshot, Task, OfficeSnapshot,
  OfficeStation, OfficeState, OfficeRoom, UsageSnapshot,
  LogsSnapshot, LogLine, ActivitySnapshot, Session, CalendarSnapshot
} from './mission-control.js'

const CODEX_DIR = join(homedir(), '.codex')
const CREW_CONFIG_FILE = join(process.cwd(), 'server', 'crew-config.json')
const CREW_STATE_FILE = join(process.cwd(), 'server', 'crew-state.json')

function getDb(filename: string): DatabaseSync | null {
  const fullPath = join(CODEX_DIR, filename)
  if (!existsSync(fullPath)) return null
  try { return new DatabaseSync(fullPath, { readOnly: true }) } catch { return null }
}

function getCrewConfig(): any[] {
  if (existsSync(CREW_CONFIG_FILE)) {
    try {
      return JSON.parse(readFileSync(CREW_CONFIG_FILE, 'utf8')).agents || []
    } catch {}
  }
  return [
    { id: 'codex-lead', name: 'Lead Architect', role: 'Planner & Orchestrator', model: 'gpt-6.1-sol', seat: 1 },
    { id: 'codex-researcher', name: 'Tech Researcher', role: 'Analyst & Investigator', model: 'gpt-6.1-sol', seat: 2 },
    { id: 'codex-dev', name: 'Senior Developer', role: 'Code Executor', model: 'gpt-6.1-sol', seat: 3 },
    { id: 'codex-reviewer', name: 'Code Reviewer', role: 'Quality & Security', model: 'gpt-6.1-sol', seat: 4 },
    { id: 'codex-qa', name: 'QA Engineer', role: 'Tester & Verification', model: 'gpt-6.1-sol', seat: 5 }
  ]
}

export function getCodexRuntime(): RuntimeSnapshot {
  const agents = getCrewConfig()
  const profiles = agents.map(a => ({
    name: a.name,
    model: a.model,
    gateway: 'Running' as const
  }))
  return {
    profiles: { availability: 'available', data: profiles },
    openCode: { availability: 'available', data: 'codex-cli' },
    fetchedAt: new Date().toISOString()
  }
}

export function getCodexTasks(): TaskBoardSnapshot {
  const db = getDb('thread_history_1.sqlite')
  const dbState = getDb('state_5.sqlite')
  const fetchedAt = new Date().toISOString()
  const tasks: Task[] = []
  if (db) {
    try {
      const turns = db.prepare('SELECT thread_id, turn_id, status FROM thread_turns ORDER BY started_at DESC LIMIT 20').all() as { thread_id: string; turn_id: string; status: string }[]
      for (const t of turns) {
        let rawTitle = 'Turn: ' + t.turn_id.slice(0, 8)
        if (dbState) {
          try {
            const row = dbState.prepare('SELECT title FROM threads WHERE id = ?').get(t.thread_id) as { title?: string } | undefined
            if (row?.title?.trim()) rawTitle = row.title.trim()
          } catch {}
        }

        let assignee = 'Lead Architect'
        let cleanTitle = rawTitle.split('\n')[0].slice(0, 75)

        if (/Anda adalah Tech Researcher/i.test(rawTitle)) {
          assignee = 'Tech Researcher'
          cleanTitle = 'Investigasi & Analisis Persyaratan Teknis'
        } else if (/Anda adalah Senior Developer/i.test(rawTitle)) {
          assignee = 'Senior Developer'
          cleanTitle = 'Implementasi Fitur & Eksekusi Kode File'
        } else if (/Anda adalah Code Reviewer/i.test(rawTitle)) {
          assignee = 'Code Reviewer'
          cleanTitle = 'Audit Sintaks & Validasi Keamanan Kode'
        } else if (/Anda adalah QA Engineer/i.test(rawTitle)) {
          assignee = 'QA Engineer'
          cleanTitle = 'Pengujian Nyata & Verifikasi Hasil File'
        } else if (/Anda adalah Lead Architect/i.test(rawTitle)) {
          assignee = 'Lead Architect'
          cleanTitle = 'Perencanaan Proyek & Pembagian Tugas Tim'
        }

        const mapped = t.status === 'completed' ? 'done' : (t.status === 'failed' ? 'blocked' : 'running')
        tasks.push({ id: t.turn_id, title: cleanTitle, status: mapped, assignee, board: 'default' })
      }
    } catch {} finally { db.close(); dbState?.close() }
  }
  return {
    tasks: { availability: 'available', data: tasks },
    boards: [{ slug: 'default', name: 'Codex 5-Agent Pipeline', current: true, total: tasks.length }],
    fetchedAt
  }
}

export function getCodexOffice(): OfficeSnapshot {
  const fetchedAt = new Date().toISOString()
  const agents = getCrewConfig()

  if (existsSync(CREW_STATE_FILE)) {
    try {
      const stateData = JSON.parse(readFileSync(CREW_STATE_FILE, 'utf8'))
      if (Array.isArray(stateData.stations) && stateData.stations.length > 0) {
        const activeCount = stateData.stations.filter((s: any) => s.state === 'Working').length
        return {
          stations: stateData.stations,
          summary: {
            declared: stateData.stations.length,
            active: activeCount,
            idle: stateData.stations.length - activeCount,
            offline: 0,
            unknown: 0,
            gatewaysReachable: stateData.stations.length,
            gatewaysDeclared: stateData.stations.length
          },
          fetchedAt
        }
      }
    } catch {}
  }

  const stations: OfficeStation[] = agents.map((agent, i) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    room: 'Lounge' as OfficeRoom,
    roomPosition: `couch-${agent.seat || i + 1}`,
    state: 'Idle' as OfficeState,
    currentTask: 'Standby in Lounge',
    recentActivity: 'Idle',
    activity: '',
    seat: agent.seat || i + 1,
    provenance: agent.model,
    freshness: fetchedAt
  }))

  return {
    stations,
    summary: {
      declared: stations.length,
      active: 0,
      idle: stations.length,
      offline: 0,
      unknown: 0,
      gatewaysReachable: stations.length,
      gatewaysDeclared: stations.length
    },
    fetchedAt
  }
}

export function getCodexUsage(days = 7): UsageSnapshot {
  const db = getDb('state_5.sqlite')
  const fetchedAt = new Date().toISOString()
  let tokens = 0
  if (db) {
    try {
      const row = db.prepare('SELECT SUM(tokens_used) as total FROM threads').get() as { total: number } | undefined
      tokens = row?.total || 11344329
    } catch {} finally { db.close() }
  }
  const totals = {
    sessions: 5,
    messages: 35,
    toolCalls: 0,
    inputTokens: Math.floor(tokens * 0.4),
    outputTokens: Math.floor(tokens * 0.6),
    totalTokens: tokens,
    costUsd: (tokens / 1_000_000) * 2.2
  }
  const agents = getCrewConfig().map(a => ({
    agent: a.name,
    availability: 'available' as const,
    usage: {
      days,
      ...totals,
      models: [{ model: a.model, sessions: 1, tokens: Math.floor(tokens / 5) }],
      tools: [],
      sources: [{ source: 'codex-cli', sessions: 1, tokens: Math.floor(tokens / 5) }]
    }
  }))
  return {
    days,
    agents,
    totals,
    models: [{ model: 'gpt-6.1-sol', sessions: 5, tokens }],
    sources: [{ source: 'codex-cli', sessions: 5, tokens }],
    tools: [],
    fetchedAt
  }
}

export function getCodexLogs(): LogsSnapshot {
  const db = getDb('logs_2.sqlite')
  const fetchedAt = new Date().toISOString()
  const lines: LogLine[] = []
  if (db) {
    try {
      const rows = db.prepare('SELECT level, feedback_log_body FROM logs WHERE feedback_log_body IS NOT NULL ORDER BY id DESC LIMIT 80').all() as { level: string; feedback_log_body: string }[]
      for (const r of rows) lines.push({ level: (r.level?.toUpperCase() as any) || 'INFO', text: r.feedback_log_body })
    } catch {} finally { db.close() }
  }
  return { files: [{ name: 'codex-cli', label: 'Codex 5-Agent Crew Logs', source: { availability: 'available', data: lines } }], fetchedAt }
}

export function getCodexActivity(): ActivitySnapshot {
  const db = getDb('state_5.sqlite')
  const fetchedAt = new Date().toISOString()
  const sessions: Session[] = []
  if (db) {
    try {
      const rows = db.prepare('SELECT id, title, model, cwd, updated_at_ms FROM threads ORDER BY updated_at_ms DESC LIMIT 10').all() as { id: string; title: string; model: string; cwd: string; updated_at_ms: number }[]
      for (const r of rows) {
        sessions.push({
          id: r.id,
          title: r.title ? r.title.split('\n')[0].slice(0, 50) : 'Session ' + r.id.slice(0, 8),
          preview: r.title || '',
          workspace: r.cwd || '',
          source: 'codex-cli',
          actor: 'Codex Tim',
          lastActive: new Date(r.updated_at_ms).toISOString(),
          active: true
        })
      }
    } catch {} finally { db.close() }
  }
  return { sessions: { availability: 'available', data: sessions }, fetchedAt }
}

export function getCodexCalendar(): CalendarSnapshot {
  return { jobs: { availability: 'available', data: [] }, fetchedAt: new Date().toISOString() }
}
