# battery1persen-studio — Arsitektur & Struktur Repositori

Repositori ini menggunakan arsitektur **Audio-First Deterministic Pipeline** untuk memproduksi video vertikal `1080x1920` (30 fps) dengan sinkronisasi suara (`vo.wav`), subtitle (`subtitles.srt`), dan animasi kanvas (`master-base/renderer.js`) yang identik antara pratinjau lokal dan render *headless* GitHub Actions.

## 1. Pohon Direktori Aktual & Peran Modul

```text
battery1persen-studio/
├── .gitignore                          # Pengecualian cache, log lokal, dan berkas sementara render
├── REPO_ARCHITECTURE.md                # Peta struktur repositori & kontrak antarmuka (dokumen ini)
├── MASTER_INSTRUCTION.md               # Aturan operasional wajib & guardrail anti-halusinasi AI
├── worker.js                           # Webhook & orkestrator serverless (Cloudflare Worker)
├── wrangler.toml                       # Konfigurasi deployment Cloudflare Worker
├── .github/
│   └── workflows/
│       ├── produce-episode.yml         # Workflow utama produksi episode end-to-end
│       └── golden-test.yml             # Workflow CI uji regresi piksel (pixelmatch < 0.5%)
├── master-base/
│   ├── index.html                      # Host DOM bersih (canvas 540x960; overlay nonaktif saat headless)
│   ├── renderer.js                     # Mesin visual deterministik (initEpisode, renderFrameAt)
│   ├── assets_library.json             # Registry parameter pose, shot, prop, dan palet warna
│   └── fonts/
│       └── PatrickHand-Regular.ttf     # Font lokal bundel agar render bebas ketergantungan CDN
├── pipeline/
│   ├── requirements.txt                # Dependensi Python (google-genai, faster-whisper, numpy, scipy)
│   ├── package.json                    # Dependensi Node.js (playwright, pixelmatch, pngjs)
│   ├── package-lock.json               # Kunci versi dependensi Node.js
│   ├── extract_renderer.js             # Verifikator integritas & ekstraksi renderer.js dari reference
│   ├── 1_generate_script_vo.py         # Generator/loader script.md, vo.wav, meta.json, audio_envelope.json
│   ├── 2_subtitle_engine.py            # ASR faster-whisper -> subtitles.srt & words.json (maks 2x3 kata)
│   ├── 3_validate_sync.py              # Fail-Fast Sync Gate SEBELUM proses render frame dimulai
│   ├── 4_render_frames.js              # Loop render deterministik frame-by-frame via Playwright
│   ├── 5_mux_ffmpeg.sh                 # Penggabungan visual_raw.mp4 + vo.wav -> battery1persen_epXXX.mp4
│   └── 6_telegram_notify.py            # Pelaporan status started, failed (beserta traceback), dan MP4
├── bot/
│   ├── telegram_bot.py                 # Handler perintah & interaksi bot Telegram
│   └── telegram_trigger_bot.py         # Pemicu workflow & pengunggah input naskah/VO
├── reference/
│   └── battery1persen_Master_Base_Studio_v6.html  # Referensi visual kanonik v6
├── tests/
│   └── golden/
│       ├── generate_golden.js          # Pembangkit frame referensi emas (Episode 013)
│       └── test_visual_parity.js       # Uji regresi visual otomatis pada setiap push/PR
└── episodes/
    ├── .latest_ep                      # Penanda nomor episode terakhir
    └── epXXX/                          # Artefak per episode (script.md, vo.wav, meta.json, srt, words.json)
[Telegram / Dispatch]
        │
        ▼
1. pipeline/1_generate_script_vo.py  ──► script.md, vo.wav (48kHz mono), meta.json, audio_envelope.json
        │
        ▼
2. pipeline/2_subtitle_engine.py     ──► subtitles.srt & words.json (huruf kecil, tanpa tanda baca, maks 2 baris x 3 kata)
        │
        ▼
3. pipeline/3_validate_sync.py       ──► HARD-STOP GATE (gagal -> tulis validation_error.txt & exit 1)
        │
        ▼
4. pipeline/4_render_frames.js       ──► Playwright headless -> renderFrameAt(i, 30) -> visual_raw.mp4
        │
        ▼
5. pipeline/5_mux_ffmpeg.sh          ──► Muxing H.264 + AAC 192kbps -> battery1persen_epXXX.mp4
        │
        ▼
6. pipeline/6_telegram_notify.py     ──► Kirim MP4 + SRT ke Telegram (atau log error jika gagal)
---

### Langkah 2 — Simpan `MASTER_INSTRUCTION.md` & Rapikan `.gitignore`

```bash
cat << 'EOF' > MASTER_INSTRUCTION.md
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
