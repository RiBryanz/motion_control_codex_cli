import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:\\Users\\asus\\ruang';
const STATE_FILE = path.join(ROOT, 'server', 'crew-state.json');

const tasks = [
  {
    id: 'codex-lead',
    role: 'Lead Architect',
    provider: 'coarena',
    model: 'gpt-6-luna',
    sandbox: 'read-only',
    room: 'Workspace',
    state: 'Working',
    taskTitle: 'Planning Bakery Cafe Website architecture & division tasks',
    prompt: 'Kamu adalah Lead Architect. Susun rencana arsitektur dan pembagian tugas tim untuk membangun situs web Kafe Toko Roti (bakery.html). Definisikan komponen: Hero, Menu (Roti, Pastri, Kue, Kopi) + Harga, Spesial Harian, Galeri Produk, Form Kue Khusus, Ulasan, dan Kontak. Jawab maksimal 5 poin singkat tanpa menulis kode.'
  },
  {
    id: 'codex-researcher',
    role: 'Tech Researcher',
    provider: 'dahl',
    model: 'deepseek-ai/DeepSeek-V4-Flash-0731',
    sandbox: 'read-only',
    room: 'Workspace',
    state: 'Working',
    taskTitle: 'Researching warm bakery color palette, typography & menu data',
    prompt: 'Kamu adalah Tech Researcher. Susun spesifikasi desain UI/UX untuk bakery.html: (1) Palet warna hangat (cream, caramel, espresso) & tipografi elegan, (2) Data menu (Roti Panggang, Pastri, Kue, Kopi Spesialti) beserta harga Rupiah dan Spesial Harian, (3) Struktur responsif seluler. Jawab ringkas dalam poin spesifikasi tanpa membuat file.'
  },
  {
    id: 'codex-dev',
    role: 'Senior Developer',
    provider: 'openai-custom',
    model: 'gpt-6.1-sol',
    sandbox: 'workspace-write',
    room: 'Workspace',
    state: 'Working',
    taskTitle: 'Building standalone responsive bakery.html cafe website',
    prompt: 'Kamu adalah Senior Developer. Tulis langsung ke disk file C:\\Users\\asus\\ruang\\bakery.html berisi website Kafe Toko Roti & Kopi Spesialti yang hangat, elegan, dan ramah seluler (HTML5, CSS3, dan Vanilla JS dalam 1 file lengkap). Wajib ada: 1. Warna lembut hangat (cream/beige/warm brown/gold) & tipografi serif elegan + sans modern, 2. Hero section mengundang dengan fotografi makanan berkualitas tinggi (gunakan gambar Unsplash roti/pastri/kopi yang valid), 3. Menu interaktif dengan filter kategori (Roti Baru Dipanggang, Pastri, Kue, Kopi Spesialti) lengkap dengan harga dan tombol Pesan/Keranjang, 4. Bagian Menu Spesial Harian, 5. Galeri Produk visual, 6. Formulir Pemesanan Kue Khusus (Custom Cake Order) & modal ringkasan pesanan interaktif, 7. Ulasan Pelanggan, 8. Informasi Kontak, lokasi & jam buka. Pastikan langsung tersimpan di C:\\Users\\asus\\ruang\\bakery.html.'
  },
  {
    id: 'codex-reviewer',
    role: 'Code Reviewer',
    provider: 'tokenlab',
    model: 'DeepSeek-V4-Flash',
    sandbox: 'read-only',
    room: 'Workspace',
    state: 'Reviewing',
    taskTitle: 'Auditing bakery.html UI/UX, responsiveness & feature completeness',
    prompt: 'Kamu adalah Code Reviewer. Evaluasi standar kualitas untuk file bakery.html (warna hangat, tipografi elegan, kelengkapan menu & harga, galeri, spesial harian, form kue khusus, ulasan, kontak, dan tampilan mobile). Berikan maksimal 4 poin review singkat.'
  },
  {
    id: 'codex-qa',
    role: 'QA Engineer',
    provider: 'numes',
    model: 'deepseek/deepseek-v4.1-flash:free',
    sandbox: 'workspace-write',
    room: 'Workspace',
    state: 'Working',
    taskTitle: 'Verifying bakery.html deliverable and interactive ordering flow',
    prompt: 'Kamu adalah QA Engineer. Cek apakah file C:\\Users\\asus\\ruang\\bakery.html sudah ada di disk dan memiliki semua bagian (menu + harga, spesial harian, galeri, form kue khusus, ulasan, kontak, serta ramah seluler). Jika sudah lengkap, jangan ubah kodenya dan cukup laporkan QA PASSED beserta ukuran file.'
  }
];

function updateOfficeState(activeAgentId, statusMap) {
  try {
    const agentsState = {};
    for (const t of tasks) {
      const st = statusMap[t.id] || { state: 'Idle', room: 'Lounge', currentTask: null };
      agentsState[t.id] = {
        state: st.state,
        room: st.room,
        currentTask: st.currentTask,
        updatedAt: new Date().toISOString()
      };
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), agents: agentsState }, null, 2), 'utf8');
  } catch (err) {
    console.error('State write error:', err.message);
  }
}

function runAgent(agent) {
  return new Promise((resolve) => {
    const promptFile = path.join(ROOT, `_temp_prompt_${agent.id}.txt`);
    fs.writeFileSync(promptFile, agent.prompt, 'utf8');

    const cmd = `C:\\Users\\asus\\AppData\\Roaming\\npm\\codex.cmd exec --skip-git-repo-check -C "${ROOT}" -s ${agent.sandbox} -c web_search="disabled" -c model_provider="${agent.provider}" -m "${agent.model}" - < "${promptFile}"`;

    console.log(`\n========================================`);
    console.log(`[START] ${agent.role} (${agent.id})`);
    console.log(`Provider: ${agent.provider} | Model: ${agent.model}`);
    console.log(`Task: ${agent.taskTitle}`);
    console.log(`========================================`);

    // Timeout 10 menit (600.000 ms) agar penulisan file website komprehensif tidak terputus
    exec(cmd, { timeout: 600000, maxBuffer: 15 * 1024 * 1024 }, (error, stdout, stderr) => {
      try { fs.unlinkSync(promptFile); } catch {}
      if (error) {
        console.error(`[ERROR] ${agent.id}:`, error.message);
        if (stderr) console.error(`[STDERR]:`, stderr.slice(-600));
        resolve({ ok: false, output: stderr || error.message });
      } else {
        const cleanOut = stdout.trim();
        console.log(`[DONE] ${agent.id} Output:\n${cleanOut.slice(-1000)}\n`);
        resolve({ ok: true, output: cleanOut });
      }
    });
  });
}

async function main() {
  const statusMap = {};
  console.log('Memulai Orkestrasi 5-Agent Multi-Provider untuk Proyek Bakery Cafe Website...');
  
  for (const agent of tasks) {
    statusMap[agent.id] = { state: agent.state, room: agent.room, currentTask: agent.taskTitle };
    updateOfficeState(agent.id, statusMap);

    const res = await runAgent(agent);

    statusMap[agent.id] = {
      state: 'Idle',
      room: 'Lounge',
      currentTask: res.ok ? `Done: ${agent.taskTitle}` : `Error: ${agent.taskTitle}`
    };
    updateOfficeState(null, statusMap);
  }

  console.log('\n[SELESAI] Seluruh 5 Agent telah menyelesaikan tugasnya.');
  if (fs.existsSync(path.join(ROOT, 'bakery.html'))) {
    const stat = fs.statSync(path.join(ROOT, 'bakery.html'));
    console.log(`[VERIFIKASI] File bakery.html berhasil dibuat (${stat.size} bytes).`);
  } else {
    console.log('[PERINGATAN] File bakery.html belum ditemukan.');
  }
}

main();