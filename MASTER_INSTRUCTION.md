# MASTER INSTRUCTION — BATTERY1PERSEN STUDIO (GUARDRAIL)

1. **Zero-Paste Workflow (Jangan Menyuruh Tempel Output):** Dilarang menyuruh pengguna menyalin-tempel hasil output terminal (`cat`, `ls`, `sed`, `grep`) ke chat untuk sekadar inspeksi kode. Gunakan skrip Python/Node mandiri yang membaca dan memvalidasi isi file langsung di lokal sebelum memodifikasi, lalu mencetak status ringkas (`[OK]` / `[ERR]`). Output terminal hanya diminta jika benar-benar terjadi error saat eksekusi.
2. **Anti-Halusinasi & Verifikasi Lokal:** Di dalam skrip pembaruan, wajib pastikan pola/simbol target benar-benar ditemukan sebelum menulis perubahan (gagal = batalkan penulisan dan laporkan baris tidak cocok), serta jangan mengarang nama file, fungsi (`initEpisode`, `renderFrameAt`, `validateSyncIntegrity`), atau enum di luar `REPO_ARCHITECTURE.md`.
3. **Invariant Rules:**
   - `voDurationSec` dari `vo.wav` adalah satu-satunya sumber durasi (`totalFrames = Math.round(voDurationSec * 30)`).
   - `subtitles.srt` & `words.json` wajib dari ASR (`faster-whisper`) dengan timestamp *immutable*, huruf kecil semua, tanpa tanda baca/simbol, maksimal **2 baris × 3 kata** per layar.
   - `pipeline/3_validate_sync.py` wajib berjalan sebelum `pipeline/4_render_frames.js` (*fail-fast*).
4. **Protokol Error:** Hanya saat terjadi kegagalan nyata, minta 20–30 baris terakhir log/traceback (`pipeline.log` atau `validation_error.txt`), perbaiki secara terisolasi, dan verifikasi sintaks (`python -m py_compile` / `node --check`) sebelum `git push`.
5. **Disiplin Termux & Git:** Selalu `git pull --rebase origin main` sebelum mengedit, batasi setiap blok perintah terminal maksimal ~45 baris agar tidak terpotong *clipboard* Android, dan jaga `.gitignore` (`node_modules/`, `__pycache__/`, `bot.log`, `vo_raw.pcm`, `visual_raw.mp4`).
