# Ruang · Codex CLI 3D Mission Control

3D Virtual Office & Mission Control yang telah diadaptasi untuk berjalan di **Windows** menggunakan **Codex CLI (`codex-cli`)** dengan arsitektur multi-agent multi-provider.

## Arsitektur 5 Agent Multi-Provider

1. **Lead Architect (`codex-lead`)**: Perencana & orkestrator (Provider: Coarena / `gpt-6-luna`).
2. **Tech Researcher (`codex-researcher`)**: Analisis & investigasi (Provider: Dahl / `deepseek-ai/DeepSeek-V4-Flash-0731`).
3. **Senior Developer (`codex-dev`)**: Eksekusi kode & implementasi (Provider: OpenAI / `gpt-6.1-sol`).
4. **Code Reviewer (`codex-reviewer`)**: Verifikasi kualitas & audit (Provider: TokenLab / `DeepSeek-V4-Flash` via Port 4000).
5. **QA Engineer (`codex-qa`)**: Pengujian fungsional & verifikasi artefak (Provider: Numes / `nemotron-3-ultra-550b-a55b:free` via Port 4002).

## Fitur Utama

- **3D Spatial Mapping**: Ruang kerja 3D interaktif (Desks, Lounge, Meeting Room, Game Room) yang mencerminkan status real-time tiap agent.
- **Kanban Task Board**: Visualisasi tugas multi-agent tersinkronisasi.
- **Token & Cost Monitoring**: Agregasi penggunaan token dan riwayat komputasi dari database SQLite.
- **Autonomous Pipeline**: Orkestrasi multi-agent mandiri via `crew-orchestrator.mjs`.

## Cara Menjalankan

### 1. Jalankan Background Adapter (PM2)
```powershell
pm2 resurrect
```

### 2. Jalankan Server Mission Control
```powershell
npm run dev
```
Akses UI Mission Control di: `http://127.0.0.1:3001` (atau port Vite `http://localhost:5173`).

### 3. Jalankan Eksekusi Tim Multi-Agent
```powershell
node crew-orchestrator.mjsP
```

## Lisensi
MIT License © yugienugraha / Adapted for Codex CLI by RiBryanz.