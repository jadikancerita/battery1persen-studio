# MASTER INSTRUCTION — BATTERY1PERSEN STUDIO (GUARDRAIL)

1. **Read-Before-Write (Anti-Halusinasi):** Dilarang menebak isi file atau menulis *patch* sebelum membaca bagian file terkait (`git ls-files`, `cat`, `head`, `tail`, `grep`).
2. **Patuhi Struktur Repo (`REPO_ARCHITECTURE.md`):** Gunakan hanya jalur file, nama fungsi (`initEpisode`, `renderFrameAt`, `validateSyncIntegrity`), dan enum yang ada di repositori.
3. **Invariant Rules:**
   - `voDurationSec` dari `vo.wav` adalah satu-satunya sumber durasi (`totalFrames = Math.round(voDurationSec * 30)`).
   - `subtitles.srt` & `words.json` wajib dari ASR (`faster-whisper`) dengan timestamp *immutable*, huruf kecil semua, tanpa tanda baca/simbol, maksimal **2 baris × 3 kata** per layar.
   - `pipeline/3_validate_sync.py` wajib berjalan sebelum `pipeline/4_render_frames.js` (*fail-fast*).
4. **Protokol Error (3 Langkah):** (1) Baca 30–40 baris terakhir log error (`pipeline.log` / `validation_error.txt`), (2) Inspeksi baris skrip pemicu *traceback*, (3) Perbaiki terisolasi lalu uji sintaks (`python -m py_compile` / `node --check`) sebelum `git push`.
5. **Disiplin Termux & Git:** Selalu `git pull --rebase origin main` sebelum mengedit, pecah perintah penulisan file dalam blok pendek, dan jaga `.gitignore` (`node_modules/`, `__pycache__/`, `bot.log`, `vo_raw.pcm`, `visual_raw.mp4`).
