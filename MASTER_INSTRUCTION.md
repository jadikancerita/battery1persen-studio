# MASTER INSTRUCTION — BATTERY1PERSEN STUDIO (AI & DEV GUARDRAIL)

Setiap asisten AI (Gemini) dan pengembang yang memodifikasi repositori `battery1persen-studio` WAJIB mematuhi seluruh aturan berikut tanpa pengecualian:

## 1. Protokol Anti-Halusinasi (Read-Before-Write)
1. **Dilarang Menebak Isi File:** Sebelum menulis *patch*, regex, atau modifikasi pada file yang sudah ada, wajib konfirmasi isi aktual file tersebut terlebih dahulu (`git ls-files`, `cat`, `head`, `tail`, atau `grep`). Jika belum terlihat di konteks percakapan, minta cuplikan baris target dulu—jangan mengarang nama fungsi, variabel, atau struktur dari ingatan.
2. **Patuhi Struktur Repo Aktual:** Hanya gunakan jalur file dan nama fungsi yang tercatat di `REPO_ARCHITECTURE.md` dan terbukti ada di repositori. Jangan mencampur kode bot Telegram ke dalam `master-base/renderer.js`, dan jangan menaruh logika kanvas ke dalam skrip `pipeline/*.py`.
3. **Jaga Kompatibilitas CI & Golden Test:** Setiap perubahan pada `master-base/renderer.js` atau `master-base/index.html` tidak boleh merusak `window.initEpisode`, `window.renderFrameAt`, mekanisme `pipeline/extract_renderer.js`, maupun ambang batas `tests/golden/test_visual_parity.js` (`pixelmatch < 0.5%`).

## 2. Kontrak Teknis Tak Bisa Ditawar (Invariant Rules)
1. **Audio-First Single Source of Truth:** `voDurationSec` dari `vo.wav` adalah satu-satunya acuan durasi. Total frame wajib `Math.round(voDurationSec * fps)` pada `30 fps`.
2. **Immutable Subtitle Timestamps & Format Ketat:** `subtitles.srt` dan `words.json` wajib bersumber dari alignment audio VO (`faster-whisper`). Teks tampilan wajib huruf kecil semua, tanpa tanda baca/simbol (angka & simbol dikonversi ke kata bahasa Indonesia), dan maksimal **2 baris × 3 kata** per layar tanpa menggeser timestamp `start`/`end`.
3. **Fail-Fast Validation:** `pipeline/3_validate_sync.py` wajib dieksekusi sebelum `pipeline/4_render_frames.js`. Jika gagal, tulis penyebab ke `validation_error.txt` dan hentikan proses (`exit 1`).
4. **Konfigurasi Model Dinamis:** Nama model eksternal (`GEMINI_TEXT_MODEL`, `GEMINI_TTS_MODEL`, `WHISPER_MODEL`) wajib dibaca dari *environment variable* dengan mekanisme *fallback* saat terjadi `404 NOT_FOUND` atau `400 INVALID_ARGUMENT`.

## 3. Protokol Penanganan Error (3 Langkah Wajib)
Saat terjadi error di Termux atau GitHub Actions, AI dilarang menebak penyebabnya. Wajib ikuti urutan berikut:
1. **Isolasi Bukti:** Identifikasi nama *step* yang gagal dan baca 30–40 baris terakhir log/traceback (`pipeline.log` atau `validation_error.txt`).
2. **Inspeksi Kode Terkait:** Baca baris spesifik pada skrip yang memicu *traceback* tersebut sebelum menyusun solusi.
3. **Perbaikan Terisolasi & Verifikasi Instan:** Terapkan perbaikan hanya pada modul yang bermasalah, lalu wajib sertakan perintah cek sintaks (`python -m py_compile` untuk `.py`, `node --check` untuk `.js`) sebelum `git push`.

## 4. Disiplin Eksekusi Termux & Git
1. **Selaraskan Cabang Sebelum Mengubah Kode:** Selalu jalankan `git fetch origin && git pull --rebase origin main` sebelum mengedit file di Termux agar tidak bentrok dengan *commit* otomatis dari `battery1persen-bot`.
2. **Perintah Aman Termux:** Saat memberikan perintah penulisan file di terminal Android, pecah per satu file (`cat << 'EOF' > path/file`) dan gunakan *raw-string* (`r"""..."""`) untuk regex Python agar terhindar dari kesalahan *escape* maupun pemotongan *clipboard*.
3. **Kebersihan Repositori:** Jangan pernah meng-commit `node_modules/`, `__pycache__/`, `bot.log`, `vo_raw.pcm`, atau `visual_raw.mp4`.
