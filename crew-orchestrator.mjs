import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const CREW_CONFIG_FILE = join(process.cwd(), 'server', 'crew-config.json');
const CREW_STATE_FILE = join(process.cwd(), 'server', 'crew-state.json');
const CODEX_BIN = 'C:\\Users\\asus\\AppData\\Roaming\\npm\\codex.cmd';

const crewConfig = JSON.parse(readFileSync(CREW_CONFIG_FILE, 'utf8'));
const agents = crewConfig.agents;

function updateAgentState(activeAgentId, state, taskDescription) {
  const stations = agents.map((agent) => {
    const isActive = agent.id === activeAgentId;
    return {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      room: isActive ? 'Workspace' : 'Lounge',
      roomPosition: isActive ? `desk-${agent.seat}` : `couch-${agent.seat}`,
      state: isActive ? state : 'Idle',
      currentTask: isActive ? taskDescription : 'Standby in Lounge',
      recentActivity: isActive ? `${agent.name} is ${state.toLowerCase()} on ${taskDescription}` : 'Idle',
      activity: isActive ? `${agent.name} executing task` : '',
      seat: agent.seat,
      provenance: `${agent.profile || 'default'}:${agent.model}`,
      freshness: new Date().toISOString()
    };
  });

  const statePayload = {
    stations,
    summary: {
      declared: stations.length,
      active: stations.filter(s => s.state === 'Working').length,
      idle: stations.filter(s => s.state === 'Idle').length,
      offline: 0,
      unknown: 0,
      gatewaysReachable: stations.length,
      gatewaysDeclared: stations.length
    },
    fetchedAt: new Date().toISOString()
  };

  writeFileSync(CREW_STATE_FILE, JSON.stringify(statePayload, null, 2), 'utf8');
}

function runAgent(agent, prompt) {
  console.log(`\n======================================================`);
  console.log(`[AGENT START] ${agent.name} (${agent.role})`);
  console.log(`[PROFILE / MODEL] ${agent.profile || 'default'} / ${agent.model}`);
  console.log(`======================================================`);

  updateAgentState(agent.id, 'Working', `Menjalankan peran ${agent.role}`);

  const tempFile = join(process.cwd(), `_temp_prompt_${agent.id}.txt`);
  const formattedPrompt = `Anda adalah ${agent.name} (${agent.role}).\nTugas: ${prompt}`;
  writeFileSync(tempFile, formattedPrompt, 'utf8');

  try {
    const sandbox = agent.sandbox || 'read-only';
    const profileFlag = agent.profile ? `-p ${agent.profile}` : '';
    const cmd = `"${CODEX_BIN}" exec --skip-git-repo-check ${profileFlag} -s ${sandbox} -m "${agent.model}" - < "${tempFile}"`;
    const output = execSync(cmd, {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 300000
    });
    console.log(output);
    return output;
  } catch (error) {
    console.error(`[AGENT ERROR] ${agent.name}:`, error.stderr || error.message);
    throw error;
  } finally {
    try { unlinkSync(tempFile); } catch {}
    updateAgentState(agent.id, 'Idle', 'Tugas selesai');
  }
}

async function runPipeline(userPrompt) {
  console.log(`\n======================================================`);
  console.log(`[PIPELINE START] 5-Agent Multi-Model Execution`);
  console.log(`[USER PROMPT] ${userPrompt}`);
  console.log(`======================================================`);

  const leadAgent = agents.find(a => a.id === 'codex-lead');
  const researcherAgent = agents.find(a => a.id === 'codex-researcher');
  const devAgent = agents.find(a => a.id === 'codex-dev');
  const reviewerAgent = agents.find(a => a.id === 'codex-reviewer');
  const qaAgent = agents.find(a => a.id === 'codex-qa');

  // Step 1: Lead Architect
  const planPrompt = `User Prompt: "${userPrompt}"\nBuat rencana teknis, arsitektur, dan rincian instruksi untuk tim. Format ringkas dan terstruktur.`;
  const leadPlan = runAgent(leadAgent, planPrompt);

  // Step 2: Tech Researcher
  const researchPrompt = `Berdasarkan rencana arsitek berikut:\n${leadPlan}\nLakukan analisis kelayakan teknis, dependensi, dan rekomendasi struktur data.`;
  const researchAnalysis = runAgent(researcherAgent, researchPrompt);

  // Step 3: Senior Developer
  const devPrompt = `Berdasarkan rencana:\n${leadPlan}\nDan rekomendasi riset:\n${researchAnalysis}\nLakukan implementasi langsung berupa kode/file nyata sesuai instruksi.`;
  const devCode = runAgent(devAgent, devPrompt);

  // Step 4: Code Reviewer
  const reviewPrompt = `Periksa dan audit hasil kerja developer berikut:\n${devCode}\nValidasi sintaks, keamanan, dan kualitas struktur.`;
  const reviewFeedback = runAgent(reviewerAgent, reviewPrompt);

  // Step 5: QA Engineer
  const qaPrompt = `Audit review:\n${reviewFeedback}\nLakukan verifikasi integritas file yang dibuat di workspace, tes parsing/validitas file tersebut, dan konfirmasi kelayakan final.`;
  const qaResult = runAgent(qaAgent, qaPrompt);

  console.log(`\n======================================================`);
  console.log(`[PIPELINE COMPLETED] All 5 multi-model agents finished successfully!`);
  console.log(`======================================================`);
}

const promptArg = process.argv.slice(2).join(' ') || 'Buat file status-tim.json berisi status kesehatan modul sistem';
runPipeline(promptArg);