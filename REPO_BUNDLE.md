# REPO_BUNDLE — battery1persen-studio

- **Versi Bundle:** `v30-8b0c49e`
- **Diperbarui:** `2026-12-18 15:23:38 WIB`
- **Perubahan:** feat(prototype): UI tahap 2 (lompat adegan, penanda render, validasi JSON, reset override)
- **Raw URL:** https://raw.githubusercontent.com/jadikancerita/battery1persen-studio/state/REPO_BUNDLE.md

---

## .github/workflows/bundle-repo.yml

```
name: Auto Bundle Repo
on:
  push:
    branches: [main]
    paths:
      - 'master-base/**'
      - 'pipeline/**'
      - 'scripts/**'
      - 'worker.js'
      - 'wrangler.toml'
      - '.github/workflows/**'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  bundle:
    if: "!contains(github.event.head_commit.message, '[skip bundle]')"
    runs-on: ubuntu-latest
    env:
      TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
      TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
      COMMIT_MSG: ${{ github.event.head_commit.message }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - name: Generate REPO_BUNDLE.md
        id: gen
        run: |
          python - << 'PY'
          import os, pathlib
          from datetime import datetime, timezone, timedelta

          root, out = pathlib.Path("."), pathlib.Path("REPO_BUNDLE.md")
          skip_dirs = {".git", "node_modules", "__pycache__", "workspace"}
          skip_ext = (".ttf", ".woff", ".woff2", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".wav", ".mp3", ".mp4", ".zip")
          fence = "`" * 3

          repo = os.environ.get("GITHUB_REPOSITORY", "jadikancerita/battery1persen-studio")
          version = f"v{os.environ.get('GITHUB_RUN_NUMBER', '0')}-{os.environ.get('GITHUB_SHA', 'local')[:7]}"
          wib_now = datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d %H:%M:%S WIB")
          commit_msg = (os.environ.get("COMMIT_MSG") or "manual dispatch").splitlines()[0][:120]
          raw_url = f"https://raw.githubusercontent.com/{repo}/state/REPO_BUNDLE.md"

          files = [p for p in sorted(root.rglob("*")) if p.is_file() and not any(d in skip_dirs for d in p.parts) and p.name not in {"REPO_BUNDLE.md", "package-lock.json"} and p.suffix.lower() not in skip_ext]

          with out.open("w", encoding="utf-8") as f:
              f.write("# REPO_BUNDLE — battery1persen-studio\n\n")
              f.write(f"- **Versi Bundle:** `{version}`\n- **Diperbarui:** `{wib_now}`\n- **Perubahan:** {commit_msg}\n- **Raw URL:** {raw_url}\n\n---\n\n")
              for p in files:
                  f.write(f"## {p.as_posix()}\n\n{fence}\n{p.read_text(encoding='utf-8', errors='replace')}\n{fence}\n\n")

          with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as gho:
              gho.write(f"version={version}\nupdated_at={wib_now}\nraw_url={raw_url}\ncommit_msg={commit_msg}\n")
          PY
      - name: Save REPO_BUNDLE.md to Branch state
        run: |
          git fetch origin state
          git worktree add /tmp/state-tree origin/state
          cp REPO_BUNDLE.md /tmp/state-tree/REPO_BUNDLE.md
          cd /tmp/state-tree
          git config user.name "battery1persen-bot"
          git config user.email "bot@users.noreply.github.com"
          git add REPO_BUNDLE.md
          git diff --cached --quiet || (git commit -m "chore(state): bundle ${{ steps.gen.outputs.version }}" && git push origin HEAD:state)
      - name: Send REPO_BUNDLE.md to Telegram
        if: env.TELEGRAM_BOT_TOKEN != '' && env.TELEGRAM_CHAT_ID != ''
        env:
          B_VER: ${{ steps.gen.outputs.version }}
          B_TIME: ${{ steps.gen.outputs.updated_at }}
          B_MSG: ${{ steps.gen.outputs.commit_msg }}
          B_URL: ${{ steps.gen.outputs.raw_url }}
        run: |
          CAPTION=$(printf "📦 REPO_BUNDLE %s\n🕒 %s\n📝 %s\n🔗 %s" "$B_VER" "$B_TIME" "$B_MSG" "$B_URL")
          curl -fsSL -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendDocument" \
            -F "chat_id=${TELEGRAM_CHAT_ID}" \
            -F "document=@REPO_BUNDLE.md" \
            -F "caption=${CAPTION}" >/dev/null

```

## .github/workflows/deploy-worker.yml

```
name: Deploy Worker
on:
  push:
    branches: [main]
    paths: [worker.js, wrangler.toml, .github/workflows/deploy-worker.yml]
  workflow_dispatch:
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: node --check worker.js
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}

```

## .github/workflows/github-bot.yml

```
name: GitHub Issue Studio Bot
on:
  issues:
    types: [opened]
  issue_comment:
    types: [created]

permissions:
  contents: write
  issues: write
  actions: read

jobs:
  parse:
    runs-on: ubuntu-latest
    outputs:
      should_produce: ${{ steps.bot.outputs.should_produce }}
      episode_id: ${{ steps.bot.outputs.episode_id }}
      topic: ${{ steps.bot.outputs.topic }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.11" }
      - id: bot
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: python scripts/github_bot.py

  produce:
    needs: parse
    if: needs.parse.outputs.should_produce == 'true'
    uses: ./.github/workflows/produce-episode.yml
    with:
      episode_id: ${{ needs.parse.outputs.episode_id }}
      topic: ${{ needs.parse.outputs.topic }}
    secrets: inherit

```

## .github/workflows/golden-test.yml

```
name: Syntax & Contract Guard
on:
  push:
    branches: [main]
  pull_request:

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.11" }
      - uses: actions/setup-node@v4
        with: { node-version: "20" }
      - run: bash scripts/preflight.sh

```

## .github/workflows/produce-episode.yml

```
name: Produce battery1persen Episode
run-name: >-
  🎬 Ep. #${{ inputs.episode_id || github.event.client_payload.episode_id || github.event.inputs.episode_id || '000' }} · ${{ (inputs.mode || github.event.client_payload.mode || github.event.inputs.mode) == 'preview' && 'Preview' || 'Render Full' }}
on:
  workflow_call:
    inputs:
      episode_id: { required: true, type: string }
      topic: { required: false, type: string, default: "" }
      chat_id: { required: false, type: string, default: "" }
      mode: { required: false, type: string, default: "full" }
  repository_dispatch:
    types: [produce_episode]
  workflow_dispatch:
    inputs:
      episode_id: { required: true, default: "020" }
      topic: { required: false, default: "" }
      chat_id: { required: false, default: "" }
      mode: { required: false, default: "full" }

concurrency:
  group: produce-ep-${{ inputs.episode_id || github.event.client_payload.episode_id || github.event.inputs.episode_id }}
  cancel-in-progress: true

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    env:
      RAW_EP: ${{ inputs.episode_id || github.event.client_payload.episode_id || github.event.inputs.episode_id }}
      TOPIC: ${{ inputs.topic || github.event.client_payload.topic || github.event.inputs.topic || '' }}
      CID: ${{ inputs.chat_id || github.event.client_payload.chat_id || github.event.inputs.chat_id || secrets.TELEGRAM_CHAT_ID }}
      MODE: ${{ inputs.mode || github.event.client_payload.mode || github.event.inputs.mode || 'full' }}
      GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
      TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
      TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}

    steps:
      - uses: actions/checkout@v4

      - name: 1. Ambil Input & Aset
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          mkdir -p "workspace/episodes/ep$EP"
          git fetch origin state
          git archive origin/state "episodes/ep$EP" 2>/dev/null | tar -x -C workspace || true
          git show origin/state:custom_assets.json > workspace/custom_assets.json 2>/dev/null || true

      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
          cache: "pip"
          cache-dependency-path: "pipeline/requirements.txt"

      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"
          cache-dependency-path: "pipeline/package-lock.json"

      - name: 2. Siapkan Environment
        run: |
          sudo apt-get update && sudo apt-get install -y ffmpeg fonts-noto-core
          pip install -r pipeline/requirements.txt
          npm --prefix pipeline ci
          npx --prefix pipeline playwright install chromium --with-deps

      - name: Kirim Notifikasi Mulai
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          python pipeline/6_telegram_notify.py --status started --episode "$EP" --chat-id "$CID" --mode "$MODE"

      - name: 3. Jalankan Pipeline (1-5)
        run: |
          set -euo pipefail
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          OUTDIR="workspace/episodes/ep$EP"
          LOG_FILE="$OUTDIR/pipeline.log"
          MD_IN=""; [ -f "$OUTDIR/input_script.md" ] && MD_IN="$OUTDIR/input_script.md"
          VO_IN=""; [ -f "$OUTDIR/input_vo.bin" ] && VO_IN="$OUTDIR/input_vo.bin"

          run_step() {
            local label="$1"; shift
            echo "=== [$label] ===" | tee -a "$LOG_FILE"
            if ! "$@" 2>&1 | tee -a "$LOG_FILE"; then
              [ -f "$OUTDIR/validation_error.txt" ] || printf "Gagal pada tahap: %s\n\n%s" "$label" "$(tail -n 25 "$LOG_FILE")" > "$OUTDIR/validation_error.txt"
              exit 1
            fi
          }

          run_step "1_generate_script_vo" python pipeline/1_generate_script_vo.py --episode "$EP" --topic "$TOPIC" --script-file "$MD_IN" --vo-file "$VO_IN" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR"
          run_step "2_subtitle_engine" python pipeline/2_subtitle_engine.py --wav "$OUTDIR/vo.wav" --meta "$OUTDIR/meta.json" --outdir "$OUTDIR"
          run_step "3_validate_sync" python pipeline/3_validate_sync.py --outdir "$OUTDIR"
          run_step "4_render_frames" node pipeline/4_render_frames.js --html "master-base/index.html" --registry "master-base/assets_library.json" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR" --submode "word_pill" --mode "$MODE"
          run_step "5_mux_ffmpeg" bash pipeline/5_mux_ffmpeg.sh "$EP" "$OUTDIR" "$MODE"

      - name: 4. Simpan Metadata
        if: always()
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          git fetch origin state
          git worktree add /tmp/state-tree origin/state
          mkdir -p "/tmp/state-tree/episodes/ep$EP"
          cp workspace/episodes/ep$EP/*.{md,srt,json} "/tmp/state-tree/episodes/ep$EP/" 2>/dev/null || true
          [ -f workspace/custom_assets.json ] && cp workspace/custom_assets.json /tmp/state-tree/custom_assets.json || true
          STAGE="completed"; [ "$MODE" = "preview" ] && STAGE="preview_ready"
          printf '{"episode":"%s","stage":"%s","mode":"%s"}\n' "$EP" "$STAGE" "$MODE" > "/tmp/state-tree/episodes/ep$EP/status.json"
          cd /tmp/state-tree
          git config user.name "battery1persen-bot"
          git config user.email "bot@users.noreply.github.com"
          git add .
          git diff --cached --quiet || (git commit -m "chore(state): archive ep$EP ($MODE)" && git push origin HEAD:state)

      - name: 5. Kirim Preview
        if: success() && env.MODE == 'preview'
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          python pipeline/6_telegram_notify.py --status preview --episode "$EP" --outdir "workspace/episodes/ep$EP" --chat-id "$CID" --mode "preview"

      - name: 5. Kirim Hasil Final
        if: success() && env.MODE != 'preview'
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          MP4="workspace/episodes/ep$EP/battery1persen_ep$EP.mp4"
          gh release create "ep-$EP" "$MP4" --title "Episode $EP" --notes "Rendered via GitHub Bot" || gh release upload "ep-$EP" "$MP4" --clobber
          python pipeline/6_telegram_notify.py --status success --episode "$EP" --outdir "workspace/episodes/ep$EP" --chat-id "$CID" --mode "full"

      - name: Laporkan Kegagalan
        if: failure()
        run: |
          EP=$(printf "%03d" "$((10#$RAW_EP))")
          python pipeline/6_telegram_notify.py --status failed --episode "$EP" --outdir "workspace/episodes/ep$EP" --chat-id "$CID" --mode "$MODE"

```

## .gitignore

```
node_modules/
pipeline/node_modules/
__pycache__/
pipeline/__pycache__/
*.pyc
*.pyo
.DS_Store
episodes/**/vo_raw.pcm
episodes/**/visual_raw.mp4
bot.log

```

## MASTER_INSTRUCTION.md

```
# MASTER INSTRUCTION — BATTERY1PERSEN STUDIO (GUARDRAIL)

1. **Zero-Paste Workflow (Jangan Menyuruh Tempel Output):** Dilarang menyuruh pengguna menyalin-tempel hasil output terminal (`cat`, `ls`, `sed`, `grep`) ke chat untuk sekadar inspeksi kode. Gunakan skrip Python/Node mandiri yang membaca dan memvalidasi isi file langsung di lokal sebelum memodifikasi, lalu mencetak status ringkas (`[OK]` / `[ERR]`). Output terminal hanya diminta jika benar-benar terjadi error saat eksekusi.
2. **Anti-Halusinasi & Verifikasi Lokal:** Di dalam skrip pembaruan, wajib pastikan pola/simbol target benar-benar ditemukan sebelum menulis perubahan (gagal = batalkan penulisan dan laporkan baris tidak cocok), serta jangan mengarang nama file, fungsi (`initEpisode`, `renderFrameAt`, `validateSyncIntegrity`), atau enum di luar `REPO_ARCHITECTURE.md`.
3. **Invariant Rules:**
   - `voDurationSec` dari `vo.wav` adalah satu-satunya sumber durasi (`totalFrames = Math.round(voDurationSec * 30)`).
   - `subtitles.srt` & `words.json` wajib dari ASR (`faster-whisper`) dengan timestamp *immutable*, huruf kecil semua, tanpa tanda baca/simbol, maksimal **2 baris × 3 kata** per layar.
   - `pipeline/3_validate_sync.py` wajib berjalan sebelum `pipeline/4_render_frames.js` (*fail-fast*).
4. **Protokol Error:** Hanya saat terjadi kegagalan nyata, minta 20–30 baris terakhir log/traceback (`pipeline.log` atau `validation_error.txt`), perbaiki secara terisolasi, dan verifikasi sintaks (`python -m py_compile` / `node --check`) sebelum `git push`.
5. **Disiplin Termux & Git:** Selalu `git pull --rebase origin main` sebelum mengedit, batasi setiap blok perintah terminal maksimal ~45 baris agar tidak terpotong *clipboard* Android, dan jaga `.gitignore` (`node_modules/`, `__pycache__/`, `bot.log`, `vo_raw.pcm`, `visual_raw.mp4`).

```

## REPO_ARCHITECTURE.md

```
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


## Alur Branch
- `main`: kode saja, ubah lewat Pull Request.
- `data`: input bot (`episodes/`).
- Hasil render: artifact GitHub Actions (7 hari) dan Telegram.

```

## episodes/ep020/script.md

```
EPISODE: 020
TITLE: Dadah Salah Alamat
TARGET DURATION: 18-28s
VOICE CHARACTER: Riko — pria Indonesia awal 20-an, santai, deadpan ringan, sempat panik malu lalu pasrah total.

## Segmen 1 — Lambaian Maut & Kejutan Salah Alamat
[POSE: melambai_pede] [EXPR: confident] [SHOT: medium] [PROP: parkiran_lambaian] [BG: parkiran_sore]
"lihat orang melambai di parkiran langsung ku balas penuh percaya diri"

[POSE: freeze_kaget] [EXPR: shocked] [SHOT: closeup_face] [PROP: parkiran_salah_alamat] [BG: parkiran_sore]
"ternyata dia dadah ke orang di belakangku"

## Segmen 2 — Upaya Penyelamatan
[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: medium] [PROP: parkiran_helm] [BG: parkiran_sore]
"tangan sudah terlanjur di atas mau turun rasanya kaku banget"

[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: closeup_face] [PROP: parkiran_helm] [BG: parkiran_sore]
"akhirnya ku belokkan ke kepala pura pura benerin helm padahal pas"

## Segmen 3 — Sidang Tengah Malam
[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: dolly_tilt] [PROP: komen_melayang] [BG: lavender_night]
"pulangnya dikira sudah selesai ternyata malah kepikiran sampai tengah malam"

[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: closeup_face] [PROP: komen_melayang] [BG: lavender_night]
"otakku mutar ulang kejadian tadi kayak sidang tanpa pengacara"

## Segmen 4 — Pasrah Total
[POSE: jatuh_kasur_pasrah] [EXPR: resigned] [SHOT: low_floor] [PROP: none] [BG: warm_cream]
"baterai sosial langsung habis total padahal cuma salah dadah doang"

[POSE: jatuh_kasur_pasrah] [EXPR: deadpan] [SHOT: medium] [PROP: none] [BG: warm_cream]
"besok kalau ada yang melambai mending ku anggap lagi ngusir nyamuk"

```

## episodes/ep020/tiktok_checklist.md

```
# Checklist Render Final Full & Validasi TikTok — Episode 020 (Dadah Salah Alamat)

## 1. Spesifikasi Render Final Full
- Resolusi: 1080x1920 (9:16 vertikal)
- Frame rate: 30 fps
- Audio & Subtitle: VO Riko + BGM/SFX ducking, subtitle `word_pill` (huruf kecil, tanpa tanda baca, maks 2 baris x 3 kata)
- Mode pemicu: Tombol **Setujui & Render Full** di Bot Telegram atau GitHub Actions `produce-episode.yml` (`episode: "020"`, `mode: "full"`)

## 2. Pemeriksaan Pra-Unggah
- [ ] Video `battery1persen_ep020.mp4` diterima di Bot Telegram dan berstatus selesai
- [ ] Durasi total video berada di rentang 18-28 detik (atau sesuai rekaman VO final yang disetujui)
- [ ] Detik pertama langsung membuka aksi lambaian tanpa jeda kosong
- [ ] Gerakan tangan (`wave_hand`, `freeze_up`, `touch_helmet`, `hold_phone`, `sprawl_limp`) dan helm (`parkiran_helm`) terpasang presisi
- [ ] Highlight kuning (`word_pill`) selaras dengan pengucapan kata VO

## 3. Validasi Metrik TikTok Pasca-Unggah
- [ ] Retensi 3 detik pertama (hook rate)
- [ ] Rata-rata waktu tonton (average watch time)
- [ ] Tingkat penyelesaian video (completion rate)
- [ ] Rasio suka terhadap tayangan (like-to-view ratio)
- [ ] Komentar & interaksi penonton
- [ ] Pertambahan pengikut baru dari video ini

```

## episodes/ep021/tiktok_checklist.md

```
# Checklist Rilis & Validasi Final — Episode #021

- **Judul Episode:** Segmen 4 — Masalah Baru
- **Durasi VO:** 62.48 detik
- **Target Spesifikasi Output:** MP4 H.264 (`1080x1920`, `30 fps`, `CRF 16`, audio AAC + BGM/SFX bed)
- **Mode Subtitle:** `clean_srt` (maks. 2 baris × 3 kata per layar, sinkron timestamp kata)

## 1. Validasi Pra-Unggah (Setelah File `battery1persen_ep021.mp4` Diterima di Telegram)
- [ ] Resolusi vertikal `1080x1920` penuh tanpa *black bar* samping/atas-bawah.
- [ ] Seluruh properti pintar (`custom_assets.json`) muncul proporsional dan tidak terpotong batas aman 9:16.
- [ ] Subtitle tidak menabrak UI bawah TikTok (judul/deskripsi) maupun ikon kanan (like/komen/share).
- [ ] Keseimbangan volume VO Riko jernih di atas BGM & SFX.

## 2. Langkah Pemicu Render Full (Opsi 7A)
1. Buka Bot Telegram **battery1persen**.
2. Tekan tombol **✅ Setuju · Render Full** pada pesan Preview Ep. #021 (atau tekan **📋 Cek Episode** → **🚀 Full Ep. #021**).
3. Tunggu notifikasi `✅ Ep. #021 · Render Full — Selesai` dan unduh file MP4 finalnya.

```

## master-base/assets_library.json

```
{
  "version": "6.1",
  "poses": {
    "bungkuk_lelah": {
      "yOffset": 13,
      "tilt": 0.08,
      "slouchH": 22,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.8,
      "pupilR": 4.4,
      "eyeLookX": 0,
      "eyeLookY": 3.0,
      "earDroop": 0.48,
      "smile": 0.25
    },
    "ngesot_malas": {
      "yOffset": 70,
      "tilt": 0.16,
      "slouchH": 24,
      "sitBlend": 1,
      "sprawlBlend": 1,
      "lidDrop": 0.84,
      "pupilR": 4.4,
      "eyeLookX": 2.5,
      "eyeLookY": 3.4,
      "earDroop": 0.5,
      "smile": 0.26
    },
    "kluntrak_kluntruk": {
      "yOffset": 4,
      "tilt": 0.0,
      "slouchH": 10,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.74,
      "pupilR": 4.6,
      "eyeLookX": 0,
      "eyeLookY": 2.4,
      "earDroop": 0.25,
      "smile": 0.34,
      "motion": "waddle"
    },
    "ngambang_pasrah": {
      "yOffset": -22,
      "tilt": -0.04,
      "slouchH": 6,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.72,
      "pupilR": 4.6,
      "eyeLookX": 0,
      "eyeLookY": 2.0,
      "earDroop": 0.32,
      "smile": 0.38,
      "motion": "hover"
    },
    "duduk_santai": {
      "yOffset": 42,
      "tilt": -0.02,
      "slouchH": 10,
      "sitBlend": 1,
      "sprawlBlend": 0,
      "lidDrop": 0.66,
      "pupilR": 4.6,
      "eyeLookX": 1.5,
      "eyeLookY": 1.0,
      "earDroop": 0.12,
      "smile": 0.8
    },
    "duduk_tenang": {
      "yOffset": 42,
      "tilt": 0.01,
      "slouchH": 12,
      "sitBlend": 1,
      "sprawlBlend": 0,
      "lidDrop": 0.74,
      "pupilR": 4.6,
      "eyeLookX": 0,
      "eyeLookY": 2.0,
      "earDroop": 0.15,
      "smile": 0.62
    },
    "menoleh": {
      "yOffset": 0,
      "tilt": 0.04,
      "slouchH": 6,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.68,
      "pupilR": 4.6,
      "eyeLookX": 5.0,
      "eyeLookY": 1.5,
      "earDroop": 0.06,
      "smile": 0.38
    },
    "angguk_hangat": {
      "yOffset": 2,
      "tilt": 0.03,
      "slouchH": 6,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.66,
      "pupilR": 4.6,
      "eyeLookX": 0,
      "eyeLookY": 1.8,
      "earDroop": -0.05,
      "smile": 0.85
    },
    "melotot_atap": {
      "yOffset": -2,
      "tilt": -0.045,
      "slouchH": 4,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.04,
      "pupilR": 2.8,
      "eyeLookX": 1.5,
      "eyeLookY": -6.5,
      "earDroop": -0.26,
      "smile": 0.15,
      "motion": "micro_shake"
    },
    "tepar_kasur": {
      "yOffset": 96,
      "tilt": 1.38,
      "slouchH": 12,
      "sitBlend": 1,
      "sprawlBlend": 1,
      "lidDrop": 0.96,
      "pupilR": 4.0,
      "eyeLookX": 0,
      "eyeLookY": 2.0,
      "earDroop": 0.62,
      "smile": 0.35
    },
    "mikir_keras": {
      "yOffset": 2,
      "tilt": -0.055,
      "slouchH": 8,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.44,
      "pupilR": 4.0,
      "eyeLookX": 5.4,
      "eyeLookY": -4.8,
      "earDroop": -0.08,
      "smile": 0.45
    },
    "ngakak_tertahan": {
      "yOffset": 5,
      "tilt": -0.09,
      "slouchH": 10,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.92,
      "pupilR": 4.0,
      "eyeLookX": 0,
      "eyeLookY": -2.0,
      "earDroop": -0.18,
      "smile": 0.96,
      "motion": "laugh_bounce"
    },
    "baterai_kedip_merah": {
      "yOffset": 0,
      "tilt": 0.02,
      "slouchH": 8,
      "sitBlend": 0.2,
      "sprawlBlend": 0,
      "lidDrop": 0.9,
      "pupilR": 2.0,
      "eyeLookX": 0,
      "eyeLookY": 1.0,
      "earDroop": 0.4,
      "smile": -0.2
    },
    "mata_setengah_tutup": {
      "yOffset": 2,
      "tilt": -0.05,
      "slouchH": 5,
      "sitBlend": 0.1,
      "sprawlBlend": 0,
      "lidDrop": 0.5,
      "pupilR": 4.0,
      "eyeLookX": 2.0,
      "eyeLookY": -1.0,
      "earDroop": 0.1,
      "smile": 0.1
    },
    "kepala_menengok_lambat": {
      "yOffset": -2,
      "tilt": -0.15,
      "slouchH": 2,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.2,
      "pupilR": 4.5,
      "eyeLookX": -5.0,
      "eyeLookY": 0.5,
      "earDroop": 0.05,
      "smile": 0.2
    },
    "rebahan_lemas": {
      "yOffset": 15,
      "tilt": 0.25,
      "slouchH": 25,
      "sitBlend": 0.0,
      "sprawlBlend": 1.0,
      "lidDrop": 0.8,
      "pupilR": 3.0,
      "eyeLookX": 1.0,
      "eyeLookY": 3.0,
      "earDroop": 0.6,
      "smile": -0.4
    },
    "meleleh_lantai": {
      "yOffset": 80,
      "tilt": 0.15,
      "slouchH": 35,
      "sitBlend": 0.8,
      "sprawlBlend": 1.0,
      "lidDrop": 0.85,
      "pupilR": 3.8,
      "eyeLookX": -0.1,
      "eyeLookY": -3.0,
      "earDroop": 0.5,
      "smile": 0.1
    },
    "tatap_layar": {
      "yOffset": 0,
      "tilt": 0.02,
      "slouchH": 8,
      "sitBlend": 0.2,
      "sprawlBlend": 0.0,
      "lidDrop": 0.2,
      "pupilR": 5.0,
      "eyeLookX": 0.0,
      "eyeLookY": 0.5,
      "earDroop": 0.0,
      "smile": 0.4
    },
    "babu_pasrah": {
      "yOffset": 13,
      "tilt": 0.08,
      "slouchH": 22,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "lidDrop": 0.8,
      "pupilR": 4.4,
      "eyeLookX": 0,
      "eyeLookY": 3.0,
      "earDroop": 0.48,
      "smile": 0.25
    },
    "duduk_makan": {
      "yOffset": 42,
      "tilt": -0.02,
      "slouchH": 10,
      "sitBlend": 1,
      "sprawlBlend": 0,
      "lidDrop": 0.66,
      "pupilR": 4.6,
      "eyeLookX": 1.5,
      "eyeLookY": 1.0,
      "earDroop": 0.12,
      "smile": 0.8
    },
    "duduk_warung": {
      "yOffset": 42,
      "tilt": -0.02,
      "slouchH": 10,
      "sitBlend": 1,
      "sprawlBlend": 0,
      "lidDrop": 0.66,
      "pupilR": 4.6,
      "eyeLookX": 1.5,
      "eyeLookY": 1.0,
      "earDroop": 0.12,
      "smile": 0.8
    },
    "melambai_pede": {
      "yOffset": -6,
      "tilt": -0.03,
      "slouchH": -6,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "flyHeight": 0,
      "wingAngle": 0.42,
      "wingDroop": 0.0,
      "lidDrop": 0.38,
      "pupilR": 4.9,
      "eyeLookX": 2.2,
      "eyeLookY": -0.5,
      "earDroop": 0.04,
      "smile": 0.78,
      "browMode": "raised",
      "armPose": "wave_hand",
      "legPose": "stand",
      "tailPose": "perk",
      "nodAmp": 0.35,
      "motion": "look_glance"
    },
    "freeze_kaget": {
      "yOffset": -10,
      "tilt": 0.045,
      "slouchH": -4,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "flyHeight": 0,
      "wingAngle": 0.55,
      "wingDroop": 0.0,
      "lidDrop": 0.2,
      "pupilR": 5.6,
      "eyeLookX": 3.5,
      "eyeLookY": 0.0,
      "earDroop": 0.0,
      "smile": 0.04,
      "browMode": "raised",
      "armPose": "freeze_up",
      "legPose": "stand",
      "tailPose": "stiff",
      "nodAmp": 0.0,
      "motion": "freeze"
    },
    "pegang_helm_malu": {
      "yOffset": 6,
      "tilt": 0.065,
      "slouchH": 12,
      "sitBlend": 0,
      "sprawlBlend": 0,
      "flyHeight": 0,
      "wingAngle": 0.14,
      "wingDroop": 0.3,
      "lidDrop": 0.68,
      "pupilR": 5.1,
      "eyeLookX": -3.4,
      "eyeLookY": 3.2,
      "earDroop": 0.58,
      "smile": 0.22,
      "browMode": "sad_tilt",
      "armPose": "touch_helmet",
      "legPose": "stand",
      "tailPose": "tuck",
      "nodAmp": 0.75,
      "motion": "sway"
    },
    "duduk_overthink": {
      "yOffset": 42,
      "tilt": 0.08,
      "slouchH": 22,
      "sitBlend": 1.0,
      "sprawlBlend": 0,
      "flyHeight": 0,
      "wingAngle": 0.08,
      "wingDroop": 0.45,
      "lidDrop": 0.76,
      "pupilR": 4.6,
      "eyeLookX": -1.8,
      "eyeLookY": 3.8,
      "earDroop": 0.52,
      "smile": 0.12,
      "browMode": "furrowed",
      "armPose": "hold_phone",
      "legPose": "sit",
      "tailPose": "lazy",
      "nodAmp": 1.1,
      "motion": "look_glance"
    },
    "jatuh_kasur_pasrah": {
      "yOffset": 64,
      "tilt": 0.14,
      "slouchH": 34,
      "sitBlend": 0.25,
      "sprawlBlend": 1.0,
      "flyHeight": 0,
      "wingAngle": 0.04,
      "wingDroop": 0.65,
      "lidDrop": 0.88,
      "pupilR": 4.2,
      "eyeLookX": 0.0,
      "eyeLookY": 4.0,
      "earDroop": 0.72,
      "smile": 0.16,
      "browMode": "sad_tilt",
      "armPose": "sprawl_limp",
      "legPose": "sprawl",
      "tailPose": "drag_ground",
      "nodAmp": 0.6,
      "motion": "nod_resign"
    }
  },
  "shots": {
    "establishing_wide": {
      "zoom": 0.94,
      "anchor": "center",
      "panX": 0,
      "panY": 8,
      "tiltAmp": 0.0,
      "dolly": 0.0
    },
    "medium_follow": {
      "zoom": 1.04,
      "anchor": "body",
      "panX": 0,
      "panY": 0,
      "tiltAmp": 0.0,
      "dolly": 0.0
    },
    "closeup_deadpan": {
      "zoom": 1.32,
      "anchor": "head",
      "panX": 0,
      "panY": 16,
      "tiltAmp": 0.01,
      "dolly": 0.02
    },
    "punchline_snap": {
      "zoom": 1.4,
      "anchor": "head",
      "panX": 0,
      "panY": 18,
      "tiltAmp": -0.02,
      "dolly": 0.04
    },
    "low_floor_melt": {
      "zoom": 1.2,
      "anchor": "floor",
      "panX": 0,
      "panY": -52,
      "tiltAmp": 0.015,
      "dolly": 0.0
    },
    "overthink_dutch": {
      "zoom": 1.12,
      "anchor": "head",
      "panX": -6,
      "panY": 6,
      "tiltAmp": 0.036,
      "dolly": 0.08
    },
    "close_up": {
      "zoom": 1.5,
      "anchor": "head",
      "panX": 0,
      "panY": -20,
      "tiltAmp": 0.02,
      "dolly": 0.05
    },
    "medium_shot": {
      "zoom": 1.0,
      "anchor": "body",
      "panX": 0,
      "panY": 0,
      "tiltAmp": 0.01,
      "dolly": 0.02
    },
    "wide_shot": {
      "zoom": 0.7,
      "anchor": "stage",
      "panX": 0,
      "panY": 40,
      "tiltAmp": 0.005,
      "dolly": 0.01
    },
    "extreme_close_up": {
      "zoom": 2.2,
      "anchor": "head",
      "panX": 5,
      "panY": -35,
      "tiltAmp": 0.03,
      "dolly": 0.08
    },
    "medium": {
      "zoom": 1.04,
      "anchor": "body",
      "panX": 0,
      "panY": 0,
      "tiltAmp": 0.0,
      "dolly": 0.0
    },
    "closeup_face": {
      "zoom": 1.32,
      "anchor": "head",
      "panX": 0,
      "panY": 16,
      "tiltAmp": 0.01,
      "dolly": 0.02
    },
    "low_floor": {
      "zoom": 1.2,
      "anchor": "floor",
      "panX": 0,
      "panY": -52,
      "tiltAmp": 0.015,
      "dolly": 0.0
    },
    "dolly_tilt": {
      "zoom": 1.12,
      "anchor": "head",
      "panX": -6,
      "panY": 6,
      "tiltAmp": 0.036,
      "dolly": 0.08
    }
  },
  "props": {
    "none": [],
    "hp_scroll": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 54,
        "y": 310,
        "w": 96,
        "h": 132,
        "r": 14,
        "fill": "#d6eaf8",
        "width": 3.4
      }
    ],
    "hujan_jendela": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 46,
        "y": 308,
        "w": 112,
        "h": 134,
        "r": 10,
        "fill": "rgba(214,234,248,0.48)",
        "width": 3.4
      }
    ],
    "kopi_panas": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 52,
        "y": 316,
        "w": 102,
        "h": 122,
        "r": 12,
        "fill": "#fffdf6",
        "width": 3.4
      }
    ],
    "handuk_basah": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 52,
        "y": 316,
        "w": 102,
        "h": 122,
        "r": 10,
        "fill": "#a0c4ff",
        "width": 3.2
      }
    ],
    "gelas_kosong": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 56,
        "y": 312,
        "w": 94,
        "h": 128,
        "r": 8,
        "fill": "#e2ece9",
        "width": 3.2
      }
    ],
    "selimut_tipis": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 46,
        "y": 318,
        "w": 114,
        "h": 118,
        "r": 14,
        "fill": "#ffcad4",
        "width": 3.4
      }
    ],
    "jendela_kaca": [
      {
        "type": "rect",
        "composer": "v2",
        "anchor": "stage",
        "x": 46,
        "y": 308,
        "w": 112,
        "h": 134,
        "r": 10,
        "fill": "rgba(214,234,248,0.52)",
        "width": 3.4
      }
    ],
    "jam_dinding": [
      {
        "type": "circle",
        "anchor": "top",
        "x": 0,
        "y": 120,
        "w": 70,
        "h": 70,
        "r": 35,
        "fill": "#ffffff",
        "width": 3.0
      }
    ],
    "komen_melayang": [
      {
        "type": "rect",
        "anchor": "center",
        "x": 120,
        "y": -150,
        "w": 180,
        "h": 50,
        "r": 12,
        "fill": "#f0f0f0",
        "width": 2.0
      }
    ],
    "bantal_selimut": [
      {
        "type": "rect",
        "anchor": "ground",
        "x": -100,
        "y": -20,
        "w": 140,
        "h": 70,
        "r": 20,
        "fill": "#e6f2ff",
        "width": 3.0
      }
    ],
    "charger_colokan": [],
    "kipas_angin": [],
    "galon_kosong": [],
    "mie_instan": [],
    "laptop_kerja": [],
    "parkiran_lambaian": [],
    "parkiran_salah_alamat": [],
    "parkiran_helm": [],
    "battery_meletus": [],
    "awan_hujan": [],
    "burung_terbang": [],
    "notif_hp": [],
    "dompet_kosong": [],
    "saldo_tipis": [],
    "alarm_pagi": [],
    "kunci_motor": [],
    "helm_motor": [],
    "payung_lipat": [],
    "tas_ransel": [],
    "deadline_merah": [],
    "kalender_tanggal": [],
    "struk_belanja": [],
    "paket_cod": [],
    "sinyal_hilang": [],
    "wifi_putus": [],
    "powerbank_low": [],
    "earphone_kusut": [],
    "gelas_es_teh": [],
    "piring_kosong": [],
    "uang_receh": [],
    "kartu_atm": [],
    "motor_mogok": [],
    "lampu_merah": [],
    "macet_klakson": [],
    "kacamata_melorot": [],
    "buku_catatan": [],
    "pulpen_macet": [],
    "kursi_plastik": [],
    "lampu_bohlam": [],
    "stopkontak": [],
    "sandal_jepit": [],
    "botol_minum": [],
    "tisu_kotak": [],
    "camilan_bungkus": [],
    "tanda_tanya": [],
    "hati_retak": [],
    "api_semangat": [],
    "bintang_pusing": [],
    "papan_tulis": [],
    "meja_kelas": [],
    "wastafel_toilet": [],
    "mikrofon_panggung": [],
    "tas_sekolah": [],
    "kereta_komuter": [],
    "halte_bus": [],
    "kasir_minimarket": [],
    "antrian_panjang": [],
    "timbangan_badan": [],
    "cermin_retak": [],
    "sapu_lidi": [],
    "ember_air": [],
    "jemuran_baju": [],
    "setrika_panas": [],
    "kompor_gas": [],
    "wajan_gosong": [],
    "kulkas_kosong": [],
    "kasur_lantai": [],
    "guling_lusuh": [],
    "jendela_malam": [],
    "bulan_sabit": [],
    "matahari_terik": [],
    "petir_sambar": [],
    "daun_gugur": [],
    "kucing_tetangga": [],
    "nyamuk_nakal": [],
    "kecoa_terbang": [],
    "cicak_dinding": [],
    "piala_debu": [],
    "medali_kertas": [],
    "amplop_coklat": [],
    "surat_tagihan": [],
    "tiket_bioskop": [],
    "popcorn_tumpah": [],
    "kamera_hp": [],
    "ring_light": [],
    "mic_podcast": [],
    "gitar_tua": [],
    "bola_kempes": [],
    "raket_nyamuk": [],
    "obat_pusing": [],
    "termometer_demam": [],
    "masker_kain": [],
    "hand_sanitizer": [],
    "koper_liburan": []
  },
  "exprs": {
    "neutral": {},
    "confident": {
      "lidDrop": 0.42,
      "pupilR": 4.8,
      "eyeLookX": 1.0,
      "eyeLookY": 0.5,
      "earDroop": 0.05,
      "smile": 0.72,
      "browMode": "raised"
    },
    "embarrassed": {
      "lidDrop": 0.68,
      "pupilR": 5.2,
      "eyeLookX": -3.2,
      "eyeLookY": 3.4,
      "earDroop": 0.58,
      "smile": 0.18,
      "browMode": "sad_tilt"
    },
    "shocked": {
      "lidDrop": 0.22,
      "pupilR": 5.5,
      "eyeLookX": 0.0,
      "eyeLookY": 0.0,
      "earDroop": 0.0,
      "smile": 0.05,
      "browMode": "raised"
    },
    "deadpan": {
      "lidDrop": 0.78,
      "pupilR": 4.3,
      "eyeLookX": 0.0,
      "eyeLookY": 2.2,
      "earDroop": 0.35,
      "smile": 0.12,
      "browMode": "flat"
    },
    "smug": {
      "lidDrop": 0.52,
      "pupilR": 4.6,
      "eyeLookX": 2.0,
      "eyeLookY": 1.0,
      "earDroop": 0.1,
      "smile": 0.68,
      "browMode": "curious"
    },
    "sad": {
      "lidDrop": 0.82,
      "pupilR": 4.5,
      "eyeLookX": 0.0,
      "eyeLookY": 3.5,
      "earDroop": 0.62,
      "smile": 0.1,
      "browMode": "sad_tilt"
    },
    "panic": {
      "lidDrop": 0.28,
      "pupilR": 5.4,
      "eyeLookX": -2.0,
      "eyeLookY": 1.5,
      "earDroop": 0.12,
      "smile": 0.05,
      "browMode": "furrowed"
    },
    "sleepy_heavy": {
      "lidDrop": 0.88,
      "pupilR": 4.2,
      "eyeLookX": 0.0,
      "eyeLookY": 3.8,
      "earDroop": 0.55,
      "smile": 0.2,
      "browMode": "sleepy"
    },
    "overthinking": {
      "lidDrop": 0.64,
      "pupilR": 4.4,
      "eyeLookX": -2.4,
      "eyeLookY": -2.6,
      "earDroop": 0.46,
      "smile": 0.14,
      "browMode": "furrowed"
    },
    "resigned": {
      "lidDrop": 0.86,
      "pupilR": 4.2,
      "eyeLookX": 0.0,
      "eyeLookY": 3.6,
      "earDroop": 0.68,
      "smile": 0.18,
      "browMode": "sad_tilt"
    }
  },
  "bgPalettes": {
    "parkiran_sore": [
      236,
      206,
      174
    ]
  },
  "propGroups": {
    "core_90": [
      "battery_meletus",
      "jam_dinding",
      "awan_hujan",
      "burung_terbang",
      "komen_melayang",
      "hp_scroll",
      "notif_hp",
      "charger_colokan",
      "kopi_panas",
      "mie_instan",
      "dompet_kosong",
      "saldo_tipis",
      "galon_kosong",
      "kipas_angin",
      "bantal_selimut",
      "alarm_pagi",
      "kunci_motor",
      "helm_motor",
      "payung_lipat",
      "tas_ransel",
      "laptop_kerja",
      "deadline_merah",
      "kalender_tanggal",
      "struk_belanja",
      "paket_cod",
      "sinyal_hilang",
      "wifi_putus",
      "powerbank_low",
      "earphone_kusut",
      "gelas_es_teh",
      "piring_kosong",
      "uang_receh",
      "kartu_atm",
      "motor_mogok",
      "lampu_merah",
      "macet_klakson",
      "kacamata_melorot",
      "buku_catatan",
      "pulpen_macet",
      "kursi_plastik",
      "lampu_bohlam",
      "stopkontak",
      "sandal_jepit",
      "botol_minum",
      "tisu_kotak",
      "camilan_bungkus",
      "tanda_tanya",
      "hati_retak",
      "api_semangat",
      "bintang_pusing"
    ],
    "extra_10": [
      "parkiran_lambaian",
      "parkiran_salah_alamat",
      "parkiran_helm",
      "hujan_jendela",
      "papan_tulis",
      "meja_kelas",
      "wastafel_toilet",
      "mikrofon_panggung",
      "tas_sekolah",
      "kereta_komuter",
      "halte_bus",
      "kasir_minimarket",
      "antrian_panjang",
      "timbangan_badan",
      "cermin_retak",
      "sapu_lidi",
      "ember_air",
      "jemuran_baju",
      "setrika_panas",
      "kompor_gas",
      "wajan_gosong",
      "kulkas_kosong",
      "kasur_lantai",
      "guling_lusuh",
      "jendela_malam",
      "bulan_sabit",
      "matahari_terik",
      "petir_sambar",
      "daun_gugur",
      "kucing_tetangga",
      "nyamuk_nakal",
      "kecoa_terbang",
      "cicak_dinding",
      "piala_debu",
      "medali_kertas",
      "amplop_coklat",
      "surat_tagihan",
      "tiket_bioskop",
      "popcorn_tumpah",
      "kamera_hp",
      "ring_light",
      "mic_podcast",
      "gitar_tua",
      "bola_kempes",
      "raket_nyamuk",
      "obat_pusing",
      "termometer_demam",
      "masker_kain",
      "hand_sanitizer",
      "koper_liburan"
    ]
  }
}

```

## master-base/index.html

```
<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>battery1persen · Master Base Modular</title>
<style>
@font-face {
  font-family: 'Patrick Hand';
  src: url('./fonts/PatrickHand-Regular.ttf') format('truetype');
  font-weight: 100 900;
  font-style: normal;
  font-display: block;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #171615; color: #f3eee4; font-family: 'Patrick Hand', cursive, sans-serif; }
.app { max-width: 540px; margin: 0 auto; padding: 10px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
canvas#stage { display: block; width: min(88vw, 340px); aspect-ratio: 9/16; border-radius: 16px; border: 2px solid #3c3834; }
.bar { display: flex; gap: 8px; }
button { font-family: inherit; font-size: 15px; padding: 7px 12px; border-radius: 10px; border: 2px solid #1d1b19; background: #f7dc6f; color: #1d1b19; font-weight: bold; cursor: pointer; }
</style>
</head>
<body>
<div class="app">
  <div id="headerTitle" style="color:#f7dc6f;font-size:17px;">battery1persen · Master Base</div>
  <canvas id="stage" width="540" height="960"></canvas>
  <div class="bar" id="previewControls">
    <button id="btnSim">▶ Test Simulasi</button>
    <button id="btnReset">↺ Ulang</button>
  </div>
</div>
<script src="./js/parser.js"></script>
<script src="./js/character.js"></script>
<script src="./js/stage.js"></script>
<script src="./js/core.js"></script>
</body>
</html>

```

## master-base/js/character.js

```
window.MB = window.MB || {};

MB.lerp = (a, b, t) => a + (b - a) * t;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const jitVal = (seed, amp) => (hash(seed) - 0.5) * 2 * amp;

MB.Spring = class {
  constructor(v) { this.v = v; this.vel = 0; }
  step(t, dt) {
    this.vel = (this.vel + (t - this.v) * 95 * dt) * Math.exp(-13 * dt);
    this.v += this.vel * dt;
    return this.v;
  }
};

MB.drawCleanInkLine = (ctx, x1, y1, x2, y2, opts = {}) => {
  const { width = 5, color = "#1d1b19", amp = 1.0, overshoot = 3.5, seed = 1 } = opts;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const sx = x1 - ux * overshoot * 0.45, sy = y1 - uy * overshoot * 0.45;
  const ex = x2 + ux * overshoot * 0.75, ey = y2 + uy * overshoot * 0.75;
  const steps = Math.max(3, Math.round(len / 20));
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(sx + jitVal(seed + 1, amp), sy + jitVal(seed + 2, amp));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    ctx.lineTo(sx + (ex - sx) * t + jitVal(seed + i * 5, amp), sy + (ey - sy) * t + jitVal(seed + i * 9, amp));
  }
  ctx.stroke();
  ctx.restore();
};

MB.getCleanRoundedPts = (x, y, w, h, r, seed = 1, amp = 1.05) => {
  const pts = [], safeR = Math.min(r, w / 2, h / 2);
  const corners = [
    { cx: x + w - safeR, cy: y + safeR, a0: -Math.PI / 2 },
    { cx: x + w - safeR, cy: y + h - safeR, a0: 0 },
    { cx: x + safeR, cy: y + h - safeR, a0: Math.PI / 2 },
    { cx: x + safeR, cy: y + safeR, a0: Math.PI }
  ];
  let idx = 0;
  for (const c of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = c.a0 + (k / 4) * (Math.PI / 2);
      pts.push([c.cx + Math.cos(a) * safeR + jitVal(seed + idx * 3, amp), c.cy + Math.sin(a) * safeR + jitVal(seed + idx * 5, amp)]);
      idx++;
    }
  }
  return pts;
};

MB.strokeCleanPoly = (ctx, pts, opts = {}) => {
  const { width = 5, color = "#1d1b19", fill = null, overshoot = 4.0 } = opts;
  if (pts.length < 2) return;
  ctx.save();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1], curr = pts[i];
    ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + curr[0]) / 2, (prev[1] + curr[1]) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]); ctx.lineTo(pts[0][0], pts[0][1]);
  const dx = pts[1][0] - pts[0][0], dy = pts[1][1] - pts[0][1], d = Math.hypot(dx, dy) || 1;
  ctx.lineTo(pts[0][0] + (dx / d) * overshoot, pts[0][1] + (dy / d) * overshoot);
  ctx.stroke();
  ctx.restore();
};

MB.drawWings = (ctx, bx, bw, attachY, wingAngle, wingDroop, isAsym) => {
  [-1, 1].forEach((side, idx) => {
    ctx.save();
    ctx.translate(side === -1 ? bx + 4 : bx + bw - 4, attachY + wingDroop * 14);
    ctx.rotate(side * (-wingAngle * ((isAsym && side === 1) ? 0.35 : 1.0) + wingDroop * 0.85));
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(side * 22, -28, side * 44, -18, side * 42, 0);
    ctx.quadraticCurveTo(side * 37, 13, side * 28, 11);
    ctx.quadraticCurveTo(side * 23, 24, side * 11, 19);
    ctx.quadraticCurveTo(side * 4, 17, 0, 12);
    ctx.closePath();
    ctx.fillStyle = "#fffdf6"; ctx.fill();
    ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 4.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
    MB.drawCleanInkLine(ctx, side * 9, 1, side * 25, 3, { width: 2.1, color: "rgba(29,27,25,0.45)", amp: 0.45, overshoot: 1.5, seed: 170 + idx });
    ctx.restore();
  });
};

MB.drawEarsAndCap = (ctx, by, earDroop) => {
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-21, by - 15, 42, 17, 5, 51, 0.85), { width: 4.5, fill: "#e8e1d3", overshoot: 3.2 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-19.8, by - 13.8, 39.6, 14.6, 4.5, 53, 1.1), { width: 1.5, color: "rgba(29,27,25,0.34)", overshoot: 2.0 });
  [-1, 1].forEach((side, idx) => {
    ctx.save();
    ctx.translate(side * 46, by + 5); ctx.rotate(side * earDroop * 0.58);
    const inX = -side * 16, inY = -3, tipX = side * 12, tipY = -32, outX = side * 20, outY = 3;
    ctx.fillStyle = "#fffdf6";
    ctx.beginPath(); ctx.moveTo(inX, inY); ctx.quadraticCurveTo(tipX * 0.3, tipY * 0.85, tipX, tipY); ctx.quadraticCurveTo(outX * 0.85, tipY * 0.5, outX, outY); ctx.closePath(); ctx.fill();
    MB.drawCleanInkLine(ctx, inX, inY, tipX, tipY, { width: 4.8, amp: 0.9, overshoot: 3.2, seed: 60 + idx });
    MB.drawCleanInkLine(ctx, tipX, tipY, outX, outY, { width: 4.8, amp: 0.9, overshoot: 3.2, seed: 65 + idx });
    ctx.restore();
  });
};

MB.drawTail = (ctx, startX, startY, pose, phase) => {
  let c1x = startX + 28, c1y = startY - 6, c2x = startX + 50, c2y = startY + 24, tipX = startX + 38, tipY = startY + 54;
  if (pose === "flick") { const w = Math.sin(phase * 3.2) * 15; c1y = startY - 20; c2x = startX + 44 + w * 0.4; c2y = startY - 38; tipX = startX + 32 + w; tipY = startY - 60; }
  else if (pose === "metronome") { const s = Math.sin(phase * 2.3) * 24; c1x = startX + 26; c1y = startY - 18; c2x = startX + 36 + s * 0.5; c2y = startY - 40; tipX = startX + 30 + s; tipY = startY - 64; }
  else if (pose === "drag_ground") { c1x = startX + 28; c1y = startY + 28; c2x = startX + 56; c2y = startY + 48; tipX = startX + 82; tipY = startY + 50; }
  else if (pose === "curl_front") { c1x = startX + 28; c1y = startY + 26; c2x = startX + 8; c2y = startY + 52; tipX = startX - 36; tipY = startY + 50; }
  else if (pose === "ready_front") { const s = Math.sin(phase * 1.3) * 6; c1x = startX + 26; c1y = startY + 20; c2x = startX + 18 + s; c2y = startY + 48; tipX = startX - 18 + s; tipY = startY + 50; }
  else { const s = Math.sin(phase * 1.4) * 10; c2x = startX + 48 + s * 0.4; tipX = startX + 36 + s; }
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 4.8; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(startX, startY); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY); ctx.stroke();
  ctx.translate(tipX, tipY); ctx.rotate(Math.atan2(tipY - c2y, tipX - c2x));
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(0, -7, 14, 14, 3, 70, 0.7), { width: 3.2, fill: "#fffdf6", overshoot: 2.0 });
  MB.drawCleanInkLine(ctx, 14, -3.5, 22, -3.5, { width: 2.6, amp: 0.3, overshoot: 0.8, seed: 71 });
  MB.drawCleanInkLine(ctx, 14, 3.5, 22, 3.5, { width: 2.6, amp: 0.3, overshoot: 0.8, seed: 72 });
  ctx.restore();
};

MB.drawFace = (ctx, eyeY, p) => {
  const isBlinking = (p.phase % 7.6) > 7.25;
  const effLid = Math.min(0.96, isBlinking ? 0.96 : p.lidDrop + p.nodDroop * 0.16);
  [-1, 1].forEach((side, idx) => {
    const ex = side * 33, r = 17;
    ctx.save(); ctx.beginPath(); ctx.arc(ex, eyeY, r, 0, Math.PI * 2); ctx.fillStyle = "#fffdf6"; ctx.fill(); ctx.clip();
    if (effLid < 0.90) { ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.arc(ex + p.eyeLookX, eyeY + p.eyeLookY + 1.5, p.pupilR, 0, Math.PI * 2); ctx.fill(); }
    const lidY = eyeY - r + r * 2 * effLid;
    ctx.fillStyle = "#ece5d5"; ctx.fillRect(ex - r - 2, eyeY - r - 2, r * 2 + 4, (lidY - (eyeY - r - 2)) + 2);
    ctx.restore();
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(ex - r, eyeY - r, r * 2, r * 2, r, 80 + idx, 0.85), { width: 3.8, overshoot: 2.2 });
    MB.drawCleanInkLine(ctx, ex - r - 1, lidY, ex + r + 1, lidY + side * 1.2, { width: 3.8, amp: 0.7, overshoot: 2.2, seed: 85 + idx });
    MB.drawCleanInkLine(ctx, ex - 11, eyeY + r + 4, ex + 11, eyeY + r + 4.3, { width: 1.85, color: "rgba(29,27,25,0.44)", amp: 0.55, overshoot: 1.4, seed: 88 + idx });
    MB.drawCleanInkLine(ctx, ex - 8, eyeY + r + 8.5, ex + 8, eyeY + r + 8.2, { width: 1.35, color: "rgba(29,27,25,0.28)", amp: 0.5, overshoot: 1.1, seed: 90 + idx });
    const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" || p.browMode === "sad_tilt" ? -3 * side : (p.browMode === "warm" ? -2 : (p.browMode === "raised" ? -5 : (p.browMode === "furrowed" ? 3 * side : (p.browMode === "flat" ? 1.5 : 0)))));
    MB.drawCleanInkLine(ctx, ex - 13, eyeY - r - 9 + browDy, ex + 13, eyeY - r - 10 - browDy * 0.5, { width: 3.8, amp: 0.8, overshoot: 1.8, seed: 92 + idx });
    const wx0 = side * 54;
    MB.drawCleanInkLine(ctx, wx0, eyeY + 18, wx0 + side * 16, eyeY + 15, { width: 2.0, color: "rgba(29,27,25,0.55)", amp: 0.5, overshoot: 1.2, seed: 95 + idx });
    MB.drawCleanInkLine(ctx, wx0 - side * 2, eyeY + 25, wx0 + side * 15, eyeY + 26, { width: 2.0, color: "rgba(29,27,25,0.55)", amp: 0.5, overshoot: 1.2, seed: 98 + idx });
  });
  const ny = eyeY + 20, my = ny + 11, openAmt = p.mouthOpen;
  ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.moveTo(-4.5, ny - 2); ctx.lineTo(4.5, ny - 2); ctx.lineTo(0, ny + 3.5); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round";
  if (openAmt < 0.14 || p.mouthShape === "closed") {
    const lift = 3.8 + p.smile * 5; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(0, ny + 3.5); ctx.lineTo(0, my - 1);
    ctx.moveTo(-13, my - 1); ctx.quadraticCurveTo(-6.5, my + lift, 0, my - 1); ctx.quadraticCurveTo(6.5, my + lift, 13, my - 1); ctx.stroke();
  } else if (p.mouthShape === "midEI") {
    ctx.fillStyle = "#3b2422"; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.ellipse(0, my + 4, 13 + openAmt * 3, 6 + openAmt * 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    const rx = 10.5 + openAmt * 3.5, ry = 7.5 + openAmt * 7.5;
    ctx.fillStyle = "#3b2422"; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.ellipse(0, my + 5, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (ry > 9) { ctx.fillStyle = "#e87a72"; ctx.beginPath(); ctx.ellipse(0, my + 5 + ry * 0.45, rx * 0.55, ry * 0.35, 0, 0, Math.PI); ctx.fill(); }
  }
  ctx.restore();
};

MB.drawLimbs = (ctx, bx, bw, bh, sit, sprawl, armPose, legPose, phase) => {
  const ph = Number(phase) || 0;
  const by = -(Number(bh) || 230) / 2;
  const baseTop = bh / 2 - 4, blend = Math.max(sit, sprawl);
  [-1, 1].forEach((side, idx) => {
    const lx = side * 36, dangleY = legPose === "fly_dangle" ? Math.sin(phase * 3.8 + idx * Math.PI) * 5 : 0;
    const endX = MB.lerp(lx + side * 3, side * (52 + sprawl * 14), blend);
    const endY = MB.lerp(baseTop + 44 + dangleY, baseTop + (14 - sprawl * 4), blend);
    if (blend > 0.25) {
      ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 5.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(lx, baseTop); ctx.quadraticCurveTo(lx + side * 12, endY + 2, endX, endY); ctx.stroke(); ctx.restore();
    } else {
      MB.drawCleanInkLine(ctx, lx, baseTop, endX, endY, { width: 5.4, amp: 1.0, overshoot: 2.8, seed: 20 + idx });
    }
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(endX - 13, endY - 5, 26, 13, 6, 30 + idx, 0.85), { width: 4.2, fill: "#fffdf6", overshoot: 2.2 });
  });
  const shY = -bh / 2 + bh * 0.50, wave = Math.sin(phase * 1.2) * 4.2;
  let lx1 = bx - 22, ly1 = shY + 44 + wave, rx1 = bx + bw + 22, ry1 = shY + 44 - wave;
  if (["wave_hand", "freeze_up", "touch_helmet", "hold_phone", "sprawl_limp"].includes(armPose)) {
    const shY = by + bh * 0.48;
    const ink = { width: 5, color: "#1d1b19", amp: 1.0, overshoot: 2.2, seed: 31 };
    const paw = (hx, hy, seed) => {
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hx - 7, hy - 7, 14, 14, 7, seed, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
    };
    if (armPose === "wave_hand") {
      const wave = Math.sin(ph * 5.2) * 18;
      const lx = bx - 16, ly = by + bh * 0.74;
      const rx = bx + bw + 34 + wave, ry = by - bh * 0.08;
      MB.drawCleanInkLine(ctx, bx + 6, shY, lx, ly, ink);
      paw(lx, ly, 32);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 26, by + bh * 0.18, { ...ink, seed: 35 });
      MB.drawCleanInkLine(ctx, bx + bw + 26, by + bh * 0.18, rx, ry, { ...ink, seed: 37 });
      paw(rx, ry, 38);
      MB.drawCleanInkLine(ctx, bx + bw + 44 + wave * 0.7, by - bh * 0.12, bx + bw + 52 + wave * 0.7, by - bh * 0.03, { width: 2.2, color: "rgba(29,27,25,0.55)", amp: 0.4, overshoot: 1, seed: 41 });
    } else if (armPose === "freeze_up") {
      const lx = bx - 22, ly = by + bh * 0.34;
      const rx = bx + bw + 28, ry = by + bh * 0.02;
      MB.drawCleanInkLine(ctx, bx + 6, shY, lx, ly, { ...ink, seed: 43 });
      paw(lx, ly, 44);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.22, { ...ink, seed: 45 });
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.22, rx, ry, { ...ink, seed: 47 });
      paw(rx, ry, 48);
    } else if (armPose === "touch_helmet") {
      const rub = Math.sin(ph * 3.6) * 3.5;
      const lx = bx - 14, ly = by + bh * 0.76;
      const rx = bx + bw * 0.64 + rub, ry = by + 6;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 2, lx, ly, { ...ink, seed: 49 });
      paw(lx, ly, 50);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.14, { ...ink, seed: 51 });
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.14, rx, ry, { ...ink, seed: 53 });
      paw(rx, ry, 54);
    } else if (armPose === "hold_phone") {
      MB.drawCleanInkLine(ctx, bx + 8, shY + 4, -14, by + bh * 0.56, { ...ink, seed: 55 });
      MB.drawCleanInkLine(ctx, bx + bw - 8, shY + 4, 14, by + bh * 0.56, { ...ink, seed: 59 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-13, by + bh * 0.45, 26, 38, 5, 57, 0.8), { width: 3.2, fill: "#2b2d38", overshoot: 1.8 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-10, by + bh * 0.47, 20, 31, 3, 58, 0.6), { width: 2.0, fill: "rgba(218, 240, 255, 0.92)", overshoot: 1.2 });
      paw(-14, by + bh * 0.56, 56);
      paw(14, by + bh * 0.56, 60);
    } else if (armPose === "sprawl_limp") {
      const lx = bx - 36, ly = by + bh * 0.78;
      const rx = bx + bw + 36, ry = by + bh * 0.78;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 6, lx, ly, { ...ink, seed: 61 });
      paw(lx, ly, 62);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY + 6, rx, ry, { ...ink, seed: 63 });
      paw(rx, ry, 64);
    }
    return;
  }

  if (armPose === "prop_chin") { lx1 = -14; ly1 = shY - 16; }
  else if (armPose === "fly_gentle") { lx1 = bx - 24; ly1 = shY + 26 + wave; rx1 = bx + bw + 24; ry1 = shY + 26 - wave; }
  else if (armPose === "heavy_droop") { lx1 = bx - 18; ly1 = shY + 56; rx1 = bx + bw + 18; ry1 = shY + 56; }
  else if (armPose === "salute_weak") { lx1 = bx - 10; ly1 = shY - 18; }
  MB.drawCleanInkLine(ctx, bx + 3, shY, lx1, ly1, { width: 5, amp: 1.1, overshoot: 2.2, seed: 130 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(lx1 - 7, ly1 - 5, 14, 14, 7, 131, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
  MB.drawCleanInkLine(ctx, bx + bw - 3, shY, rx1, ry1, { width: 5, amp: 1.1, overshoot: 2.2, seed: 140 });
  MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(rx1 - 7, ry1 - 5, 14, 14, 7, 141, 0.9), { width: 3.8, fill: "#fffdf6", overshoot: 1.8 });
};

```

## master-base/js/core.js

```
(() => {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const W = 540, H = 960;

  if (window.__MASTERBASE_HEADLESS__) {
    const pc = document.getElementById("previewControls");
    if (pc) pc.style.display = "none";
  }

  let REGISTRY = { ...MB.DEFAULT_REGISTRY };
  const state = { voDurationSec: 10, cues: [], dirs: [], words: [], env: [], subtitleMode: "clean_srt" };
  const sp = {
    x: new MB.Spring(254), y: new MB.Spring(542), tilt: new MB.Spring(0.02), slouch: new MB.Spring(8),
    sit: new MB.Spring(0), sprawl: new MB.Spring(0), fly: new MB.Spring(0),
    wingAng: new MB.Spring(0.22), wingDroop: new MB.Spring(0.1),
    lid: new MB.Spring(0.75), pupil: new MB.Spring(4.5), lx: new MB.Spring(0), ly: new MB.Spring(2.4),
    ear: new MB.Spring(0.2), smile: new MB.Spring(0.35)
  };
  let curBg = [245, 224, 152], cam = { zoom: 1, panX: 0, panY: 0, tilt: 0 };

  window.getTotalFrames = (fps = 30) => Math.round(Number(state.voDurationSec || 10) * fps);

  window.validateSyncIntegrity = () => {
    const errors = [];
    if (!(state.voDurationSec > 0)) errors.push("voDurationSec invalid");
    if (!state.cues.length) errors.push("SRT kosong");
    state.cues.forEach((c, i) => {
      if (c.end <= c.start) errors.push(`Cue #${c.index} durasi <= 0`);
      if (i > 0 && c.start + 0.001 < state.cues[i - 1].end) errors.push(`Cue #${c.index} overlap`);
      if (/[A-Z.,?!:;]/.test(c.text)) errors.push(`Cue #${c.index} ada huruf besar/tanda baca`);
    });
    if (state.cues.length && state.cues[state.cues.length - 1].end > state.voDurationSec + 0.05) errors.push("Cue akhir lewat VO");
    return { ok: errors.length === 0, errors };
  };

  window.initEpisode = bundle => {
    if (bundle.assetsRegistry) {
      REGISTRY = {
        poses: { ...MB.DEFAULT_REGISTRY.poses, ...(bundle.assetsRegistry.poses || {}) },
        exprs: { ...MB.DEFAULT_REGISTRY.exprs, ...(bundle.assetsRegistry.exprs || {}) },
        shots: { ...MB.DEFAULT_REGISTRY.shots, ...(bundle.assetsRegistry.shots || {}) },
        props: { ...MB.DEFAULT_REGISTRY.props, ...(bundle.assetsRegistry.props || {}) },
        bgPalettes: { ...MB.BG_PALETTES, ...(bundle.assetsRegistry.bgPalettes || {}) }
      };
    }
    state.voDurationSec = Number(bundle.voDurationSec || 10);
    state.dirs = MB.parseDirs(bundle.script, REGISTRY.bgPalettes);
    state.words = (bundle.words || []).map(w => Object.freeze({ word: MB.cleanText(w.word), start: +w.start, end: +w.end }));
    state.env = bundle.audioEnvelope || [];
    state.subtitleMode = bundle.subtitleMode || "clean_srt";

    const hdr = document.getElementById("headerTitle");
    if (hdr && bundle.episodeNum) hdr.textContent = `battery1persen · #${bundle.episodeNum} ${bundle.episodeTitle || ""}`.trim();

    const rawCues = MB.parseSrt(bundle.srt);
    state.cues = MB.alignCuesToDirs(rawCues, state.dirs);
    return window.validateSyncIntegrity();
  };

  window.renderFrameAt = (frameIdx, fps = 30) => {
    const dt = 1 / fps, tAudio = frameIdx * dt;
    const activeCue = state.cues.find(c => tAudio >= c.start && tAudio <= c.end) || null;
    const refCue = activeCue || [...state.cues].reverse().find(c => tAudio >= c.start) || state.cues[0] || { pose: "bungkuk_lelah", expr: "", shot: "medium_follow", prop: "none", bg: [245, 224, 152] };

    for (let c = 0; c < 3; c++) curBg[c] = MB.lerp(curBg[c], refCue.bg[c], 0.08);
    ctx.fillStyle = `rgb(${Math.round(curBg[0])},${Math.round(curBg[1])},${Math.round(curBg[2])})`;
    ctx.fillRect(0, 0, W, H);

    const p = REGISTRY.poses[refCue.pose] || Object.values(REGISTRY.poses)[0];
    const exObj = (refCue.expr && REGISTRY.exprs && REGISTRY.exprs[refCue.expr]) ? REGISTRY.exprs[refCue.expr] : null;
    const env = state.env[frameIdx] || { open: 0, shape: "closed" };
    const isFreeze = p.motion === "freeze";
    const nod = isFreeze ? { droop: 0, snap: 0 } : MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = isFreeze ? 0 : Math.sin(ph);
    const ex = isFreeze ? 5 : (p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0));
    const ey = isFreeze ? -3 : (p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : (p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 3.4 : br * 2.2)));
    const resignTilt = p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 0.032 : (p.motion === "look_glance" ? Math.sin(ph * 1.15) * 0.018 : 0);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + resignTilt + nod.droop * 0.075 - nod.snap * 0.03, dt);
    const slouch = sp.slouch.step((p.slouchH || 8) + nod.droop * 5, dt);
    const sit = sp.sit.step(p.sitBlend || 0, dt), sprawl = sp.sprawl.step(p.sprawlBlend || 0, dt), fly = sp.fly.step(p.flyHeight || 0, dt);
    const wingAng = sp.wingAng.step((p.wingAngle ?? 0.22) + br * 0.04, dt), wingDroop = sp.wingDroop.step(p.wingDroop ?? 0.1, dt);

    const tLid = exObj?.lidDrop ?? p.lidDrop ?? 0.74;
    const tPupil = exObj?.pupilR ?? p.pupilR ?? 4.5;
    const glanceX = p.motion === "look_glance" ? Math.sin(ph * 1.35) * 1.8 : 0;
    const tLookX = (exObj?.eyeLookX ?? p.eyeLookX ?? 0) + glanceX;
    const tLookY = exObj?.eyeLookY ?? p.eyeLookY ?? 2.4;
    const tEar = exObj?.earDroop ?? p.earDroop ?? 0.2;
    const tSmile = exObj?.smile ?? p.smile ?? 0.35;
    const activeBrow = exObj?.browMode || p.browMode || "sleepy";

    const lid = sp.lid.step(tLid, dt), pupilR = sp.pupil.step(tPupil, dt);
    const lookX = sp.lx.step(tLookX, dt), lookY = sp.ly.step(tLookY, dt);
    const ear = sp.ear.step(tEar + nod.droop * 0.14, dt), smile = sp.smile.step(tSmile, dt);

    const s = REGISTRY.shots[refCue.shot] || REGISTRY.shots.medium_follow;
    const headY = cy - (230 - slouch) * 0.16;
    const ax = (s.anchor === "head" || s.anchor === "floor" || s.anchor === "body") ? cx : 254;
    const ay = s.anchor === "head" ? headY : (s.anchor === "floor" ? 640 : (s.anchor === "body" ? cy : 540));
    const prog = activeCue ? Math.max(0, Math.min(1, (tAudio - activeCue.start) / Math.max(0.2, activeCue.end - activeCue.start))) : 0;

    cam.zoom = MB.lerp(cam.zoom, (s.zoom || 1) + (s.dolly || 0) * prog, 0.08);
    cam.panX = MB.lerp(cam.panX, (s.panX || 0) + (254 - ax) * (s.anchor === "head" ? 0.5 : 0), 0.08);
    cam.panY = MB.lerp(cam.panY, s.anchor === "head" ? Math.max(s.panY || 0, 560 - headY) : (s.panY || 0), 0.08);
    cam.tilt = MB.lerp(cam.tilt, Math.sin(ph * 0.6) * (s.tiltAmp || 0), 0.06);

    ctx.save();
    ctx.translate(ax + cam.panX, ay + cam.panY); ctx.rotate(cam.tilt); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-ax, -ay);

    const groundY = 708, shadowScale = Math.max(0.55, 1 - fly / 160);
    ctx.fillStyle = `rgba(29,27,25,${(0.14 * shadowScale).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(cx, groundY, 96 * (1 + sprawl * 0.3) * shadowScale, 15 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
    MB.drawCleanInkLine(ctx, cx - 98 * shadowScale, groundY + 1, cx + 104 * shadowScale, groundY, { width: 3.3, color: `rgba(29,27,25,${(0.52 * shadowScale).toFixed(3)})`, amp: 1.15, overshoot: 4.0, seed: 91 });

    ctx.font = '15px "Patrick Hand", cursive'; ctx.fillStyle = "rgba(29,27,25,0.42)"; ctx.textAlign = "center"; ctx.fillText("@jadikancerita", 254, 754);

    const bw = 152 + sprawl * 10, bh = 230 - slouch, bx = -bw / 2, by = -bh / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);

    MB.drawWings(ctx, bx, bw, by + bh * 0.43, wingAng, wingDroop, refCue.pose === "ngambang_pasrah");
    MB.drawTail(ctx, bx + bw - 8, by + bh * 0.78, p.tailPose || "lazy", ph);
    MB.drawEarsAndCap(ctx, by, ear);

    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx, by, bw, bh, 26, 14, 1.05), { width: 5.4, fill: "#fffdf6", overshoot: 4.5 });
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx + 1.6, by + 1.6, bw - 3.2, bh - 3.2, 25, 29, 1.55), { width: 1.85, color: "rgba(29,27,25,0.36)", overshoot: 3.2 });

    const barX = bx + 14, barY = by + bh - 35, barW = bw - 28, pulse = 0.56 + 0.30 * Math.sin(ph * 1.2);
    ctx.fillStyle = `rgba(222,72,62,${pulse.toFixed(2)})`; ctx.beginPath(); ctx.roundRect(barX, barY, barW, 22, 8); ctx.fill();
    MB.drawCleanInkLine(ctx, barX + 2, barY - 4, barX + barW - 2, barY - 4, { width: 2.1, color: "rgba(29,27,25,0.42)", amp: 0.6, overshoot: 1.6, seed: 48 });
    ctx.font = 'bold 24px "Patrick Hand", cursive'; ctx.fillStyle = `rgba(185,42,35,${pulse.toFixed(2)})`; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText("1%", 0, barY - 5);

    MB.drawFace(ctx, by + bh * 0.36, { lidDrop: lid, pupilR, eyeLookX: lookX, eyeLookY: lookY, browMode: activeBrow, smile, mouthOpen: env.open, mouthShape: env.shape, phase: ph, nodDroop: nod.droop });
    MB.drawLimbs(ctx, bx, bw, bh, sit, sprawl, p.armPose || "droop", p.legPose || "stand", ph);
    ctx.restore();

    MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY }, time: tAudio, frame: frameIdx, cueStart: Number(refCue.start || 0) });
    ctx.restore();

    MB.drawSubtitle(ctx, activeCue, state.words, tAudio, state.subtitleMode);
  };

  if (!window.__MASTERBASE_HEADLESS__) {
    window.initEpisode({
      episodeNum: "014", episodeTitle: "Pratinjau Modular", voDurationSec: 6.0,
      script: '[POSE: bungkuk_lelah] [SHOT: medium_follow] [PROP: none] [BG: warm_cream]\n"daya tinggal satu persen"',
      srt: "1\n00:00:00,200 --> 00:00:03,800\ndaya tinggal satu persen\n"
    });
    let simFrame = 0, playing = false, timer = null;
    window.renderFrameAt(0, 30);
    document.getElementById("btnSim")?.addEventListener("click", () => {
      playing = !playing;
      document.getElementById("btnSim").textContent = playing ? "⏸ Pause" : "▶ Test Simulasi";
      if (playing) timer = setInterval(() => { simFrame = (simFrame + 1) % 180; window.renderFrameAt(simFrame, 30); }, 1000 / 30);
      else clearInterval(timer);
    });
    document.getElementById("btnReset")?.addEventListener("click", () => { simFrame = 0; window.renderFrameAt(0, 30); });
  }
})();

```

## master-base/js/parser.js

```
window.MB = window.MB || {};

MB.BG_PALETTES = {
  warm_cream: [245, 224, 152],
  warm_gold: [247, 220, 111],
  lavender_night: [212, 198, 228],
  soft_mint: [186, 224, 202],
  peach_afternoon: [242, 204, 165],
  sage_morning: [212, 228, 188]
};

MB.DEFAULT_REGISTRY = {
  poses: {
    bungkuk_lelah: { yOffset: 13, tilt: 0.075, slouchH: 20, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.08, wingDroop: 0.44, lidDrop: 0.80, pupilR: 4.4, eyeLookX: 0, eyeLookY: 3.0, earDroop: 0.48, smile: 0.28, browMode: "empathetic", armPose: "heavy_droop", legPose: "stand", tailPose: "drag_ground", nodAmp: 1.35 },
    berdiri: { yOffset: 0, tilt: 0.0, slouchH: 0, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.22, wingDroop: 0.0, lidDrop: 0.72, pupilR: 4.6, eyeLookX: 0, eyeLookY: 2.0, earDroop: 0.15, smile: 0.45, browMode: "sleepy", armPose: "droop", legPose: "stand", tailPose: "lazy", nodAmp: 1.0 }
  },
  exprs: {},
  shots: { medium_follow: { zoom: 1.04, anchor: "body", panX: 0, panY: 0, tiltAmp: 0.006, dolly: 0.02 } },
  props: { none: [] },
  bgPalettes: { ...MB.BG_PALETTES }
};

MB.cleanText = r => String(r || "").toLowerCase().replace(/[-–—]/g, " ").replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

MB.parseTs = ts => {
  const m = String(ts || "").trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000) : 0;
};

MB.parseSrt = srtText => {
  return String(srtText || "").trim().split(/\r?\n\s*\r?\n/).map((b, idx) => {
    const lines = b.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const tm = lines[1] && lines[1].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!tm) return null;
    return Object.freeze({
      index: idx + 1,
      start: +MB.parseTs(tm[1]).toFixed(3),
      end: +MB.parseTs(tm[2]).toFixed(3),
      text: MB.cleanText(lines.slice(2).join(" "))
    });
  }).filter(Boolean);
};

MB.parseDirs = (mdText, customPalettes = {}) => {
  const palettes = { ...MB.BG_PALETTES, ...(customPalettes || {}) };
  let pose = "bungkuk_lelah", expr = "", shot = "medium_follow", prop = "none", bg = palettes.warm_cream;
  const out = [];
  for (const raw of String(mdText || "").split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const pm = l.match(/\[POSE:\s*([a-z0-9_]+)\]/i); if (pm) pose = pm[1].toLowerCase();
    const exm = l.match(/\[(?:EXPR|EMOTION):\s*([a-z0-9_]+)(?:[^\]]*)\]/i); if (exm) expr = exm[1].toLowerCase();
    const sm = l.match(/\[SHOT:\s*([a-z0-9_]+)\]/i); if (sm) shot = sm[1].toLowerCase();
    const prm = l.match(/\[PROP:\s*([^\]]+)\]/i); if (prm) prop = prm[1].trim().toLowerCase();
    const bm = l.match(/\[BG:\s*([a-z0-9_]+)\]/i); if (bm && palettes[bm[1].toLowerCase()]) bg = palettes[bm[1].toLowerCase()];
    const noTags = l.replace(/\[[^\]]+\]/g, " ");
    for (const qm of noTags.matchAll(/"([^"]+)"/g)) {
      if (qm[1].trim()) out.push({ pose, expr, shot, prop, bg, text: MB.cleanText(qm[1]) });
    }
  }
  return out.length ? out : [{ pose, expr, shot, prop, bg, text: "" }];
};

MB.alignCuesToDirs = (rawCues, dirs) => {
  if (!dirs || !dirs.length) return rawCues.map(c => Object.freeze({ ...c }));
  if (dirs.length === 1) return rawCues.map(c => Object.freeze({ ...c, ...dirs[0] }));

  const dirTokens = dirs.map(d => (d.text || "").split(" ").filter(Boolean));
  const dirWeights = dirTokens.map(toks => Math.max(1, toks.length));
  const totalDirW = dirWeights.reduce((a, b) => a + b, 0);
  const cumDir = [];
  let accD = 0;
  for (const w of dirWeights) {
    cumDir.push(accD / totalDirW);
    accD += w;
  }

  const cueTokens = rawCues.map(c => (c.text || "").split(" ").filter(Boolean));
  const cueWeights = cueTokens.map(toks => Math.max(1, toks.length));
  const totalCueW = cueWeights.reduce((a, b) => a + b, 0);

  let curIdx = 0;
  let accC = 0;
  return rawCues.map((c, i) => {
    const midProg = (accC + cueWeights[i] * 0.5) / Math.max(1, totalCueW);
    accC += cueWeights[i];

    let baseIdx = 0;
    for (let j = 0; j < cumDir.length; j++) {
      if (midProg >= cumDir[j]) baseIdx = j;
    }

    const cToks = cueTokens[i];
    const winStart = curIdx;
    const winEnd = Math.min(dirs.length - 1, Math.max(curIdx + 2, baseIdx + 1));
    let bestIdx = Math.max(curIdx, baseIdx);
    let bestScore = 0;

    if (cToks.length) {
      for (let j = winStart; j <= winEnd; j++) {
        const dSet = new Set(dirTokens[j]);
        if (!dSet.size) continue;
        let hits = 0;
        for (const t of cToks) if (dSet.has(t)) hits++;
        const score = hits / cToks.length;
        if (score >= 0.34 && score > bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }
    }

    curIdx = bestIdx;
    const { text: _dirText, ...dirProps } = dirs[bestIdx];
    return Object.freeze({ ...c, ...dirProps });
  });
};

```

## master-base/js/props.js

```
window.MB = window.MB || {};
(() => {
  const CORE_50 = [
    "battery_meletus","jam_dinding","awan_hujan","burung_terbang","komen_melayang",
    "hp_scroll","notif_hp","charger_colokan","kopi_panas","mie_instan",
    "dompet_kosong","saldo_tipis","galon_kosong","kipas_angin","bantal_selimut",
    "alarm_pagi","kunci_motor","helm_motor","payung_lipat","tas_ransel",
    "laptop_kerja","deadline_merah","kalender_tanggal","struk_belanja","paket_cod",
    "sinyal_hilang","wifi_putus","powerbank_low","earphone_kusut","gelas_es_teh",
    "piring_kosong","uang_receh","kartu_atm","motor_mogok","lampu_merah",
    "macet_klakson","kacamata_melorot","buku_catatan","pulpen_macet","kursi_plastik",
    "lampu_bohlam","stopkontak","sandal_jepit","botol_minum","tisu_kotak",
    "camilan_bungkus","tanda_tanya","hati_retak","api_semangat","bintang_pusing"
  ];
  const EXTRA_50 = [
    "parkiran_lambaian","parkiran_salah_alamat","parkiran_helm","hujan_jendela","papan_tulis",
    "meja_kelas","wastafel_toilet","mikrofon_panggung","tas_sekolah","kereta_komuter",
    "halte_bus","kasir_minimarket","antrian_panjang","timbangan_badan","cermin_retak",
    "sapu_lidi","ember_air","jemuran_baju","setrika_panas","kompor_gas",
    "wajan_gosong","kulkas_kosong","kasur_lantai","guling_lusuh","jendela_malam",
    "bulan_sabit","matahari_terik","petir_sambar","daun_gugur","kucing_tetangga",
    "nyamuk_nakal","kecoa_terbang","cicak_dinding","piala_debu","medali_kertas",
    "amplop_coklat","surat_tagihan","tiket_bioskop","popcorn_tumpah","kamera_hp",
    "ring_light","mic_podcast","gitar_tua","bola_kempes","raket_nyamuk",
    "obat_pusing","termometer_demam","masker_kain","hand_sanitizer","koper_liburan"
  ];
  const ALL_100 = [...CORE_50, ...EXTRA_50];
  const SLOTS = { kiri: { x: 100, y: 374 }, tengah: { x: 242, y: 332 }, kanan: { x: 382, y: 374 } };
  const PAIR_SLOTS = [{ x: 102, y: 372 }, { x: 380, y: 372 }];
  const SLOT_ORDER = ["kiri", "tengah", "kanan"];
  const TRAVERSE_SET = new Set(["burung_terbang","awan_hujan","nyamuk_nakal","kecoa_terbang","motor_mogok","kereta_komuter","sandal_jepit","uang_receh","daun_gugur"]);
  MB.PROP_CATALOG = { CORE_50, EXTRA_50, ALL_100 };
  MB.pickEpisodeProps = (count = 3, usedHistory = [], extraCatalog = []) => {
    const used = new Set((usedHistory || []).map(x => String(x).toLowerCase()));
    const legacyExtra = (extraCatalog || []).map(x => String(x).toLowerCase()).filter(x => x && x !== "none" && !ALL_100.includes(x));
    const allExtra = [...EXTRA_50, ...legacyExtra];
    let poolCore = CORE_50.filter(x => !used.has(x)), poolExtra = allExtra.filter(x => !used.has(x));
    if (poolCore.length < count) poolCore = [...CORE_50];
    if (poolExtra.length < count) poolExtra = [...allExtra];
    const picked = [];
    while (picked.length < count) {
      const src = ((Math.random() < 0.90 && poolCore.length > 0) || poolExtra.length === 0) ? poolCore : poolExtra;
      const item = src.splice(Math.floor(Math.random() * src.length), 1)[0];
      if (item && !picked.includes(item)) picked.push(item);
    }
    return picked;
  };
  MB.parsePropSpec = raw => {
    const str = String(raw || "none").trim().toLowerCase();
    if (!str || str === "none") return [];
    return str.split(/[,+|]+/).map(s => s.trim()).filter(Boolean).slice(0, 3).map((tok, i) => {
      const [name, slotRaw] = tok.split("@").map(x => x.trim());
      return { name, slot: SLOTS[slotRaw] ? slotRaw : SLOT_ORDER[i % 3], explicitSlot: Boolean(SLOTS[slotRaw]) };
    }).filter(x => x.name && x.name !== "none");
  };
  function drawWindowCard(ctx, w, h, fill, seed, boil) {
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-w / 2, -h / 2, w, h, 14, seed + boil, 0.85), { width: 3.4, fill, overshoot: 2.2 });
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 11, seed + 7, 0.6), { width: 1.4, color: "rgba(29,27,25,0.22)", overshoot: 1.5 });
  }
  function drawSinglePropArt(ctx, name, cx, cy, localT, ph, boil, scale = 1.0) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(scale, scale);
    ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const bob = Math.sin(ph * 1.9) * 3.5;
    const ICONS = {
      kopi_panas:"R -34 -18 62 62 10 w;Q 28 -6 58 8 28 28;E 0 -13 28 6 c;S;L -40 50 36 50",
      gelas_es_teh:"P o -30 -30 30 -30 22 48 -22 48;R -16 -16 16 16 3 w;R 3 2 15 15 3 w;L 8 -30 24 -56",
      botol_minum:"R -10 -54 20 14 3 r;P b -10 -40 10 -40 26 -18 26 48 -26 48 -26 -18;R -26 -2 52 24 2 w",
      charger_colokan:"R -26 -34 52 46 8 w;L -12 -34 -12 -50;L 12 -34 12 -50;Q 0 12 0 58 40 30",
      dompet_kosong:"R -44 -24 88 58 9 c;R 8 -8 38 24 6 n;C 20 4 4 w;Q -26 -36 -12 -52 2 -38",
      saldo_tipis:"R -46 -30 92 60 8 g;T 0 -2 18 Rp 12;R -32 12 64 9 3 w;R -32 12 8 9 2 r",
      galon_kosong:"R -13 -56 26 14 3 b;R -34 -42 68 96 18 b;L -34 -14 34 -14;L -34 22 34 22;T 0 6 16 kosong",
      kipas_angin:"C 0 -12 40 w;E 0 -30 10 18 b;E -16 -2 18 10 b;E 16 -2 18 10 b;C 0 -12 7 k;L 0 28 0 48;E 0 52 28 7 s",
      bantal_selimut:"R -46 -36 92 36 16 w;P u -52 4 52 -6 52 46 -52 46;L -52 18 52 8",
      kunci_motor:"C -24 0 22 k;C -30 0 6 w;P s -4 -6 50 -6 50 6 40 6 40 16 30 16 30 6 -4 6",
      helm_motor:"P r -46 22 -46 -8 -24 -38 14 -40 44 -16 48 22;P b -2 -20 42 -16 46 6 -2 6;R -46 22 94 12 5 k",
      payung_lipat:"P u -52 -4 -36 -34 0 -48 36 -34 52 -4;L 0 -4 0 40;Q 0 40 0 56 -16 44",
      tas_ransel:"Q -18 -34 0 -60 18 -34;R -34 -36 68 86 24 o;R -23 6 46 34 8 y;L -23 18 23 18",
      laptop_kerja:"R -40 -38 80 54 6 k;R -33 -31 66 40 3 b;P s -40 16 40 16 56 34 -56 34",
      deadline_merah:"C 0 4 44 r;C 0 4 33 w;L 0 4 0 -20;L 0 4 18 12;T 0 -50 16 DEADLINE",
      kalender_tanggal:"R -42 -34 84 80 8 w;R -42 -34 84 22 6 r;L -22 -44 -22 -26;L 22 -44 22 -26;T 0 18 34 17",
      struk_belanja:"P w -30 -50 30 -50 30 46 20 38 10 46 0 38 -10 46 -20 38 -30 46;L -18 -32 18 -32;L -18 -16 18 -16;L -18 0 8 0;T 0 20 14 TOTAL",
      paket_cod:"R -42 -28 84 68 6 c;R -9 -28 18 68 0 n;R 8 8 28 18 3 w;T 22 17 12 COD",
      earphone_kusut:"C -30 -36 11 w;C 30 -36 11 w;Q -30 -26 60 20 -20 10;Q -20 10 -60 50 20 30;Q 30 -26 -50 0 20 10;Q 20 10 50 30 0 52",
      piring_kosong:"E 0 10 52 24 w;E 0 8 32 13 s;L -62 -22 -62 36;L 62 -22 62 36",
      uang_receh:"E -16 26 28 11 y;E -16 14 28 11 y;E -16 2 28 11 y;C 24 16 24 y;T 24 16 18 500",
      kartu_atm:"R -50 -32 100 64 9 b;R -50 -18 100 14 0 k;R -38 6 20 15 3 y;L -6 16 34 16",
      motor_mogok:"C -34 26 18 k;C 34 26 18 k;C -34 26 6 s;C 34 26 6 s;P r -34 14 -16 -10 18 -10 34 26 0 26;L 18 -10 28 -30 40 -30;C -48 -10 8 s;C -56 -26 6 s",
      lampu_merah:"R -24 -56 48 96 10 k;C 0 -36 13 r;C 0 -8 13 s;C 0 20 13 s;L 0 40 0 58",
      macet_klakson:"R -50 2 56 30 8 b;R -40 -18 34 20 6 b;C -36 34 9 k;C -8 34 9 k;P y 14 -14 26 -14 46 -32 46 24 26 6 14 6;L 52 -18 60 -24;L 54 -4 64 -4",
      kacamata_melorot:"C -26 8 22 b;C 26 8 22 b;Q -5 4 0 -6 5 4;L -48 6 -56 -20;L 48 6 56 -20",
      buku_catatan:"R -32 -46 66 92 6 g;L -20 -46 -20 46;L -6 -24 22 -24;L -6 -8 22 -8;L -6 8 12 8",
      pulpen_macet:"P b -34 26 20 -40 34 -28 -20 38;P s -34 26 -20 38 -42 48;Q -42 48 -20 58 0 44;T 34 30 22 ?!",
      kursi_plastik:"R -28 -50 56 46 10 b;R -34 -4 68 14 5 b;L -28 10 -38 52;L 28 10 38 52;L -10 10 -12 40;L 10 10 12 40",
      stopkontak:"R -40 -40 80 80 14 w;C 0 0 29 s;C -12 0 6 k;C 12 0 6 k",
      sandal_jepit:"E -22 4 19 44 g;E 24 4 19 44 g;L -36 -6 -22 -24 -8 -6;L 10 -6 24 -24 38 -6",
      tisu_kotak:"P w -16 -12 -22 -48 0 -34 16 -52 18 -12;R -46 -14 92 56 9 b;E 0 -12 24 6 k",
      camilan_bungkus:"P o -30 -46 -20 -38 -10 -46 0 -38 10 -46 20 -38 30 -46 36 46 -36 46;C 0 6 20 y;T 0 6 15 krip",
      tanda_tanya:"C 0 0 46 y;T 0 4 64 ?",
      hati_retak:"P r 0 44 -46 0 -42 -30 -18 -40 0 -22 18 -40 42 -30 46 0;L 0 -22 -10 -4 8 10 -4 24 0 44",
      api_semangat:"P o 0 -54 18 -24 34 -30 40 16 22 46 -22 46 -40 16 -28 -20 -16 -6;P y 0 -10 18 22 8 44 -10 44 -18 22",
      bintang_pusing:"P y 0 -34 9 -12 33 -10 15 6 21 30 0 17 -21 30 -15 6 -33 -10 -9 -12;Q -52 10 0 60 52 10;C -46 -26 5 o;C 46 -30 5 o",
      papan_tulis:"R -54 -40 108 70 4 c;R -46 -32 92 54 2 k;L -34 30 -44 54;L 34 30 44 54;R 10 24 24 6 2 w",
      meja_kelas:"R -52 -10 104 14 3 c;L -40 4 -40 48;L 40 4 40 48;R -30 4 60 16 2 n;R -16 -24 34 14 2 b",
      wastafel_toilet:"P w -46 0 46 0 30 30 -30 30;R -12 30 24 24 3 w;L -4 0 -4 -30 18 -30 18 -20;C 18 -8 4 b",
      mikrofon_panggung:"C 0 -32 22 s;L -20 -32 20 -32;R -9 -12 18 28 5 k;L 0 16 0 50;E 0 52 26 6 k",
      tas_sekolah:"Q -20 -26 0 -58 20 -26;R -44 -28 88 68 14 b;R -44 -28 88 30 12 r;R -8 -4 16 14 3 y",
      kereta_komuter:"R -56 -32 112 60 14 w;R -56 4 112 12 0 r;R -46 -22 26 20 4 b;R -13 -22 26 20 4 b;R 20 -22 26 20 4 b;C -32 34 9 k;C 32 34 9 k;L -60 46 60 46",
      halte_bus:"R -52 -46 104 14 4 r;L -42 -32 -42 50;L 42 -32 42 50;R -34 14 68 10 2 c;R -16 -24 32 22 3 b;T 0 -13 13 BUS",
      kasir_minimarket:"R -48 8 96 40 5 b;R -32 -30 46 30 4 k;R -26 -24 34 18 2 g;L -9 0 -9 8;R 22 -8 22 16 2 w;T 0 28 14 KASIR",
      antrian_panjang:"C -38 -20 12 n;R -50 -6 24 48 10 r;C -6 -20 12 n;R -18 -6 24 48 10 b;C 26 -20 12 n;R 14 -6 24 48 10 g;T 50 16 18 ...",
      timbangan_badan:"R -44 -36 88 80 14 s;C 0 -10 18 w;L 0 -10 10 -20;E -18 28 10 7 w;E 18 28 10 7 w",
      cermin_retak:"E 0 -6 36 50 b;L -10 -46 4 -18 -12 0 10 20 0 44;L 4 -18 32 -28;L -12 0 -34 8",
      sapu_lidi:"L 22 -54 -6 2;P c -10 -2 4 6 2 54 -44 34;L -6 6 -26 44;L -2 8 -12 50;R -14 -2 22 9 3 r",
      ember_air:"Q -36 -14 0 -62 36 -14;P b -40 -16 40 -16 28 46 -28 46;E 0 -16 40 10 w;C 46 12 5 b",
      jemuran_baju:"Q -56 -34 0 -22 56 -34;P r -46 -28 -30 -28 -20 -16 -28 -10 -30 16 -48 16 -50 -10 -56 -16;P b 2 -28 34 -28 30 30 20 30 18 0 14 30 4 30;R -12 -32 8 14 2 y",
      setrika_panas:"P b -50 30 -36 -4 0 -16 50 30;Q -26 -8 4 -52 28 4;R -52 30 104 10 3 s;S",
      kompor_gas:"R -50 2 100 38 6 s;C -26 22 7 k;C 26 22 7 k;E 0 0 30 6 k;P b -18 -2 -12 -24 -4 -8 2 -30 10 -8 16 -22 20 -2",
      wajan_gosong:"E -10 14 40 20 k;E -10 10 28 12 c;L 28 8 60 -10;S",
      kulkas_kosong:"R -34 -56 68 110 8 w;L -34 -18 34 -18;L 20 -42 20 -28;L 20 -6 20 16;L -24 16 8 16;T -6 34 13 kosong",
      kasur_lantai:"R -56 8 112 30 9 b;R -50 -6 36 18 8 w;L -56 24 56 24;L -60 46 60 46",
      guling_lusuh:"R -54 -18 108 42 21 n;L -36 -18 -36 24;L 36 -18 36 24;R -8 -4 18 16 2 g;L -54 3 -62 12;L 54 3 62 -8",
      bulan_sabit:"C 0 0 42 y;C 20 -12 34 k;C 38 26 3 y;C -48 -34 3 y",
      matahari_terik:"C 0 0 28 y;L 0 -40 0 -56;L 0 40 0 56;L -40 0 -56 0;L 40 0 56 0;L -28 -28 -40 -40;L 28 28 40 40;L -28 28 -40 40;L 28 -28 40 -40",
      petir_sambar:"E -12 -34 30 17 s;E 18 -32 28 18 s;P y 4 -18 -20 16 -2 16 -14 54 24 6 6 6 20 -18",
      daun_gugur:"P o -34 20 -20 -22 20 -36 26 -2 -4 24;L -44 34 16 -24;P g 14 44 24 22 46 16 40 38",
      kucing_tetangga:"P o -34 -10 -34 -48 -12 -30 12 -30 34 -48 34 -10;C 0 2 36 o;C -13 -4 4 k;C 13 -4 4 k;P p -5 8 5 8 0 14;L -16 14 -48 8;L -16 20 -46 26;L 16 14 48 8;L 16 20 46 26",
      nyamuk_nakal:"E -18 -20 24 10 b;E 18 -20 24 10 b;E 0 2 12 22 k;C 0 -24 9 k;L 0 -32 0 -52;L -10 4 -34 30;L 10 4 34 30;L -8 16 -20 46;L 8 16 20 46",
      kecoa_terbang:"E -30 -6 26 12 n;E 30 -6 26 12 n;E 0 6 18 32 c;C 0 -28 11 c;Q -4 -36 -20 -56 -38 -46;Q 4 -36 20 -56 38 -46;L 0 -8 0 36;L -16 20 -34 36;L 16 20 34 36",
      cicak_dinding:"Q 0 14 4 52 30 46;E 0 0 14 28 g;E 0 -36 13 15 g;L -10 -16 -32 -26 -36 -40;L 10 -16 32 -26 36 -40;L -10 14 -32 22 -34 38;L 10 14 32 22 40 36;C -6 -40 3 k;C 6 -40 3 k",
      piala_debu:"Q -30 -40 -56 -20 -22 -6;Q 30 -40 56 -20 22 -6;P y -30 -46 30 -46 20 -4 6 8 -6 8 -20 -4;R -6 8 12 24 1 y;R -26 32 52 16 3 c;C -48 40 6 s;C 44 30 5 s",
      medali_kertas:"P r -28 -54 -10 -54 6 -10 -8 -4;P b 28 -54 10 -54 -6 -10 8 -4;C 0 20 30 w;T 0 20 28 1",
      amplop_coklat:"R -48 -30 96 62 5 c;L -48 -28 0 8 48 -28;C 0 8 8 r",
      surat_tagihan:"R -34 -48 68 96 4 w;T 0 -32 13 TAGIHAN;L -22 -14 22 -14;L -22 0 22 0;L -22 14 6 14;C 14 30 11 r;T 14 30 15 !",
      tiket_bioskop:"P y -52 -26 52 -26 52 -8 42 0 52 8 52 26 -52 26 -52 8 -42 0 -52 -8;L 20 -26 20 26;T -12 0 17 BIOSKOP",
      popcorn_tumpah:"P r -12 -20 34 6 6 46 -38 20;L -16 -4 -12 30;C 12 -30 10 y;C 28 -18 11 y;C 36 2 9 y;C 4 -16 9 y;C 46 30 8 y;C 30 44 7 y",
      ring_light:"C 0 -14 40 w;C 0 -14 26 n;L 0 26 0 44;L 0 44 -24 58;L 0 44 24 58",
      mic_podcast:"R -18 -50 36 56 18 k;L -10 -34 10 -34;L -10 -22 10 -22;Q -30 -14 0 40 30 -14;L 0 14 0 44;R -26 44 52 10 4 s",
      gitar_tua:"C -10 26 28 c;C 6 -2 20 c;C -6 16 9 k;L -4 16 36 -44;R 30 -58 18 18 3 k",
      bola_kempes:"P w -44 34 -40 4 -18 -10 -2 8 18 -16 42 6 46 34;P k -12 14 4 10 12 24 -2 32;L -52 36 54 36",
      raket_nyamuk:"E 0 -20 30 36 w;L -26 -36 26 -36;L -30 -20 30 -20;L -26 -4 26 -4;L 0 -56 0 16;R -9 16 18 40 5 r",
      obat_pusing:"R -40 -22 46 68 8 o;R -34 -38 34 16 3 w;R -34 0 34 22 2 w;E 30 26 22 11 r;E 30 -4 11 11 w",
      termometer_demam:"R -9 -54 18 82 9 w;C 0 34 18 r;R -4 -26 8 54 3 r;L 14 -38 24 -38;L 14 -18 24 -18;L 14 2 24 2",
      masker_kain:"Q -34 -16 -62 -6 -34 18;Q 34 -16 62 -6 34 18;P b -34 -20 0 -30 34 -20 34 20 0 34 -34 20;L -22 -4 22 -4;L -22 10 22 10",
      hand_sanitizer:"R -26 -18 52 68 12 g;R -9 -36 18 18 3 w;R -5 -52 10 16 2 w;R -28 -54 34 9 3 w;R -18 2 36 24 4 w",
      koper_liburan:"R -16 -54 32 24 6 n;R -40 -34 80 78 12 o;L -18 -34 -18 44;L 18 -34 18 44;C -24 52 7 k;C 24 52 7 k",
      awan_hujan:"E -22 -16 28 22 s;E 24 -16 26 20 s;E 0 -28 28 25 s;L -26 14 -34 34;L -2 16 -10 42;L 22 14 14 34",
      burung_terbang:"E 0 4 26 18 b;C 24 -10 13 b;C 28 -13 3 k;P y 36 -10 50 -6 36 -2;Q -14 -2 -30 -52 8 -6;P b -24 0 -48 -10 -44 14",
      handuk_basah:"R -32 -46 64 86 6 g;L -32 16 32 16;L -32 26 32 26;R -44 -52 88 10 5 s;C -18 50 4 b;C 12 56 5 b",
      selimut_tipis:"P u -52 -20 -26 -30 0 -20 26 -30 52 -20 52 34 26 24 0 34 -26 24 -52 34;L -40 -4 40 -4;L -40 10 40 10",
    };
    if (ICONS[name]) {
      const COL = { w: "#fffdf6", r: "#e4574c", y: "#ffe36e", b: "#a9cce3", g: "#a9dfbf", o: "#f0a04b", c: "#b9875a", s: "#c9ced3", k: "#2c3e50", p: "#f4a7a0", n: "#f6dcae", u: "#a996d3" };
      ctx.translate(0, bob); ctx.rotate(Math.sin(ph * 1.6) * 0.05); ctx.lineWidth = 3.2;
      const paint = col => { if (COL[col]) { ctx.fillStyle = COL[col]; ctx.fill(); } ctx.stroke(); };
      for (const cmd of ICONS[name].split(";")) {
        const [op, ...a] = cmd.split(" "), n = a.map(Number);
        ctx.beginPath();
        if (op === "R") { ctx.roundRect(n[0], n[1], n[2], n[3], n[4]); paint(a[5]); }
        else if (op === "C") { ctx.arc(n[0], n[1], n[2], 0, Math.PI * 2); paint(a[3]); }
        else if (op === "E") { ctx.ellipse(n[0], n[1], n[2], n[3], 0, 0, Math.PI * 2); paint(a[4]); }
        else if (op === "P") { for (let i = 1; i < a.length; i += 2) ctx.lineTo(n[i], n[i + 1]); ctx.closePath(); paint(a[0]); }
        else if (op === "L") { for (let i = 0; i < a.length; i += 2) ctx.lineTo(n[i], n[i + 1]); ctx.stroke(); }
        else if (op === "Q") { ctx.moveTo(n[0], n[1]); ctx.quadraticCurveTo(n[2], n[3], n[4], n[5]); ctx.stroke(); }
        else if (op === "T") { ctx.font = `bold ${n[2]}px "Patrick Hand",cursive`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1d1b19"; ctx.fillText(a.slice(3).join(" "), n[0], n[1]); }
        else if (op === "S") { for (let i = 0; i < 3; i++) { const t = (localT + i * 0.33) % 1, x = -16 + i * 16, y = -26 - t * 26; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 7, y - 8, x, y - 16); ctx.globalAlpha *= 1 - t * 0.6; ctx.stroke(); ctx.globalAlpha /= 1 - t * 0.6; } }
      }
      ctx.restore(); return true;
    }
    if (name === "lampu_bohlam") {
      ctx.translate(0, bob);
      const glow = 0.75 + 0.25 * Math.sin(ph * 3);
      ctx.fillStyle = `rgba(255,224,90,${0.35 * glow})`; ctx.beginPath(); ctx.arc(0, -14, 56, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3.4; ctx.fillStyle = "#ffe36e";
      ctx.beginPath(); ctx.moveTo(-17, 24); ctx.bezierCurveTo(-19, 9, -40, 4, -40, -18); ctx.arc(0, -18, 40, Math.PI, 0); ctx.bezierCurveTo(40, 4, 19, 9, 17, 24); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-8, 24); ctx.lineTo(-13, -8); ctx.lineTo(-6, -1); ctx.lineTo(0, -9); ctx.lineTo(6, -1); ctx.lineTo(13, -8); ctx.lineTo(8, 24); ctx.stroke();
      ctx.lineWidth = 3; ctx.fillStyle = "#c9ced3"; ctx.beginPath(); ctx.roundRect(-18, 24, 36, 27, 5); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, 33); ctx.lineTo(18, 33); ctx.moveTo(-18, 42); ctx.lineTo(18, 42); ctx.stroke();
      ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.arc(0, 52, 8, 0, Math.PI); ctx.fill();
      ctx.restore(); return true;
    }
    if (name === "mie_instan") {
      ctx.translate(0, bob * 0.5);
      ctx.lineWidth = 2.6;
      for (let s = 0; s < 3; s++) { const sp = (localT * 0.9 + s * 0.33) % 1, sx = -26 + s * 20, sy = -16 - sp * 30; ctx.strokeStyle = `rgba(29,27,25,${0.6 * (1 - sp)})`; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + 8, sy - 7, sx - 8, sy - 14, sx, sy - 22); ctx.stroke(); }
      ctx.strokeStyle = "#1d1b19";
      ctx.lineWidth = 3.4; ctx.fillStyle = "#f6dcae"; ctx.beginPath(); ctx.ellipse(0, 4, 54, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#d99a1e"; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const y = -4 + i * 5; ctx.beginPath(); ctx.moveTo(-34, y + 2); for (let x = -34; x < 34; x += 14) ctx.quadraticCurveTo(x + 7, y + (((x + 34) / 14) % 2 ? 9 : -5), x + 14, y + 2); ctx.stroke(); }
      ctx.strokeStyle = "#1d1b19"; ctx.lineWidth = 3.4; ctx.fillStyle = "#e4574c";
      ctx.beginPath(); ctx.moveTo(-54, 6); ctx.bezierCurveTo(-48, 34, -32, 50, -18, 52); ctx.lineTo(18, 52); ctx.bezierCurveTo(32, 50, 48, 34, 54, 6); ctx.bezierCurveTo(34, 24, -34, 24, -54, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.roundRect(-18, 52, 36, 9, 3); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(52, -42); ctx.moveTo(23, 9); ctx.lineTo(62, -34); ctx.stroke();
      ctx.restore(); return true;
    }
    if (name === "hp_scroll") {
      ctx.translate(0, bob * 0.5);
      drawWindowCard(ctx, 84, 134, "#2c3e50", 530, boil);
      ctx.save(); ctx.beginPath(); ctx.roundRect(-34, -54, 68, 106, 8); ctx.fillStyle = "#d6eaf8"; ctx.fill(); ctx.clip();
      const off = (localT * 48) % 62;
      ctx.lineWidth = 2;
      for (let r = -1; r < 3; r++) {
        const y = -50 + r * 62 + 62 - off;
        ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.roundRect(-29, y, 58, 54, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f4a7a0"; ctx.beginPath(); ctx.arc(-18, y + 11, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#a9cce3"; ctx.fillRect(-23, y + 22, 46, 20);
        ctx.beginPath(); ctx.moveTo(-7, y + 11); ctx.lineTo(20, y + 11); ctx.moveTo(-22, y + 48); ctx.lineTo(10, y + 48); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#1d1b19"; ctx.beginPath(); ctx.roundRect(-13, -61, 26, 6, 3); ctx.fill();
      const swipe = (localT * 48 / 62) % 1;
      ctx.lineWidth = 3; ctx.fillStyle = "#fffdf6"; ctx.save(); ctx.translate(34, 42 - swipe * 30); ctx.rotate(-0.75);
      ctx.beginPath(); ctx.roundRect(-10, -26, 20, 56, 10); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.restore(); return true;
    }
    if (name === "hujan_jendela" || name === "jendela_kaca" || name === "jendela_malam") {
      const isNight = name === "jendela_malam";
      drawWindowCard(ctx, 112, 134, isNight ? "#2c3e50" : "rgba(214,234,248,0.52)", 401, boil);
      MB.drawCleanInkLine(ctx, 0, -67, 0, 67, { width: 2.8, color: "rgba(29,27,25,0.68)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, -56, 4, 56, 4, { width: 2.8, color: "rgba(29,27,25,0.68)", amp: 0.6, overshoot: 1, seed: 403 });
      if (isNight) {
        ctx.fillStyle = "#f7dc6f"; ctx.beginPath(); ctx.arc(-24, -30, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#2c3e50"; ctx.beginPath(); ctx.arc(-19, -33, 10, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = "rgba(29,27,25,0.48)"; ctx.lineWidth = 2.2;
        for (let i = 0; i < 8; i++) { const dp = (ph * 1.1 + i * 0.17) % 1, dx = -38 + (i % 4) * 24 - dp * 9, dy = -52 + dp * 102; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 6, dy + 14); ctx.stroke(); }
      }
      ctx.restore(); return true;
    }
    if (name === "battery_meletus" || name === "powerbank_low") {
      const boomAt = name === "battery_meletus" ? 1.55 : 999;
      if (localT < boomAt) {
        const p = Math.min(1, localT / 1.55);
        ctx.translate(name === "battery_meletus" ? Math.sin(localT * 42) * (2 + p * 6) : 0, bob * 0.5);
        drawWindowCard(ctx, 84, 124, "#fffdf6", 501, boil);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-18, -72, 36, 12, 4, 502, 0.6), { width: 3.0, fill: "#d5d8dc", overshoot: 1 });
        ctx.fillStyle = `rgba(222,72,62,${0.55 + 0.45 * Math.sin(localT * 18)})`; ctx.beginPath(); ctx.roundRect(-30, 26, 60, 24, 6); ctx.fill();
        ctx.font = 'bold 21px "Patrick Hand",cursive'; ctx.fillStyle = "#b92a23"; ctx.textAlign = "center"; ctx.fillText(name === "battery_meletus" ? "99°C!" : "LOW 1%", 0, 14);
      } else {
        const bt = Math.min(1, (localT - boomAt) / 1.1);
        ctx.fillStyle = `rgba(247,220,111,${Math.max(0, 0.9 - bt * 0.85)})`; ctx.beginPath(); ctx.arc(0, 0, 32 + bt * 48, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3, d = 18 + bt * 56, sx = Math.cos(a) * d, sy = Math.sin(a) * d + bt * bt * 20; MB.drawCleanInkLine(ctx, sx * 0.4, sy * 0.4, sx, sy, { width: 3.2, color: i % 2 ? "#de483e" : "#1d1b19", amp: 0.5, overshoot: 1, seed: 510 + i }); }
        ctx.font = 'bold 24px "Patrick Hand",cursive'; ctx.fillStyle = `rgba(185,42,35,${Math.max(0, 1 - bt * 0.6)})`; ctx.textAlign = "center"; ctx.fillText("DUAR! 0%", 0, -14 - bt * 14);
      }
      ctx.restore(); return true;
    }
    if (name === "jam_dinding" || name === "alarm_pagi") {
      ctx.translate(name === "alarm_pagi" ? Math.sin(localT * 36) * 3.5 : 0, bob * 0.4);
      ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.arc(0, 4, 52, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3.6; ctx.stroke();
      const aMin = localT * 0.7 - Math.PI / 2, aSec = localT * 6.283 - Math.PI / 2;
      ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(Math.cos(aMin) * 28, 4 + Math.sin(aMin) * 28); ctx.stroke();
      ctx.strokeStyle = "#de483e"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(Math.cos(aSec) * 38, 4 + Math.sin(aSec) * 38); ctx.stroke();
      ctx.restore(); return true;
    }
    if (name === "hp_scroll" || name === "notif_hp" || name === "kamera_hp" || name === "sinyal_hilang" || name === "wifi_putus") {
      drawWindowCard(ctx, 84, 130, "#2c3e50", 530, boil);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-34, -52, 68, 102, 8, 531, 0.5), { width: 2.4, fill: "#d6eaf8", overshoot: 1 });
      const scr = (localT * 26) % 24;
      for (let r = 0; r < 3; r++) MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-26, -38 + r * 28 + scr * 0.4, 52, 18, 5, 533 + r, 0.5), { width: 2.0, fill: "#fffdf6", overshoot: 1 });
      ctx.restore(); return true;
    }
    if (name === "kopi_panas" || name === "gelas_es_teh" || name === "gelas_kosong" || name === "botol_minum" || name === "mie_instan") {
      if (name === "mie_instan") MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(-52, -4, 104, 54, 22, 540, 0.8), { width: 3.4, fill: "#fdebd0", overshoot: 2 });
      else drawWindowCard(ctx, 76, 102, name === "kopi_panas" ? "#fffdf6" : "#d6eaf8", 542, boil);
      for (let s = 0; s < 3; s++) { const sp = (localT * 1.3 + s * 0.33) % 1, sx = -18 + s * 18 + Math.sin(ph * 2 + s) * 5, sy = -22 - sp * 36; ctx.strokeStyle = `rgba(29,27,25,${0.55 * (1 - sp)})`; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 6, sy - 8, sx, sy - 16); ctx.stroke(); }
      ctx.restore(); return true;
    }
    if (name === "komen_melayang" || name === "parkiran_lambaian" || name === "parkiran_salah_alamat" || name === "parkiran_helm") {
      ctx.translate(0, bob);
      const msgs = { komen_melayang: ["eh salah orang?", "malu banget woy", "pura2 benerin helm"], parkiran_lambaian: ["~ hai! sini!", "dadah pede...", "eh lihat sini!"], parkiran_salah_alamat: ["eh salah... →", "bukan kamu!", "malu tembus atap"], parkiran_helm: ["benerin helm dulu", "klik! aman...", "gaya cool 1%"] };
      drawWindowCard(ctx, 118, 66, "rgba(255,253,246,0.94)", 550, boil);
      ctx.font = 'bold 17px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText((msgs[name] || ["hai!"])[Math.floor(localT / 1.6) % 3], 0, 0);
      ctx.restore(); return true;
    }
    const idx = Math.max(0, ALL_100.indexOf(name)), palettes = ["#fffdf6", "#d6eaf8", "#fdebd0", "#e8daef", "#d5f5e3"];
    ctx.translate(0, bob);
    drawWindowCard(ctx, 110, 128, palettes[idx % palettes.length], 600 + (idx % 30), boil);
    ctx.save(); ctx.translate(0, -16); ctx.rotate(Math.sin(ph * 1.6 + idx) * 0.14);
    ctx.fillStyle = "#f7dc6f"; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 3.0; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    ctx.restore();
    const parts = name.replace(/_/g, " ").split(" ");
    ctx.font = 'bold 16px "Patrick Hand",cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (parts.length > 1) { ctx.fillText(parts[0], 0, 26); ctx.fillText(parts.slice(1).join(" "), 0, 44); } else ctx.fillText(parts[0], 0, 34);
    ctx.restore(); return true;
  }
  MB.renderPropStage = (ctx, registry, propSpec, anchors = {}) => {
    const items = MB.parsePropSpec(propSpec);
    if (!items.length) return false;
    const t = Number(anchors.time || 0), localT = Math.max(0, t - Number(anchors.cueStart || 0)), MAX_LIFE = 5.0;
    if (localT > MAX_LIFE) return true;
    const alpha = Math.min(1, localT / 0.25) * (localT > (MAX_LIFE - 0.35) ? Math.max(0, (MAX_LIFE - localT) / 0.35) : 1);
    const count = items.length, scale = count === 1 ? 1.0 : (count === 2 ? 0.90 : 0.86);
    items.forEach((item, idx) => {
      let pos = count === 2 && !item.explicitSlot ? { ...PAIR_SLOTS[idx] } : { ...SLOTS[item.slot] };
      if (count === 1 && !item.explicitSlot) pos = TRAVERSE_SET.has(item.name) ? { x: 92 + Math.min(1, localT / MAX_LIFE) * 296, y: 336 + Math.sin(Math.min(1, localT / MAX_LIFE) * Math.PI * 2) * 14 } : { ...SLOTS.kiri };
      ctx.save(); ctx.globalAlpha = alpha;
      drawSinglePropArt(ctx, item.name, Math.max(66, Math.min(392, pos.x)), Math.max(304, Math.min(436, pos.y)), localT, t * 2.05, Math.floor(t * 8) % 3, scale);
      ctx.restore();
    });
    return true;
  };
})();

```

## master-base/js/stage.js

```
window.MB = window.MB || {};

MB.computeMicroSleepNod = (tAudio, nodAmp = 1.0, isSpeaking = false) => {
  const period = 5.2, local = tAudio % period, scale = (isSpeaking ? 0.35 : 1.0) * nodAmp;
  if (local < 3.6) return { droop: 0, snap: 0 };
  if (local < 4.25) { const u = (local - 3.6) / 0.65; return { droop: u * u * (3 - 2 * u) * scale, snap: 0 }; }
  if (local < 4.48) { const u = (local - 4.25) / 0.23; return { droop: (1 - u) * scale, snap: Math.sin(u * Math.PI) * 0.35 * scale }; }
  return { droop: 0, snap: 0 };
};

MB.drawProps = (ctx, registry, propKey, anchors) => {
  const items = registry.props[propKey];
  if (!Array.isArray(items)) return;
  ctx.save(); ctx.strokeStyle = "#1d1b19"; ctx.lineCap = "round"; ctx.lineJoin = "round";
  items.forEach((it, idx) => {
    const o = anchors[it.anchor || "stage"] || { x: 0, y: 0 }, w = it.width || 2.8;
    if (it.type === "rect") {
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(o.x + (it.x || 0), o.y + (it.y || 0), it.w || 20, it.h || 20, it.r || 4, 300 + idx, 0.9), { width: w, fill: it.fill || null, overshoot: 2.8 });
    } else if (it.type === "circle") {
      ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x + (it.x || 0), o.y + (it.y || 0), it.r || 12, 0, Math.PI * 2);
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(); } ctx.stroke();
    } else if (it.type === "arc") {
      ctx.lineWidth = w; ctx.beginPath(); ctx.arc(o.x + (it.x || 0), o.y + (it.y || 0), it.r || 30, it.a0 ?? Math.PI, it.a1 ?? 0);
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(); } ctx.stroke();
    } else if (it.type === "line") {
      MB.drawCleanInkLine(ctx, o.x + (it.x1 || 0), o.y + (it.y1 || 0), o.x + (it.x2 || 0), o.y + (it.y2 || 0), { width: w, amp: 0.9, overshoot: 3.0, seed: 340 + idx });
    }
  });
  ctx.restore();
};

MB.drawSubtitle = (ctx, activeCue, words, tAudio, subtitleMode) => {
  if (!activeCue?.text) return;
  ctx.save();
  ctx.font = 'bold 38px "Patrick Hand", cursive';
  ctx.textBaseline = "middle";
  const tokens = activeCue.text.split(" ");
  const lines = [];
  let cur = [];
  for (const tok of tokens) {
    const cand = [...cur, tok].join(" ");
    if (ctx.measureText(cand).width > 400 && cur.length) { lines.push(cur); cur = [tok]; }
    else cur.push(tok);
  }
  if (cur.length) lines.push(cur);

  const activeWord = subtitleMode === "word_pill"
    ? words.find(w => tAudio >= w.start - 0.01 && tAudio <= w.end + 0.02)?.word
    : null;

  const startY = 188 - ((lines.length - 1) * 44) / 2;
  lines.forEach((lineTokens, row) => {
    const lineStr = lineTokens.join(" ");
    let cursorX = 250 - ctx.measureText(lineStr).width / 2;
    const y = startY + row * 44;
    lineTokens.forEach((tok, i) => {
      const wWidth = ctx.measureText(tok).width;
      if (activeWord && tok === activeWord) {
        ctx.fillStyle = "#ffe600";
        ctx.beginPath();
        ctx.roundRect(cursorX - 6, y - 20, wWidth + 12, 38, 9);
        ctx.fill();
      }
      ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "left";
      ctx.fillText(tok, cursorX, y);
      cursorX += wWidth + (i < lineTokens.length - 1 ? ctx.measureText(" ").width : 0);
    });
  });
  ctx.restore();
};

(() => {
  const origDrawProps = MB.drawProps;
  MB.drawProps = (ctx, registry, propName, anchors = {}) => {
    if (typeof MB.renderPropStage === "function" && MB.renderPropStage(ctx, registry, propName, anchors)) return;
    const t = Number(anchors.time || 0), ph = t * 2.05, boil = Math.floor(t * 8) % 3;
    const clampBox = (x, y, w, h) => {
      const cw = Math.min(w, 420), ch = Math.min(h, 456);
      return { x: Math.max(24, Math.min(446 - cw, x)), y: Math.max(282, Math.min(740 - ch, y)), w: cw, h: ch };
    };
    const bubble = (bx, by, bw, bh, txt, alpha = 0.90) => {
      const b = clampBox(bx, by, bw, bh);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, 11, 420 + boil, 0.8), { width: 2.8, fill: `rgba(255,253,246,${alpha})`, overshoot: 2 });
      ctx.save(); ctx.font = 'bold 16px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, b.x + b.w / 2, b.y + b.h / 2 + 1); ctx.restore();
    };
    const body = anchors.body || { x: 254, y: 542 }, head = anchors.head || { x: 254, y: 506 }, gY = (anchors.ground && anchors.ground.y) || 708;
    if (propName === "hujan_jendela") {
      const w = clampBox(body.x - 210, body.y - 180, 110, 142);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(w.x, w.y, w.w, w.h, 10, 401, 0.8), { width: 3.2, color: "rgba(29,27,25,0.68)", fill: "rgba(255,253,246,0.45)", overshoot: 2.2 });
      MB.drawCleanInkLine(ctx, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, w.x, w.y + w.h * 0.55, w.x + w.w, w.y + w.h * 0.55, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 403 });
      ctx.save(); ctx.strokeStyle = "rgba(29,27,25,0.45)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) { const dp = (ph * 0.95 + i * 0.19) % 1, dx = w.x + w.w * (0.18 + (i % 3) * 0.3) - dp * 8, dy = w.y + 12 + dp * (w.h - 26); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 5, dy + 12); ctx.stroke(); }
      ctx.restore(); return;
    }
    if (propName === "komen_melayang") {
      [["eh salah orang ya?", -196, -182, 138], ["malunya tembus atap", 86, -138, 142], ["pura2 benerin helm", -192, -46, 138]].forEach(([txt, dx, dy, bw], i) => {
        bubble(body.x + dx + Math.cos(ph * 0.8 + i) * 3, body.y + dy + Math.sin(ph * 1.1 + i * 1.7) * 5, bw, 36, txt);
      }); return;
    }
    if (propName === "parkiran_lambaian" || propName === "parkiran_salah_alamat" || propName === "parkiran_helm") {
      MB.drawCleanInkLine(ctx, 42, gY + 3, 434, gY + 3, { width: 3.0, color: "rgba(255,253,246,0.75)", amp: 0.8, overshoot: 2, seed: 430 });
      const sign = clampBox(46, 392, 44, 44);
      MB.drawCleanInkLine(ctx, sign.x + 22, sign.y + 44, sign.x + 22, gY, { width: 3.2, color: "rgba(29,27,25,0.65)", amp: 0.7, overshoot: 1, seed: 431 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(sign.x, sign.y, 44, 44, 9, 432, 0.8), { width: 3.2, fill: "#d6eaf8", overshoot: 2 });
      ctx.save(); ctx.font = 'bold 22px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("P", sign.x + 22, sign.y + 23); ctx.restore();
      if (propName === "parkiran_lambaian") bubble(324, 352 + Math.sin(ph * 1.3) * 5, 98, 36, "~ hai!");
      if (propName === "parkiran_salah_alamat") bubble(316, 352 + Math.sin(ph * 1.3) * 5, 118, 36, "eh salah... →");
      if (propName === "parkiran_helm") {
        const hm = clampBox(head.x - 62, head.y - 86, 124, 58);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x, hm.y, hm.w, hm.h, 26, 440 + boil, 0.85), { width: 4.0, fill: "#fffdf6", overshoot: 2.2 });
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x + 14, hm.y + 26, hm.w - 28, 20, 8, 442, 0.65), { width: 2.6, fill: "rgba(214,234,248,0.82)", overshoot: 1.6 });
        MB.drawCleanInkLine(ctx, hm.x + 24, hm.y + 32, hm.x + 42, hm.y + 40, { width: 2.0, color: "rgba(255,255,255,0.85)", amp: 0.4, overshoot: 1.0, seed: 445 });
      }
      return;
    }
    const customShapes = registry?.props?.[propName];
    if (Array.isArray(customShapes) && customShapes.length > 0) {
      ctx.save();
      customShapes.forEach((sh, idx) => {
        const ref = anchors?.[sh.anchor || "body"] || body;
        const bobY = sh.floatAmp ? Math.sin(t * (sh.floatFreq || 2.2) + idx) * sh.floatAmp : 0;
        const offX = Number(sh.x ?? sh.dx ?? 0);
        const offY = Number(sh.y ?? sh.dy ?? 0);
        const rawX = ref.x + offX;
        const rawY = ref.y + offY + bobY;
        const kind = sh.type || "rect";
        ctx.save();
        if (kind === "rect") {
          const b = clampBox(rawX, rawY, Number(sh.w || 40), Number(sh.h || 30));
          MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, Number(sh.r || 8), 210 + idx + boil, 0.85), {
            width: Number(sh.width || sh.lineWidth || 2.8),
            color: sh.stroke || "#1d1b19",
            fill: sh.fill || null,
            overshoot: 2.2
          });
        } else if (kind === "circle") {
          const r = Number(sh.r || 14);
          const cx0 = Math.max(24 + r, Math.min(446 - r, rawX));
          const cy0 = Math.max(282 + r, Math.min(740 - r, rawY));
          ctx.beginPath();
          ctx.arc(cx0, cy0, r, 0, Math.PI * 2);
          if (sh.fill) { ctx.fillStyle = sh.fill; ctx.fill(); }
          ctx.strokeStyle = sh.stroke || "#1d1b19";
          ctx.lineWidth = Number(sh.width || sh.lineWidth || 2.6);
          ctx.stroke();
        } else if (kind === "line") {
          const clampX = v => Math.max(24, Math.min(446, v));
          const clampY = v => Math.max(282, Math.min(740, v));
          const x1 = clampX(ref.x + Number(sh.x1 ?? offX));
          const y1 = clampY(ref.y + Number(sh.y1 ?? offY) + bobY);
          const x2 = clampX(ref.x + Number(sh.x2 ?? sh.dx2 ?? (offX + 30)));
          const y2 = clampY(ref.y + Number(sh.y2 ?? sh.dy2 ?? offY) + bobY);
          MB.drawCleanInkLine(ctx, x1, y1, x2, y2, {
            width: Number(sh.width || sh.lineWidth || 3.0),
            color: sh.stroke || "#1d1b19",
            amp: 0.75,
            overshoot: 2.0,
            seed: 200 + idx
          });
        } else if (kind === "text" && sh.text) {
          const tx = Math.max(48, Math.min(422, rawX));
          const ty = Math.max(296, Math.min(726, rawY));
          ctx.font = sh.font || 'bold 16px "Patrick Hand", cursive';
          ctx.fillStyle = sh.fill || "#1d1b19";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(sh.text), tx, ty);
        }
        ctx.restore();
      });
      ctx.restore();
      return;
    }
    return origDrawProps(ctx, registry, propName, anchors);
  };
})();

```

## master-base/prototype.html

```
<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>battery1persen Studio — Prototype</title>
<style>
@font-face{font-family:"Patrick Hand";src:url("./fonts/PatrickHand-Regular.ttf") format("truetype");font-display:swap}
*{box-sizing:border-box}body{margin:0;background:#141312;color:#f5f0e6;font:13px/1.4 system-ui,sans-serif}
header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;background:#1f1d1b;border-bottom:1px solid #3a3530}
.brand{font-weight:700;color:#f7dc6f;font-size:15px}.badge{font-size:11px;padding:3px 8px;border-radius:999px;background:#292623;border:1px solid #3a3530;color:#a89f91}
.badge.ok{color:#b9f5c8;border-color:#2f6b3e;background:#193320}.badge.err{color:#ffc2bc;border-color:#7d3029;background:#3b1916}
.wrap{display:grid;grid-template-columns:minmax(280px,370px) 1fr;gap:12px;padding:12px;max-width:1260px;margin:0 auto}
@media(max-width:840px){.wrap{grid-template-columns:1fr}}
.card{background:#1f1d1b;border:1px solid #3a3530;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}
h2{margin:0;font-size:13px;color:#f7dc6f;display:flex;justify-content:space-between;align-items:center;gap:6px}
.stage-box{position:relative;width:100%;max-width:310px;aspect-ratio:9/16;margin:0 auto;border-radius:10px;overflow:hidden;border:2px solid #3a3530;background:#f5e098}
canvas{width:100%;height:100%;display:block}.safe{position:absolute;inset:0;pointer-events:none;display:none}.safe.on{display:block}
.safe-t{position:absolute;top:0;left:0;right:0;height:11%;background:rgba(224,90,79,.24);border-bottom:1px dashed #fff;font-size:10px;padding:3px 6px}
.safe-r{position:absolute;top:42%;right:0;width:17%;height:38%;background:rgba(224,90,79,.24);border-left:1px dashed #fff;writing-mode:vertical-rl;font-size:10px;text-align:center}
.safe-b{position:absolute;bottom:0;left:0;right:0;height:19%;background:rgba(224,90,79,.24);border-top:1px dashed #fff;font-size:10px;padding:3px 6px}
.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}
button,select{background:#292623;color:#f5f0e6;border:1px solid #3a3530;border-radius:8px;padding:6px 9px;font-size:12px;cursor:pointer}
button:hover{border-color:#f7dc6f}button.pri{background:#f7dc6f;color:#1a1815;font-weight:700;border-color:#f7dc6f}
input[type=range]{width:100%;accent-color:#f7dc6f}label.f{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#a89f91}
textarea{width:100%;min-height:92px;background:#121110;color:#f5f0e6;border:1px solid #3a3530;border-radius:8px;padding:8px;font:12px/1.35 ui-monospace,monospace;resize:vertical}
.mono{display:flex;justify-content:space-between;font:11px ui-monospace,monospace;color:#a89f91}

button,select{min-height:38px}input[type=checkbox]{width:20px;height:20px;vertical-align:middle}
input[type=search]{background:#121110;color:#f5f0e6;border:1px solid #3a3530;border-radius:8px;padding:8px 10px;font-size:14px;min-height:38px}
.left{display:flex;flex-direction:column;gap:12px}.pv{position:sticky;top:12px;z-index:20}.ctl{display:flex;flex-direction:column;gap:8px}
.chips{display:flex;flex-wrap:wrap;gap:6px;max-height:172px;overflow:auto;position:relative;padding:2px}
.chip{border-radius:999px;font-size:12px;padding:6px 11px;min-height:34px}.chip.on{background:#f7dc6f;color:#1a1815;font-weight:700;border-color:#f7dc6f}
.sum{cursor:pointer;color:#f7dc6f;font-weight:700;padding:6px 0}
#toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#f7dc6f;color:#1a1815;padding:9px 16px;border-radius:999px;font-weight:700;opacity:0;pointer-events:none;transition:opacity .2s;z-index:50}#toast.on{opacity:1}
@media(max-width:840px){.wrap{display:flex;flex-direction:column}.left{display:contents}.pv{position:sticky;top:0;display:grid;grid-template-columns:132px 1fr;gap:10px;align-items:start;border-radius:0 0 12px 12px;padding:8px}
.pv .stage-box{max-width:132px;margin:0}.pv.big{grid-template-columns:1fr}.pv.big .stage-box{max-width:250px;margin:0 auto}}

body{font-size:14px;line-height:1.45}input[type=range]{height:30px}.dirty{box-shadow:0 0 0 3px #e05a4f}
textarea#txtScript{min-height:150px;font-size:13px}details.f>summary{margin-bottom:6px}
</style></head>
<body>
<header><div class="brand" id="headerTitle">battery1persen Studio · Prototype</div><div class="row"><span class="badge" id="bReg">Memuat...</span><span class="badge" id="bSync">Sync: -</span></div></header>
<div id="previewControls" style="display:none"><button id="btnSim"></button><button id="btnReset"></button></div>
<div class="wrap">
  <div class="left"><div class="pv card">
    <div class="stage-box" id="stageBox" title="Ketuk untuk perbesar/kecilkan"><canvas id="stage" width="540" height="960"></canvas><div class="safe" id="safeZone"><div class="safe-t">UI Atas TikTok</div><div class="safe-r">Like/Komen</div><div class="safe-b">Caption TikTok</div></div></div>
    <div class="ctl"><input type="range" id="scrub" min="0" max="180" value="0">
    <div class="mono"><span id="lblF">Frame 0 / 180</span><span id="lblT">0.00s / 6.00s</span></div>
    <div class="row"><button class="pri" id="btnPlay">▶ Putar</button><button id="btnPrev">⏮ -1f</button><button id="btnNext">⏭ +1f</button><button id="btnPrevCue">⏮ Adegan</button><button id="btnNextCue">Adegan ⏭</button><button id="btnZero">↺ Awal</button><button id="btnPng">📸 PNG</button></div></div></div>
    <div class="card"><div class="grid"><label class="f">FPS<select id="selFps"><option value="30" selected>30 fps</option><option value="15">15 fps</option></select></label><label class="f">Subtitle<select id="selSub"><option value="word_pill" selected>word_pill</option><option value="clean_srt">clean_srt</option></select></label></div>
    <div class="row"><label><input type="checkbox" id="chkLip" checked> Lip-Sync VO</label><label><input type="checkbox" id="chkSafe"> Safe-Zone TikTok</label><label style="background:#292623;border:1px solid #3a3530;padding:4px 8px;border-radius:8px;cursor:pointer">🎙️ VO Audio<input type="file" id="inpAudio" accept="audio/*" style="display:none"></label></div>
  </div></div>
  <div class="right" style="display:flex;flex-direction:column;gap:12px">
    <div class="card"><h2><span>1. Uji Prop</span><span class="badge" id="bMode">Mode: naskah</span></h2>
      <div class="row"><input type="search" id="qProp" placeholder="cari prop… (mis. kopi)" style="flex:1;min-width:120px"><button id="btnClrProp">Kosongkan</button></div>
      <div class="chips" id="chips"></div>
      <div class="mono"><span id="cntProp">-</span><span>ketuk untuk pilih, maks 3</span></div>
      <div class="row"><button id="btnPrevProp">◀ Prop</button><button id="btnNextProp">Prop ▶</button><button class="pri" id="btnReplay">↻ Ulang</button><button id="btnBackScript" style="display:none">Kembali ke naskah</button></div>
      <details><summary class="sum">Pose · ekspresi · shot · latar</summary><div class="grid"><label class="f">POSE<select id="selPose"></select></label><label class="f">EXPR<select id="selExpr"></select></label><label class="f">SHOT<select id="selShot"></select></label><label class="f">BG<select id="selBg"></select></label></div></details>
      <div class="row"><button id="btnAddTag">+ Masukkan ke naskah</button><button id="btnCopyTag">Salin tag</button></div>
      <select id="selProp" hidden></select><button id="btnTestAsset" hidden></button>
    </div>
    <div class="card"><h2><span>2. Editor Naskah & SRT</span></h2><div class="row"><button class="pri" id="btnRender">▶ Render naskah</button><button id="btnAutoSrt">Auto-SRT</button><button id="btnMulti">Contoh 3 Slot</button><button id="btnRandEp">🎲 Acak 3 adegan</button><button id="btnUndo" disabled>↩ Urungkan</button></div>
      <div class="grid" style="grid-template-columns:1fr">
        <label class="f">script.md<textarea id="txtScript">[POSE: melambai_pede] [EXPR: confident] [SHOT: medium] [PROP: parkiran_lambaian] [BG: parkiran_sore]
"lihat orang melambai di parkiran"

[POSE: bungkuk_lelah] [EXPR: embarrassed] [SHOT: closeup_face] [PROP: none] [BG: lavender_night]
"ternyata dia dadah ke belakangku"</textarea></label>
        <details class="f"><summary class="sum">subtitles.srt (lanjutan, otomatis dari Auto-SRT)</summary><textarea id="txtSrt">1
00:00:00,200 --> 00:00:02,600
lihat orang melambai di parkiran

2
00:00:02,800 --> 00:00:05,400
ternyata dia dadah ke belakangku</textarea></details>
      </div>
      <div class="row"><button id="btnCopySc">Salin Script</button><button id="btnCopySr">Salin SRT</button></div>
    </div>
    <details class="card"><summary class="sum">3. Tweaker Parameter JSON · lanjutan</summary><h2><span></span><span class="row"><select id="selJTarget"><option value="poses">Pose</option><option value="exprs">Expr</option><option value="shots">Shot</option><option value="bgPalettes">BG</option></select><button class="pri" id="btnApplyJ">Terapkan JSON</button></span></h2>
      <textarea id="txtJson" style="min-height:75px">{}</textarea>
      <div class="row"><button id="btnCopyJ">Salin JSON</button><button id="btnResetJ">Reset semua override</button><span id="jStat" style="font-size:11px;color:#a89f91">Edit angka lalu klik Terapkan JSON.</span></div>
    </details>
  </div>
</div>
<script src="./js/parser.js"></script><script src="./js/character.js"></script><script src="./js/props.js"></script><script src="./js/stage.js"></script><script src="./js/core.js"></script>
<script>
(() => {
  const $ = id => document.getElementById(id);
  let cat = JSON.parse(JSON.stringify(window.MB.DEFAULT_REGISTRY));
  const ov = { poses: {}, exprs: {}, shots: {}, props: {}, bgPalettes: {} };
  let play = false, curF = 0, raf = null, tPrev = 0, sel = [], tm = null, snapS = "", snapR = "";
  const reg = () => ({ poses: { ...(cat.poses || {}), ...ov.poses }, exprs: { ...(cat.exprs || {}), ...ov.exprs }, shots: { ...(cat.shots || {}), ...ov.shots }, props: { ...(cat.props || {}), ...ov.props }, bgPalettes: { ...(window.MB.BG_PALETTES || {}), ...(cat.bgPalettes || {}), ...ov.bgPalettes } });
  const loadJ = () => { const r = reg(), b = $("selJTarget").value, k = { poses: $("selPose").value, exprs: $("selExpr").value, shots: $("selShot").value, bgPalettes: $("selBg").value }[b]; $("txtJson").value = JSON.stringify((r[b] && k && r[b][k]) || {}, null, 2); };
  function fillSel() {
    const r = reg(), put = (el, ks, emp) => { const old = el.value; el.innerHTML = emp ? '<option value="">(default)</option>' : ""; ks.forEach(k => { const o = document.createElement("option"); o.value = o.textContent = k; el.appendChild(o); }); if (old && [...el.options].some(o => o.value === old)) el.value = old; };
    put($("selPose"), Object.keys(r.poses)); put($("selExpr"), Object.keys(r.exprs), true); put($("selShot"), Object.keys(r.shots)); put($("selProp"), Object.keys(r.props)); put($("selBg"), Object.keys(r.bgPalettes)); loadJ(); buildChips();
  }
  function drawF() { const fps = +$("selFps").value || 30, n = Math.max(1, window.getTotalFrames(fps)); curF = Math.max(0, Math.min(n - 1, curF)); window.renderFrameAt(curF, fps); $("scrub").value = curF; $("lblF").textContent = `Frame ${curF} / ${n}`; $("lblT").textContent = `${(curF / fps).toFixed(2)}s / ${(n / fps).toFixed(2)}s`; }
  function applyStage(keep = false) {
    if (!tm) $("btnRender").classList.remove("dirty");
    try { localStorage.setItem("b1p_sc", $("txtScript").value); localStorage.setItem("b1p_sr", $("txtSrt").value); } catch (_) {}
    const fps = +$("selFps").value || 30, srt = tm ? tm.srt : $("txtSrt").value, cues = window.MB.parseSrt(srt), dur = cues.length ? Math.max(3, +(cues[cues.length - 1].end + 0.6).toFixed(2)) : 6, words = [];
    cues.forEach(c => { const ts = c.text.split(/\s+/).filter(Boolean); if (!ts.length) return; const dt = (c.end - c.start) / ts.length; ts.forEach((w, i) => words.push({ word: w, start: +(c.start + i * dt).toFixed(3), end: +(c.start + (i + 1) * dt).toFixed(3) })); });
    const tot = Math.max(1, Math.round(dur * fps)), shapes = ["openA", "openE", "openO", "openA"];
    const env = Array.from({ length: tot }, (_, f) => { const t = f / fps, w = $("chkLip").checked ? words.find(x => t >= x.start && t <= x.end) : null; if (!w) return { energy: 0, highRatio: 0, open: 0, shape: "closed" }; const p = Math.abs(Math.sin(((t - w.start) / Math.max(0.05, w.end - w.start)) * Math.PI * 2)); return { energy: +(0.35 + 0.55 * p).toFixed(3), highRatio: +(0.2 + 0.4 * p).toFixed(3), open: +(0.22 + 0.45 * p).toFixed(2), shape: shapes[f % 4] }; });
    const res = window.initEpisode({ episodeNum: "PROTO", episodeTitle: "Pages", voDurationSec: dur, script: tm ? tm.script : $("txtScript").value, srt, words, audioEnvelope: env, subtitleMode: $("selSub").value, assetsRegistry: reg() });
    $("bSync").textContent = res.ok ? `Sync OK (${dur}s)` : `Err: ${res.errors[0]}`; $("bSync").className = "badge " + (res.ok ? "ok" : "err");
    const n = window.getTotalFrames(fps); $("scrub").max = Math.max(1, n - 1); if (!keep || curF >= n) curF = 0; drawF();
  }
  function setPlay(v) { play = v; $("btnPlay").textContent = play ? "⏸ Jeda" : "▶ Putar"; if (!play) { if (raf) cancelAnimationFrame(raf); return; } tPrev = performance.now(); const tick = now => { if (!play) return; const fps = +$("selFps").value || 30, iv = 1000 / fps; if (now - tPrev >= iv) { tPrev = now - ((now - tPrev) % iv); curF = (curF + 1) % Math.max(1, window.getTotalFrames(fps)); drawF(); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }
  const tagStr = () => `[POSE: ${$("selPose").value}]${$("selExpr").value ? ` [EXPR: ${$("selExpr").value}]` : ""} [SHOT: ${$("selShot").value}] [PROP: ${(sel.length ? sel : ["none"]).join(" + ")}] [BG: ${$("selBg").value}]`;
  function genSrt() { const dirs = window.MB.parseDirs($("txtScript").value, reg().bgPalettes), fmt = s => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")},${String(Math.round((s % 1) * 1000)).padStart(3, "0")}`; let t = 0.2; $("txtSrt").value = dirs.map((d, i) => { const tx = d.text || `baris ${i + 1}`, dur = Math.max(1.6, +(tx.split(/\s+/).length * 0.42).toFixed(2)), out = `${i + 1}\n${fmt(t)} --> ${fmt(t + dur)}\n${tx}`; t = +(t + dur + 0.2).toFixed(3); return out; }).join("\n\n"); }
  $("btnPlay").onclick = () => setPlay(!play); $("btnZero").onclick = () => { setPlay(false); curF = 0; drawF(); }; $("btnPrev").onclick = () => { setPlay(false); curF--; drawF(); }; $("btnNext").onclick = () => { setPlay(false); curF++; drawF(); }; $("scrub").oninput = e => { setPlay(false); curF = +e.target.value || 0; drawF(); };
  ["selFps", "selSub", "chkLip"].forEach(id => $(id).onchange = () => applyStage(true)); $("chkSafe").onchange = e => $("safeZone").classList.toggle("on", e.target.checked);
  $("btnPng").onclick = () => { const a = document.createElement("a"); a.download = `b1p_frame_${curF}.png`; a.href = $("stage").toDataURL(); a.click(); };
  $("btnTestAsset").onclick = () => { $("txtScript").value = `${tagStr()}\n"uji kombinasi pose ekspresi dan properti"`; genSrt(); applyStage(false); };
  $("btnAddTag").onclick = () => { $("txtScript").value = `${$("txtScript").value.trim()}\n\n${tagStr()}\n"dialog baru"`; };
  $("btnCopyTag").onclick = () => cp(tagStr()); $("btnCopySc").onclick = () => cp($("txtScript").value); $("btnCopySr").onclick = () => cp($("txtSrt").value); $("btnCopyJ").onclick = () => cp($("txtJson").value);
  $("btnAutoSrt").onclick = () => { genSrt(); applyStage(false); }; $("btnRender").onclick = () => applyStage(true);
  $("btnMulti").onclick = () => { const r = reg(), p = Object.keys(r.poses), e = Object.keys(r.exprs), s = Object.keys(r.shots), pr = Object.keys(r.props), b = Object.keys(r.bgPalettes), pk = (a, i, d) => a.length ? a[i % a.length] : d; $("txtScript").value = [0, 1, 2].map(i => `[POSE: ${pk(p, i, "bungkuk_lelah")}] [EXPR: ${pk(e, i + 1, "neutral")}] [SHOT: ${pk(s, i, "medium")}] [PROP: ${pk(pr, i + 1, "none")}] [BG: ${pk(b, i, "warm_cream")}]\n"uji adegan ${i + 1}"`).join("\n\n"); genSrt(); applyStage(false); };
  $("btnRandEp").onclick = () => { const r = reg(), p = Object.keys(r.poses), b = Object.keys(r.bgPalettes), allProps = Object.keys(r.props || {}).filter(x => x && x !== "none"), hist = JSON.parse(localStorage.getItem("b1p_used_props") || "[]"), usedAll = []; const scenes = [0, 1, 2].map(i => { const simCount = [1, 2, 3][Math.floor(Math.random() * 3)]; const picked = typeof window.MB.pickEpisodeProps === "function" ? window.MB.pickEpisodeProps(simCount, [...hist, ...usedAll], allProps) : [...allProps].sort(() => Math.random() - 0.5).slice(0, simCount); usedAll.push(...picked); return `[POSE: ${p[(i * 3 + Math.floor(Math.random() * p.length)) % p.length]}] [SHOT: medium] [PROP: ${picked.join(" + ")}] [BG: ${b[(i + Math.floor(Math.random() * b.length)) % b.length]}]\n"adegan ${i + 1} (${simCount} prop): ${picked.map(x => x.replace(/_/g, " ")).join(", ")}"`; }); localStorage.setItem("b1p_used_props", JSON.stringify([...hist, ...usedAll].slice(-45))); if (usedAll[0] && [...$("selProp").options].some(o => o.value === usedAll[0])) $("selProp").value = usedAll[0]; $("txtScript").value = scenes.join("\n\n"); genSrt(); applyStage(false); };
  ["selPose", "selExpr", "selShot", "selBg", "selJTarget"].forEach(id => $(id).onchange = loadJ);
  $("btnApplyJ").onclick = () => { try { const b = $("selJTarget").value, k = { poses: $("selPose").value, exprs: $("selExpr").value, shots: $("selShot").value, bgPalettes: $("selBg").value }[b]; if (!k) throw new Error("Pilih item dulu"); ov[b][k] = JSON.parse($("txtJson").value); $("jStat").textContent = `Aktif: ${b}.${k}`; applyStage(true); } catch (err) { $("jStat").textContent = "Error: " + err.message; } };

  const toast = m => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 1600); };
  const cp = t => navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast("Tersalin ✓"), () => toast("Gagal menyalin")) : toast("Clipboard tidak tersedia");
  const updMode = () => { $("bMode").textContent = tm ? "Mode: uji prop" : "Mode: naskah"; $("bMode").className = "badge" + (tm ? " ok" : ""); $("btnBackScript").style.display = tm ? "" : "none"; };
  const exitTest = () => { tm = null; updMode(); };
  function runTest() { tm = { script: tagStr() + '\n"uji prop"', srt: "1\n00:00:00,200 --> 00:00:05,200\nuji prop" }; applyStage(false); if (!play) setPlay(true); updMode(); }
  const propKeys = () => { const q = $("qProp").value.trim().toLowerCase().replace(/\s+/g, "_"); return Object.keys(reg().props || {}).filter(k => k !== "none" && k.includes(q)); };
  function buildChips() {
    const keys = propKeys(), box = $("chips"); box.innerHTML = "";
    if (!keys.length) box.textContent = "Tidak ada prop yang cocok"; keys.forEach(k => { const b = document.createElement("button"); b.className = "chip" + (sel.includes(k) ? " on" : ""); b.textContent = k.replace(/_/g, " "); b.onclick = () => { if (sel.includes(k)) sel = sel.filter(x => x !== k); else { sel.push(k); if (sel.length > 3) sel.shift(); } buildChips(); runTest(); }; box.appendChild(b); });
    $("cntProp").textContent = `${sel.length ? sel.map(x => x.replace(/_/g, " ")).join(" + ") : "belum ada prop"} · ${keys.length} prop`;
    const on = box.querySelector(".on"); if (on) box.scrollTop = Math.max(0, on.offsetTop - box.offsetTop - 40);
  }
  const stepProp = d => { const keys = propKeys(); if (!keys.length) return; const i = keys.indexOf(sel[0]); sel = [keys[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + keys.length) % keys.length]]; buildChips(); runTest(); };
  $("qProp").oninput = buildChips; $("btnClrProp").onclick = () => { sel = []; $("qProp").value = ""; buildChips(); runTest(); };
  $("btnPrevProp").onclick = () => stepProp(-1); $("btnNextProp").onclick = () => stepProp(1); $("btnReplay").onclick = () => runTest();
  $("btnBackScript").onclick = () => { exitTest(); applyStage(false); };
  ["selPose", "selExpr", "selShot", "selBg"].forEach(id => $(id).addEventListener("change", () => runTest()));
  document.querySelector(".pv").addEventListener("click", e => { if (e.target.closest("#stageBox")) document.querySelector(".pv").classList.toggle("big"); });
  const guard = (id, snap) => { const o = $(id).onclick; $(id).onclick = e => { if (snap) { snapS = $("txtScript").value; snapR = $("txtSrt").value; $("btnUndo").disabled = false; toast("Bisa diurungkan ↩"); } exitTest(); return o(e); }; };
  ["btnAutoSrt", "btnMulti", "btnRandEp", "btnTestAsset"].forEach(id => guard(id, true)); guard("btnRender", false);
  $("btnUndo").onclick = () => { $("txtScript").value = snapS; $("txtSrt").value = snapR; $("btnUndo").disabled = true; exitTest(); applyStage(true); toast("Dikembalikan"); };
  try { const a = localStorage.getItem("b1p_sc"), b = localStorage.getItem("b1p_sr"); if (a) $("txtScript").value = a; if (b) $("txtSrt").value = b; } catch (_) {}
  ["txtScript", "txtSrt"].forEach(id => $(id).addEventListener("input", () => { try { localStorage.setItem(id === "txtScript" ? "b1p_sc" : "b1p_sr", $(id).value); } catch (_) {} }));

  const cueF = () => { const fps = +$("selFps").value || 30; return window.MB.parseSrt(tm ? tm.srt : $("txtSrt").value).map(c => Math.round(c.start * fps)); };
  $("btnPrevCue").onclick = () => { setPlay(false); const f = cueF().filter(x => x < curF - 2); curF = f.length ? f[f.length - 1] : 0; drawF(); };
  $("btnNextCue").onclick = () => { setPlay(false); const f = cueF().find(x => x > curF); if (f !== undefined) curF = f; drawF(); };
  ["txtScript", "txtSrt"].forEach(id => $(id).addEventListener("input", () => { if (!tm) $("btnRender").classList.add("dirty"); }));
  $("txtJson").addEventListener("input", () => { const j = $("jStat"); try { JSON.parse($("txtJson").value); j.style.color = "#b9f5c8"; j.textContent = "JSON valid ✓ — klik Terapkan"; } catch (err) { j.style.color = "#ffc2bc"; j.textContent = "JSON salah: " + err.message; } });
  $("btnResetJ").onclick = () => { Object.keys(ov).forEach(k => ov[k] = {}); loadJ(); applyStage(true); toast("Override direset"); };
  document.addEventListener("keydown", e => { if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return; if (e.code === "Space") { e.preventDefault(); setPlay(!play); } else if (e.key === "ArrowLeft") { setPlay(false); curF--; drawF(); } else if (e.key === "ArrowRight") { setPlay(false); curF++; drawF(); } });
  (async () => { try { const res = await fetch("./assets_library.json", { cache: "no-store" }); if (!res.ok) throw new Error(res.status); cat = await res.json(); $("bReg").textContent = `Aset: ${Object.keys(cat.poses || {}).length} pose · ${Object.keys(cat.props || {}).length} prop`; $("bReg").className = "badge ok"; } catch (_) { $("bReg").textContent = "Aset: Fallback"; $("bReg").className = "badge err"; } fillSel(); if (![...$("selPose").options].some(o => o.value === "melambai_pede")) { $("txtScript").value = `[POSE: ${$("selPose").value}] [SHOT: ${$("selShot").value}] [PROP: ${$("selProp").value}] [BG: ${$("selBg").value}]\n"uji tampilan prototipe"`; genSrt(); } applyStage(false); })();
})();
</script><div id="toast"></div></body></html>

```

## pipeline/1_generate_script_vo.py

```
import time
import argparse
import glob
import json
import math
import os
import re
import subprocess
import sys
import traceback
import wave
import numpy as np

VALID_POSES = {
    "bungkuk_lelah",
    "ngesot_malas",
    "tepar_kasur",
    "meleleh_lantai",
    "jatuh_kasur_pasrah",
    "duduk_overthink",
    "pegang_helm_malu",
    "freeze_kaget",
    "melambai_pede",
    "kluntrak_kluntruk",
    "ngambang_pasrah",
    "babu_pasrah",
    "melotot_atap",
    "mikir_keras",
    "ngakak_tertahan",
    "tatap_layar",
    "duduk_santai",
    "duduk_tenang",
    "duduk_makan",
    "duduk_warung",
    "menoleh",
    "angguk_hangat",
}

VALID_SHOTS = {
    "establishing_wide",
    "medium",
    "closeup_face",
    "punchline_snap",
    "low_floor",
    "dolly_tilt",
}

VALID_BGS = {
    "warm_cream",
    "warm_gold",
    "lavender_night",
    "soft_mint",
    "peach_afternoon",
    "parkiran_sore",
    "sage_morning",
}

import pathlib as _pathlib

def _resolve_custom_assets_path(custom_arg: str = "", outdir: str = "") -> _pathlib.Path:
    if custom_arg:
        return _pathlib.Path(custom_arg)
    if outdir:
        cand = _pathlib.Path(outdir).resolve().parents[1] / "custom_assets.json"
        if cand.parent.exists():
            return cand
    return _pathlib.Path("workspace/custom_assets.json")


def load_reusable_custom_assets(custom_arg: str = "", outdir: str = "") -> dict:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    if not cpath.is_file():
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    try:
        data = json.loads(cpath.read_text(encoding="utf-8"))
    except Exception:
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    for key, target in (("poses", "VALID_POSES"), ("exprs", "VALID_EXPRS"), ("shots", "VALID_SHOTS"), ("props", "VALID_PROPS"), ("bgPalettes", "VALID_BGS")):
        seq = globals().get(target)
        items = data.get(key) or {}
        if isinstance(items, dict) and seq is not None:
            for name in items:
                if name not in seq:
                    if isinstance(seq, set):
                        seq.add(name)
                    elif isinstance(seq, list):
                        seq.append(name)
                    elif isinstance(seq, tuple):
                        globals()[target] = seq + (name,)
                        seq = globals()[target]
    return data


def compose_smart_prop_shapes(prop_name: str) -> list[dict]:
    """Susun komposisi vektor hand-drawn 2.5D kontras tinggi & aman zoom untuk prop baru (v2)."""
    name = re.sub(r"[^a-z0-9_]", "_", str(prop_name or "").strip().lower()).strip("_")
    if not name or name == "none":
        return []

    if any(k in name for k in ("meja", "desk", "table", "bangku")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -118, "y": 48, "w": 236, "h": 18, "r": 6, "fill": "#d99b66", "width": 3.6},
            {"type": "rect", "anchor": "body", "x": -114, "y": 62, "w": 228, "h": 8, "r": 3, "fill": "#b87a46", "width": 2.2},
            {"type": "rect", "anchor": "body", "x": -98, "y": 66, "w": 12, "h": 88, "r": 4, "fill": "#a86b3c", "width": 3.0},
            {"type": "rect", "anchor": "body", "x": 86, "y": 66, "w": 12, "h": 88, "r": 4, "fill": "#a86b3c", "width": 3.0},
            {"type": "rect", "anchor": "body", "x": -64, "y": 34, "w": 54, "h": 14, "r": 4, "fill": "#fffdf6", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 12, "y1": 42, "x2": 58, "y2": 36, "stroke": "#e67e22", "width": 3.2},
        ]

    if any(k in name for k in ("papan", "board", "tulis", "whiteboard", "blackboard")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -158, "y": -146, "w": 116, "h": 96, "r": 8, "fill": "#b97a45", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": -150, "y": -138, "w": 100, "h": 80, "r": 5, "fill": "#2e5a44", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -116, "x2": -66, "y2": -116, "stroke": "#fffdf6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -98, "x2": -82, "y2": -98, "stroke": "#fffdf6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -138, "y1": -80, "x2": -74, "y2": -80, "stroke": "#fffdf6", "width": 2.4},
            {"type": "rect", "anchor": "body", "x": -124, "y": -50, "w": 48, "h": 8, "r": 3, "fill": "#fffdf6", "width": 2.2},
        ]

    if any(k in name for k in ("wastafel", "sink", "keran", "kran", "toilet", "kamar_mandi")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -146, "y": -122, "w": 68, "h": 74, "r": 10, "fill": "#d6eaf8", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": -132, "y1": -104, "x2": -108, "y2": -74, "stroke": "#ffffff", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": -112, "y1": -10, "x2": -112, "y2": -42, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": -112, "y1": -42, "x2": -94, "y2": -42, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": -94, "y1": -42, "x2": -94, "y2": -30, "width": 3.0},
            {"type": "circle", "anchor": "body", "x": -94, "y": -18, "r": 5, "fill": "#5dade2", "width": 2.2},
            {"type": "rect", "anchor": "body", "x": -154, "y": -10, "w": 84, "h": 30, "r": 10, "fill": "#fffdf6", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": -120, "y": 20, "w": 16, "h": 32, "r": 4, "fill": "#bdc3c7", "width": 2.6},
        ]

    if any(k in name for k in ("mikrofon", "mic", "panggung", "stage", "pidato")):
        return [
            {"type": "circle", "composer": "v2", "anchor": "body", "x": 74, "y": -44, "r": 17, "fill": "#aeb6bf", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 60, "y1": -44, "x2": 88, "y2": -44, "width": 2.4},
            {"type": "rect", "anchor": "body", "x": 68, "y": -28, "w": 12, "h": 34, "r": 5, "fill": "#2c3e50", "width": 2.8},
            {"type": "line", "anchor": "body", "x1": 74, "y1": 6, "x2": 74, "y2": 134, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": 48, "y1": 134, "x2": 100, "y2": 134, "width": 3.6},
            {"type": "line", "anchor": "body", "x1": 98, "y1": -54, "x2": 112, "y2": -62, "stroke": "#e67e22", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 100, "y1": -42, "x2": 116, "y2": -42, "stroke": "#e67e22", "width": 2.6},
            {"type": "line", "anchor": "body", "x1": 98, "y1": -30, "x2": 112, "y2": -22, "stroke": "#e67e22", "width": 2.6},
        ]

    if any(k in name for k in ("tas", "ransel", "bag", "koper")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 82, "y": -44, "w": 22, "h": 12, "r": 5, "fill": "#922b21", "width": 2.8},
            {"type": "rect", "anchor": "body", "x": 64, "y": -34, "w": 58, "h": 74, "r": 14, "fill": "#e74c3c", "width": 3.4},
            {"type": "rect", "anchor": "body", "x": 66, "y": -32, "w": 54, "h": 28, "r": 10, "fill": "#c0392b", "width": 2.8},
            {"type": "rect", "anchor": "body", "x": 74, "y": 6, "w": 38, "h": 24, "r": 6, "fill": "#fadbd8", "width": 2.6},
            {"type": "rect", "anchor": "body", "x": 88, "y": -8, "w": 10, "h": 14, "r": 3, "fill": "#f9e79f", "width": 2.2},
        ]

    if any(k in name for k in ("buku", "catatan", "kertas", "surat", "ujian", "rapor")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 68, "y": -32, "w": 50, "h": 64, "r": 6, "fill": "#fffdf6", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 78, "y1": -16, "x2": 108, "y2": -16, "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 78, "y1": -2, "x2": 108, "y2": -2, "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 78, "y1": 12, "x2": 100, "y2": 12, "width": 2.4},
        ]

    if any(k in name for k in ("makan", "piring", "mangkok", "mie", "nasi", "sarapan", "kopi", "gelas", "minum")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": 68, "y": 2, "w": 54, "h": 26, "r": 10, "fill": "#fffdf6", "width": 3.2},
            {"type": "line", "anchor": "body", "x1": 82, "y1": -8, "x2": 80, "y2": -24, "stroke": "#95a5a6", "width": 2.4},
            {"type": "line", "anchor": "body", "x1": 102, "y1": -8, "x2": 104, "y2": -24, "stroke": "#95a5a6", "width": 2.4},
        ]

    if any(k in name for k in ("pintu", "jendela", "lemari", "kasur", "tempat_tidur")):
        return [
            {"type": "rect", "composer": "v2", "anchor": "body", "x": -156, "y": -140, "w": 76, "h": 148, "r": 8, "fill": "#ebdef0", "width": 3.2},
            {"type": "circle", "anchor": "body", "x": -92, "y": -64, "r": 6, "fill": "#f4d03f", "width": 2.4},
        ]

    label = name.replace("_", " ")[:16]
    box_w = max(92, min(148, len(label) * 9 + 26))
    return [
        {"type": "rect", "composer": "v2", "anchor": "body", "x": 64, "y": -64, "w": box_w, "h": 38, "r": 10, "fill": "#fffdf6", "width": 3.0},
        {"type": "text", "anchor": "body", "x": 64 + box_w // 2, "y": -45, "text": label, "fill": "#1d1b19"},
    ]



def enforce_unique_permanent_props(script_text: str, outdir: str = "") -> str:
    import pathlib as _pathlib, random as _rnd
    lib_p = _pathlib.Path("master-base/assets_library.json")
    if not lib_p.is_file():
        return script_text
    reg_d = json.loads(lib_p.read_text(encoding="utf-8"))
    grp_d = reg_d.get("propGroups") or {}
    core = list(grp_d.get("core_90") or [])
    extra = list(grp_d.get("extra_10") or [])
    if not core:
        return script_text
    used_prev = set()
    for base_dir in (_pathlib.Path("episodes"), _pathlib.Path("workspace/episodes")):
        if base_dir.is_dir():
            for sc in sorted(base_dir.glob("ep*/script.md"))[-3:]:
                if outdir and _pathlib.Path(outdir).resolve() == sc.parent.resolve():
                    continue
                for m in re.findall(r"\[PROP:\s*([^\]]+)\]", sc.read_text(encoding="utf-8", errors="ignore"), flags=re.I):
                    for part in re.split(r"[,+|]", m):
                        used_prev.add(part.split("@")[0].strip().lower())
    pool_c = [x for x in core if x not in used_prev] or list(core)
    pool_e = [x for x in extra if x not in used_prev] or list(extra)
    used_ep = set()
    def _pick(_m):
        nonlocal pool_c, pool_e
        if not pool_c: pool_c = [x for x in core if x not in used_ep] or list(core)
        if not pool_e: pool_e = [x for x in extra if x not in used_ep] or list(extra)
        src = pool_c if (_rnd.random() < 0.90 and pool_c) or not pool_e else pool_e
        choice = _rnd.choice(src)
        if choice in pool_c: pool_c.remove(choice)
        if choice in pool_e: pool_e.remove(choice)
        used_ep.add(choice)
        return f"[PROP: {choice}]"
    return re.sub(r"\[PROP:\s*[^\]]+\]", _pick, script_text, flags=re.I)

def sync_extensible_tags_to_custom_assets(script_text: str, custom_arg: str = "", outdir: str = "", raw_llm_text: str = "") -> None:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    data = load_reusable_custom_assets(custom_arg, outdir)
    changed = False

    m_block = re.search(r"CUSTOM_ASSETS_JSON:\s*(\{[\s\S]+?\})\s*(?:\n\n|$)", raw_llm_text or "")
    if m_block:
        try:
            ext = json.loads(m_block.group(1))
            for sec in ("poses", "exprs", "shots", "bgPalettes", "props"):
                if isinstance(ext.get(sec), dict):
                    data.setdefault(sec, {})
                    for k, v in ext[sec].items():
                        if k not in data[sec]:
                            data[sec][k] = v
                            changed = True
        except Exception:
            pass

    base_reg = {}
    base_path = _pathlib.Path("master-base/assets_library.json")
    if base_path.is_file():
        base_reg = json.loads(base_path.read_text(encoding="utf-8"))

    tag_specs = [
        ("poses", r"\[POSE:\s*([a-z0-9_]+)\]", {"yOffset": 4, "tilt": 0.02, "slouchH": 10, "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0, "wingAngle": 0.2, "wingDroop": 0.15, "lidDrop": 0.72, "pupilR": 4.5, "eyeLookX": 0, "eyeLookY": 2.2, "earDroop": 0.25, "smile": 0.35, "browMode": "sleepy", "armPose": "droop", "legPose": "stand", "tailPose": "lazy", "nodAmp": 1.0}),
        ("exprs", r"\[(?:EXPR|EMOTION):\s*([a-z0-9_]+)\]", {"lidDrop": 0.65, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 1.8, "earDroop": 0.25, "smile": 0.30, "browMode": "sleepy"}),
        ("shots", r"\[SHOT:\s*([a-z0-9_]+)\]", {"zoom": 1.06, "anchor": "body", "panX": 0, "panY": 0, "tiltAmp": 0.006, "dolly": 0.02}),
        ("bgPalettes", r"\[BG:\s*([a-z0-9_]+)\]", [240, 224, 178]),
        ("props", r"\[PROP:\s*([a-z0-9_]+)\]", [{"type": "rect", "anchor": "body", "dx": 95, "dy": -40, "w": 46, "h": 34, "r": 8, "fill": "rgba(255,253,246,0.92)", "stroke": "#1d1b19"}]),
    ]
    for sec, pat, default_def in tag_specs:
        base_keys = set((base_reg.get(sec) or {}).keys())
        data.setdefault(sec, {})
        for found in re.findall(pat, script_text or "", flags=re.I):
            key = found.lower()
            if key not in base_keys:
                cur_val = data[sec].get(key)
                needs_upgrade = (
                    sec == "props"
                    and isinstance(cur_val, list)
                    and len(cur_val) > 0
                    and isinstance(cur_val[0], dict)
                    and cur_val[0].get("composer") != "v2"
                )
                if key not in data[sec] or needs_upgrade:
                    data[sec][key] = compose_smart_prop_shapes(key) if sec == "props" else default_def
                    changed = True

    if changed:
        cpath.parent.mkdir(parents=True, exist_ok=True)
        cpath.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"[INFO] custom_assets.json diperbarui (reusable & extensible): {cpath}")
    load_reusable_custom_assets(custom_arg, outdir)


VALID_EXPRS = {"neutral", "shocked", "deadpan", "smug", "sad", "panic", "sleepy_heavy", "confident", "embarrassed"}
VALID_PROPS = {
    "none",
    "hp_scroll", "battery_meletus", "awan_hujan", "burung_terbang", "notif_hp", "dompet_kosong", "saldo_tipis", "alarm_pagi", "kunci_motor", "helm_motor", "payung_lipat", "tas_ransel", "deadline_merah", "kalender_tanggal", "struk_belanja", "paket_cod", "sinyal_hilang", "wifi_putus", "powerbank_low", "earphone_kusut", "gelas_es_teh", "piring_kosong", "uang_receh", "kartu_atm", "motor_mogok", "lampu_merah", "macet_klakson", "kacamata_melorot", "buku_catatan", "pulpen_macet", "kursi_plastik", "lampu_bohlam", "stopkontak", "sandal_jepit", "botol_minum", "tisu_kotak", "camilan_bungkus", "tanda_tanya", "hati_retak", "api_semangat", "bintang_pusing", "papan_tulis", "meja_kelas", "wastafel_toilet", "mikrofon_panggung", "tas_sekolah", "kereta_komuter", "halte_bus", "kasir_minimarket", "antrian_panjang", "timbangan_badan", "cermin_retak", "sapu_lidi", "ember_air", "jemuran_baju", "setrika_panas", "kompor_gas", "wajan_gosong", "kulkas_kosong", "kasur_lantai", "guling_lusuh", "jendela_malam", "bulan_sabit", "matahari_terik", "petir_sambar", "daun_gugur", "kucing_tetangga", "nyamuk_nakal", "kecoa_terbang", "cicak_dinding", "piala_debu", "medali_kertas", "amplop_coklat", "surat_tagihan", "tiket_bioskop", "popcorn_tumpah", "kamera_hp", "ring_light", "mic_podcast", "gitar_tua", "bola_kempes", "raket_nyamuk", "obat_pusing", "termometer_demam", "masker_kain", "hand_sanitizer", "koper_liburan",
    "hujan_jendela",
    "kopi_panas",
    "bantal_selimut",
    "jam_dinding",
    "komen_melayang",
    "parkiran_helm",
    "parkiran_salah_alamat",
    "parkiran_lambaian",
    "charger_colokan",
    "kipas_angin",
    "galon_kosong",
    "mie_instan",
    "laptop_kerja",
}

POSE_ALIASES = {
    "berdiri": "duduk_santai",
    "berdiri_ayun": "kluntrak_kluntruk",
    "terbang": "ngambang_pasrah",
    "terbang_pelan": "ngambang_pasrah",
    "terbang_cepat": "ngambang_pasrah",
    "terbang_apung": "ngambang_pasrah",
}

SHOT_ALIASES = {
    "medium_follow": "medium",
    "closeup_deadpan": "closeup_face",
    "overthink_dutch": "dolly_tilt",
    "low_floor_melt": "low_floor",
}

GEMINI_SYSTEM_PROMPT = """Kamu adalah penulis naskah serial animasi vertikal "battery1persen".
TUGAS: Hasilkan HANYA teks naskah (script.md) sesuai kontrak ketat di bawah.
DILARANG membuat HTML, CSS, SVG, gambar, kode canvas, JSON, atau timestamp SRT.

FORMAT WAJIB:
SEGMENT N — JUDUL
[POSE: x] [SHOT: x] [BG: x] [PROP: x]
"satu kalimat dialog"
[PAUSE: Short] / [INHALE: ...] / [EXHALE: ...] / [CHUCKLE: ...] (opsional)

ENUM TERTUTUP (DILARANG menggunakan nilai di luar daftar ini):
- POSE: bungkuk_lelah, ngesot_malas, tepar_kasur, kluntrak_kluntruk, ngambang_pasrah, babu_pasrah, melotot_atap, mikir_keras, ngakak_tertahan, tatap_layar, duduk_santai, duduk_tenang, duduk_makan, duduk_warung, menoleh, angguk_hangat
- SHOT: establishing_wide, medium, closeup_face, punchline_snap, low_floor, dolly_tilt
- BG: warm_cream, warm_gold, lavender_night, soft_mint, peach_afternoon, sage_morning
- PROP: none, hp_scroll, hujan_jendela, kopi_panas, bantal_selimut, jam_dinding, komen_melayang

ATURAN GAYA & STRUKTUR:
1. Gaya narasi: deadpan, kering, bahasa Indonesia santai, satu ide per kalimat.
2. Setiap dialog WAJIB diapit tanda kutip ganda ("...") dan hanya berisi satu kalimat pendek.
3. Setiap baris dialog WAJIB didahului baris directive lengkap [POSE: ...] [SHOT: ...] [BG: ...] [PROP: ...].
4. Dalam satu SEGMENT yang sama, nilai [BG: ...] WAJIB konsisten di semua baris dialog segmen tersebut.
5. Buat 4 segmen (total 6-10 baris dialog, durasi baca sekitar 18-28 detik).
6. Keluarkan naskah mentah saja tanpa blok markdown ```."""


BG_ALIASES = {
    "cream": "warm_cream", "gold": "warm_gold", "night": "lavender_night",
    "malam": "lavender_night", "mint": "soft_mint", "peach": "peach_afternoon",
    "sore": "peach_afternoon", "sage": "sage_morning", "pagi": "sage_morning",
}
PROP_ALIASES = {
    "hp": "hp_scroll", "handphone": "hp_scroll", "hujan": "hujan_jendela",
    "kopi": "kopi_panas", "bantal": "bantal_selimut", "selimut": "bantal_selimut",
    "jam": "jam_dinding", "komen": "komen_melayang", "charger": "charger_colokan",
    "kipas": "kipas_angin", "galon": "galon_kosong", "mie": "mie_instan", "laptop": "laptop_kerja",
}
CUE_MAP = {
    "pause": "PAUSE: Short", "beat": "PAUSE: Short", "jeda": "PAUSE: Short",
    "inhale": "INHALE", "tarik napas": "INHALE", "exhale": "EXHALE",
    "hela napas": "EXHALE", "chuckle": "CHUCKLE", "tertawa kecil": "CHUCKLE",
    "murmur": "MURMUR", "sigh": "SIGH", "sneeze": "SNEEZE",
}

def normalize_external_script(raw_text: str) -> str:
    cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*|\s*```$", "", str(raw_text or "").strip())
    expanded = re.sub(
        r'\s+(?=\[(?:POSE|EXPR|SHOT|BG|PROP|EMOTION|DELIVERY|PACE|PITCH|INTENSITY|TONE|STYLE|SPEED|PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE))|(?<=\])\s+(?=")',
        "\n",
        cleaned,
    )
    out_lines: list[str] = []
    cur_seg = "1"
    seg_bg: dict[str, str] = {}
    cur_pose, cur_expr, cur_shot, cur_bg, cur_prop = "bungkuk_lelah", "", "medium", "warm_cream", "none"
    has_pending_dir = False

    for raw_line in expanded.splitlines():
        line = re.sub(r"^[\-*•]+\s*", "", raw_line.strip())
        line = re.sub(r"^\*\*(.+?)\*\*$", r"\1", line).strip()
        if not line or set(line) <= {"-", "=", "_"}:
            continue
        title_m = re.match(r"^(?:TITLE|JUDUL)\s*:\s*(.+)$", line, re.IGNORECASE)
        if title_m:
            out_lines.insert(0, f"# EPISODE 000 — {title_m.group(1).strip()}")
            continue
        if line.startswith("#"):
            if not re.match(r"^#\s*EPISODE\b", line, re.IGNORECASE):
                out_lines.insert(0, f"# EPISODE 000 — {line.lstrip('#').strip()}")
            else:
                out_lines.append(line)
            continue
        if re.match(r"^(?:VOICE(?:\s+CHARACTER)?|STYLE|TONE|TEMPO|PITCH|PACE|DURASI|DURATION|CATATAN|NOTE)\s*:", line, re.IGNORECASE):
            continue
        seg_m = re.match(r"^SEGMEN[T]?\s+(\d+)\s*[:—–-]?\s*(.*)$", line, re.IGNORECASE)
        if seg_m:
            cur_seg = seg_m.group(1)
            seg_title = seg_m.group(2).strip() or f"BAGIAN {cur_seg}"
            out_lines.append(f"SEGMENT {cur_seg} — {seg_title}")
            has_pending_dir = False
            continue
        paren_m = re.match(r"^\(([a-zA-Z\s]+)\)$", line)
        if paren_m and paren_m.group(1).strip().lower() in CUE_MAP:
            out_lines.append(f"[{CUE_MAP[paren_m.group(1).strip().lower()]}]")
            continue
        if re.match(r"^\[(PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE)(?::[^\]]+)?\]$", line, re.IGNORECASE):
            out_lines.append(line)
            continue
        tags = dict((k.upper(), v.strip().lower()) for k, v in re.findall(r"\[([A-Z]+)\s*:\s*([^\]]+)\]", line, re.IGNORECASE))
        no_tags = re.sub(r"\[[^\]]+\]", " ", line).strip()
        if tags:
            if "POSE" in tags:
                p_val = POSE_ALIASES.get(tags["POSE"], tags["POSE"])
                cur_pose = p_val if p_val in VALID_POSES else "bungkuk_lelah"
            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""
            elif "EMOTION" in tags:
                emo_map = {"malu": "embarrassed", "percaya_diri": "confident", "kaget": "shocked", "sedih": "sad", "panik": "panic", "datar": "deadpan"}
                mapped_emo = emo_map.get(tags["EMOTION"], tags["EMOTION"])
                cur_expr = mapped_emo if mapped_emo in VALID_EXPRS else ""
            if "SHOT" in tags:
                s_val = SHOT_ALIASES.get(tags["SHOT"], tags["SHOT"])
                cur_shot = s_val if s_val in VALID_SHOTS else "medium"
            if "BG" in tags:
                b_val = BG_ALIASES.get(tags["BG"], tags["BG"])
                cur_bg = b_val if b_val in VALID_BGS else "warm_cream"
            if "PROP" in tags:
                pr_val = PROP_ALIASES.get(tags["PROP"], tags["PROP"])
                cur_prop = pr_val if pr_val in VALID_PROPS else "none"
            if cur_seg in seg_bg:
                cur_bg = seg_bg[cur_seg]
            else:
                seg_bg[cur_seg] = cur_bg
            ex_part = f" [EXPR: {cur_expr}]" if cur_expr else ""
            dir_str = f"[POSE: {cur_pose}]{ex_part} [SHOT: {cur_shot}] [BG: {cur_bg}] [PROP: {cur_prop}]"
            if has_pending_dir and out_lines and out_lines[-1].startswith("[POSE:"):
                out_lines[-1] = dir_str
            else:
                out_lines.append(dir_str)
            has_pending_dir = True
            if not no_tags:
                continue
            line = no_tags

        line = re.sub(r"^(?:\*\*)?(?:Riko|Narator|Narrator|VO|Speaker\s*\d*|Host|Karakter)(?:\*\*)?\s*:\s*", "", line, flags=re.IGNORECASE).strip()
        line = re.sub(r"\[[^\]]+\]", " ", line).strip()
        if not line:
            continue
        if not (line.startswith('"') and line.endswith('"')):
            line = '"' + line.strip('"').strip() + '"'
        if not has_pending_dir:
            if cur_seg in seg_bg:
                cur_bg = seg_bg[cur_seg]
            else:
                seg_bg[cur_seg] = cur_bg
            ex_part = f" [EXPR: {cur_expr}]" if cur_expr else ""
            out_lines.append(f"[POSE: {cur_pose}]{ex_part} [SHOT: {cur_shot}] [BG: {cur_bg}] [PROP: {cur_prop}]")
        out_lines.append(line)
        has_pending_dir = False

    return "\n".join(out_lines)


def extract_title_from_script(script_text: str, fallback_title: str) -> str:
    m = re.search(r"^#\s*EPISODE\s*\d+\s*[—–-]\s*(.+)$", script_text, re.IGNORECASE | re.MULTILINE)
    if m and m.group(1).strip():
        return m.group(1).strip()
    return fallback_title


def validate_script_contract(script_text: str) -> list[str]:
    errors: list[str] = []
    lines = [l.strip() for l in script_text.splitlines() if l.strip()]
    if not lines:
        return ["script.md kosong."]

    cur_seg = None
    seg_bg: dict[str, str] = {}
    pending_dir = None
    dialog_count = 0

    for idx, line in enumerate(lines, start=1):
        if line.startswith("#"):
            continue
        seg_m = re.match(r"^SEGMENT\s+(\d+)\s*[—–-]\s*.+$", line, re.IGNORECASE)
        if seg_m:
            cur_seg = seg_m.group(1)
            continue

        if re.match(
            r"^\[(PAUSE|INHALE|EXHALE|CHUCKLE|MURMUR|SIGH|SNEEZE)(?::[^\]]+)?\]$",
            line,
            re.IGNORECASE,
        ):
            continue

        dir_m = re.match(
            r"^\[POSE:\s*([a-z0-9_]+)\](?:\s*\[EXPR:\s*([a-z0-9_]+)\])?\s*\[SHOT:\s*([a-z0-9_]+)\]\s*\[BG:\s*([a-z0-9_]+)\]\s*\[PROP:\s*([a-z0-9_]+)\]$",
            line,
            re.IGNORECASE,
        )
        if dir_m:
            pose, expr, shot, bg, prop = [(g.lower() if g else '') for g in dir_m.groups()]
            if expr and expr not in VALID_EXPRS:
                errors.append(f"Baris {idx}: EXPR tidak valid '{expr}'.")
            if pose not in VALID_POSES:
                errors.append(f"Baris {idx}: POSE tidak valid '{pose}'.")
            if shot not in VALID_SHOTS:
                errors.append(f"Baris {idx}: SHOT tidak valid '{shot}'.")
            if bg not in VALID_BGS:
                errors.append(f"Baris {idx}: BG tidak valid '{bg}'.")
            if prop not in VALID_PROPS:
                errors.append(f"Baris {idx}: PROP tidak valid '{prop}'.")
            if cur_seg is not None:
                if cur_seg in seg_bg and seg_bg[cur_seg] != bg:
                    errors.append(
                        f"Baris {idx}: BG '{bg}' tidak konsisten dalam SEGMENT {cur_seg} "
                        f"(seharusnya '{seg_bg[cur_seg]}')."
                    )
                seg_bg[cur_seg] = bg
            pending_dir = (pose, shot, bg, prop)
            continue

        if line.startswith('"') and line.endswith('"') and len(line) > 2:
            if pending_dir is None:
                errors.append(f"Baris {idx}: Dialog tanpa directive [POSE][SHOT][BG][PROP] sebelumnya.")
            dialog_count += 1
            pending_dir = None
            continue

        errors.append(f"Baris {idx}: Format tidak sesuai kontrak -> {line[:80]}")

    if dialog_count == 0:
        errors.append("Tidak ditemukan baris dialog valid di script.md.")
    return errors


def discover_text_models(client) -> list[str]:
    found: list[str] = []
    try:
        for m in client.models.list():
            name = (getattr(m, "name", "") or "").removeprefix("models/")
            if not name:
                continue
            low = name.lower()
            if "gemini" in low and "flash" in low and "tts" not in low and "image" not in low:
                found.append(name)
    except Exception:
        pass
    return found


def generate_script_with_gemini(topic: str, ep_num: str) -> str:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY belum diatur.")
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=api_key)
    models = ["gemini-2.5-flash", "gemini-2.5-flash-lite"]
    prompt = f"Buat naskah Episode #{ep_num} dengan topik: {topic}"
    last_errors = []
    for attempt in range(3):
        msg = prompt if not last_errors else prompt + "\n\nPERBAIKI:\n- " + "\n- ".join(last_errors)
        resp = None
        last_err = None
        for idx, m_name in enumerate(models):
            try:
                resp = client.models.generate_content(
                    model=m_name,
                    contents=msg,
                    config=types.GenerateContentConfig(system_instruction=GEMINI_SYSTEM_PROMPT, temperature=0.65),
                )
                break
            except Exception as exc:
                last_err = exc
                if any(k in str(exc) for k in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND")):
                    time.sleep(4 * (idx + 1))
                    continue
                raise
        if resp is None:
            raise RuntimeError(f"Semua model Gemini gagal: {last_err}")
        cand = re.sub(r"^```[a-zA-Z]*\n|\n```$", "", (resp.text or "").strip()).strip()
        last_errors = validate_script_contract(cand)
        if not last_errors:
            return cand
    raise RuntimeError(f"Validasi kontrak gagal: {last_errors}")

def resolve_riko_vo_source(vo_arg: str, outdir: str) -> str:
    if vo_arg and os.path.isfile(vo_arg):
        return vo_arg

    for cand in sorted(glob.glob(os.path.join(outdir, "input_vo.*"))):
        if os.path.isfile(cand):
            return cand

    vo_wav = os.path.join(outdir, "vo.wav")
    if os.path.isfile(vo_wav):
        return vo_wav

    return ""


def compute_exact_wav_duration_and_envelope(wav_path: str, fps: int = 30) -> tuple[float, list[dict]]:
    with wave.open(wav_path, "rb") as wf:
        sr = wf.getframerate()
        n_channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        n_frames = wf.getnframes()
        raw = wf.readframes(n_frames)

    if sampwidth != 2:
        raise RuntimeError(f"Format WAV harus 16-bit PCM (sampwidth={sampwidth}).")

    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if n_channels > 1:
        samples = samples.reshape(-1, n_channels).mean(axis=1)

    exact_dur = round(len(samples) / float(sr), 3)
    total_frames = round(exact_dur * fps)
    samples_per_frame = max(1, int(math.floor(sr / fps)))
    env_arr = []

    for f in range(total_frames):
        s0 = f * samples_per_frame
        s1 = min(len(samples), s0 + samples_per_frame)
        if s1 <= s0:
            env_arr.append({"energy": 0.0, "highRatio": 0.0})
            continue
        seg = samples[s0:s1]
        rms = float(np.sqrt(np.mean(seg * seg)))
        if len(seg) > 1:
            crossings = int(
                np.sum(((seg[:-1] >= 0) & (seg[1:] < 0)) | ((seg[:-1] < 0) & (seg[1:] >= 0)))
            )
        else:
            crossings = 0
        zcr_rate = crossings / float(len(seg))
        env_arr.append(
            {
                "energy": round(min(1.0, rms * 4.2), 4),
                "highRatio": round(min(1.0, zcr_rate * 3.0), 4),
            }
        )

    return exact_dur, env_arr


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--topic", default="hujan deras lupa angkat jemuran")
    ap.add_argument("--script-file", default="")
    ap.add_argument("--vo-file", default="")
    ap.add_argument("--custom-registry", default="", help="Path ke custom_assets.json reusable")
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--fps", type=int, default=30)
    args = ap.parse_args()
    load_reusable_custom_assets(getattr(args, "custom_registry", ""), args.outdir)
    if not getattr(args, "script_file", ""):
        _repo_script = _pathlib.Path(f"episodes/ep{str(args.episode).zfill(3)}/script.md")
        if _repo_script.is_file():
            args.script_file = str(_repo_script)

    os.makedirs(args.outdir, exist_ok=True)
    script_out = os.path.join(args.outdir, "script.md")
    vo_out = os.path.join(args.outdir, "vo.wav")
    env_out = os.path.join(args.outdir, "audio_envelope.json")
    meta_out = os.path.join(args.outdir, "meta.json")

    try:
        # 1. Naskah: prioritas --script-file -> input_script.md -> script.md -> generate Gemini
        fallback_in = os.path.join(args.outdir, "input_script.md")
        if args.script_file and os.path.isfile(args.script_file):
            raw_script = open(args.script_file, encoding="utf-8").read().strip()
            sync_extensible_tags_to_custom_assets(raw_script, getattr(args, "custom_registry", ""), args.outdir)
            script_text = normalize_external_script(raw_script)
            errs = validate_script_contract(script_text)
            if errs:
                raise RuntimeError(f"script-file eksternal melanggar kontrak enum: {errs}")
        elif os.path.isfile(fallback_in):
            raw_script = open(fallback_in, encoding="utf-8").read().strip()
            script_text = normalize_external_script(raw_script)
            errs = validate_script_contract(script_text)
            if errs:
                raise RuntimeError(f"input_script.md melanggar kontrak enum: {errs}")
        elif os.path.isfile(script_out):
            script_text = normalize_external_script(open(script_out, encoding="utf-8").read().strip())
        else:
            script_text = generate_script_with_gemini(args.topic, args.episode)

        script_text = enforce_unique_permanent_props(script_text, args.outdir)
        with open(script_out, "w", encoding="utf-8") as f:
            f.write(script_text + "\n")

        # 2. Suara VO: WAJIB file rekaman Riko (tanpa fallback TTS sintetis)
        vo_source = resolve_riko_vo_source(args.vo_file, args.outdir)
        if not vo_source:
            raise RuntimeError(
                f"File suara Riko untuk Ep.#{args.episode} belum ditemukan. "
                f"Kirim file audio Riko (.wav/.mp3) ke bot Telegram dengan caption: /vo {args.episode}"
            )

        tmp_wav = vo_out + ".norm.wav"
        subprocess.run(
            ["ffmpeg", "-y", "-i", vo_source, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", tmp_wav],
            check=True,
        )
        os.replace(tmp_wav, vo_out)

        # 3. Ekstraksi durasi eksak & amplop energi audio untuk lip-sync + spring physics
        vo_dur, envelope = compute_exact_wav_duration_and_envelope(vo_out, fps=args.fps)
        with open(env_out, "w", encoding="utf-8") as f:
            json.dump(envelope, f)

        ep_title = extract_title_from_script(script_text, str(args.topic))
        meta = {
            "episodeNum": str(args.episode),
            "episodeTitle": ep_title,
            "voDurationSec": vo_dur,
            "fps": args.fps,
            "totalFrames": round(vo_dur * args.fps),
            "ttsEngine": "google-ai-studio-riko",
        }
        with open(meta_out, "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2)

        print(
            f"[OK] Ep.{args.episode} ({ep_title}): voDurationSec={vo_dur}s, "
            f"totalFrames={meta['totalFrames']}, tts=google-ai-studio-riko"
        )
    except Exception as exc:
        err_file = os.path.join(args.outdir, "validation_error.txt")
        with open(err_file, "w", encoding="utf-8") as ef:
            ef.write(f"[1_generate_script_vo] {type(exc).__name__}: {exc}\n")
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()

```

## pipeline/2_subtitle_engine.py

```
import argparse
import json
import math
import os
import re
import unicodedata
from faster_whisper import WhisperModel

SATUAN_ID = [
    "nol", "satu", "dua", "tiga", "empat", "lima",
    "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas",
]


def angka_ke_kata_id(num_str: str) -> str:
    raw = str(num_str or "").strip()
    if not raw.isdigit():
        return ""
    if len(raw) > 1 and raw.startswith("0"):
        sisa = raw.lstrip("0")
        if not sisa:
            return " ".join(["nol"] * len(raw))
        return f"nol {angka_ke_kata_id(sisa)}"

    n = int(raw)
    if n < 12:
        return SATUAN_ID[n]
    if n < 20:
        return f"{SATUAN_ID[n - 10]} belas"
    if n < 100:
        puluh, sisa = divmod(n, 10)
        return f"{SATUAN_ID[puluh]} puluh" + (f" {SATUAN_ID[sisa]}" if sisa else "")
    if n < 200:
        sisa = n - 100
        return "seratus" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1000:
        ratus, sisa = divmod(n, 100)
        return f"{SATUAN_ID[ratus]} ratus" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 2000:
        sisa = n - 1000
        return "seribu" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1_000_000:
        ribu, sisa = divmod(n, 1000)
        return f"{angka_ke_kata_id(str(ribu))} ribu" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    if n < 1_000_000_000:
        juta, sisa = divmod(n, 1_000_000)
        return f"{angka_ke_kata_id(str(juta))} juta" + (f" {angka_ke_kata_id(str(sisa))}" if sisa else "")
    return " ".join(SATUAN_ID[int(ch)] for ch in raw)


def clean_indonesian_words(text: str) -> list[str]:
    s = unicodedata.normalize("NFKD", str(text or ""))
    s = s.encode("ascii", "ignore").decode("ascii").lower()

    # Satukan apostrof internal (mis. "jum'at" -> "jumat")
    s = s.replace("'", "").replace("`", "")

    # Rapikan format ribuan titik (15.000 -> 15000) & desimal koma (3,5 -> 3 koma 5)
    s = re.sub(r"(\d)\.(\d{3})(?!\d)", r"\1\2", s)
    s = re.sub(r"(\d),(\d)", r"\1 koma \2", s)

    # Konversi mata uang & simbol umum ke bahasa Indonesia sebelum dibersihkan
    s = re.sub(r"\brp\.?\s*(\d+)\b", r"\1 rupiah", s)
    s = s.replace("%", " persen ")
    s = s.replace("&", " dan ")
    s = s.replace("+", " tambah ")
    s = s.replace("@", " di ")

    # Hapus seluruh tanda baca/simbol dan pisahkan batas huruf-angka
    s = re.sub(r"[^a-z0-9\s]+", " ", s)
    s = re.sub(r"([a-z])(\d)", r"\1 \2", s)
    s = re.sub(r"(\d)([a-z])", r"\1 \2", s)

    tokens: list[str] = []
    for tok in s.split():
        if tok.isdigit():
            kata_angka = angka_ke_kata_id(tok)
            if kata_angka:
                tokens.extend(kata_angka.split())
        else:
            cleaned_tok = re.sub(r"[^a-z]", "", tok)
            # Pangkas huruf berulang >=3 dari artefak ASR ("yaaa" -> "ya")
            cleaned_tok = re.sub(r"([a-z])\1{2,}", r"\1", cleaned_tok)
            if cleaned_tok:
                tokens.append(cleaned_tok)

    return tokens


def format_two_lines_max3(words: list[str]) -> str:
    trimmed = words[:6]
    if len(trimmed) <= 3:
        return " ".join(trimmed)
    mid = math.ceil(len(trimmed) / 2)
    line1 = " ".join(trimmed[:mid])
    line2 = " ".join(trimmed[mid:])
    return f"{line1}\n{line2}"


def fmt_srt_ts(sec: float) -> str:
    safe = max(0.0, float(sec))
    total_ms = round(safe * 1000)
    hh = total_ms // 3600000
    mm = (total_ms % 3600000) // 60000
    ss = (total_ms % 60000) // 1000
    ms = total_ms % 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    with open(args.meta, encoding="utf-8") as f:
        meta = json.load(f)
    vo_dur = float(meta["voDurationSec"])

    model_size = os.environ.get("WHISPER_MODEL", "small")
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(args.wav, language="id", word_timestamps=True, vad_filter=True)

    raw_words: list[dict] = []
    for seg in segments:
        for w in (seg.words or []):
            sub_tokens = clean_indonesian_words(w.word)
            if not sub_tokens:
                continue
            st = round(max(0.0, float(w.start)), 3)
            en = round(min(vo_dur, float(w.end)), 3)
            if en <= st:
                en = round(min(vo_dur, st + 0.04), 3)
            if en <= st:
                continue

            total_chars = sum(len(t) for t in sub_tokens) or 1
            cur_t = st
            for idx_t, tok in enumerate(sub_tokens):
                share = len(tok) / total_chars
                tok_end = en if idx_t == len(sub_tokens) - 1 else round(min(en, cur_t + (en - st) * share), 3)
                if tok_end <= cur_t:
                    tok_end = round(min(vo_dur, cur_t + 0.02), 3)
                if tok_end > cur_t:
                    raw_words.append({"word": tok, "start": cur_t, "end": tok_end})
                cur_t = tok_end

    if not raw_words:
        raise RuntimeError("ASR tidak mendeteksi kata pada audio VO.")

    # Maksimal 6 kata bersih per layar (= maks 2 baris x 3 kata)
    cues: list[list[dict]] = []
    chunk: list[dict] = []
    for w in raw_words:
        if chunk:
            gap = w["start"] - chunk[-1]["end"]
            if len(chunk) >= 6 or (len(chunk) >= 3 and gap > 0.32) or (len(chunk) >= 2 and gap > 0.55):
                cues.append(chunk)
                chunk = []
        chunk.append(w)
    if chunk:
        cues.append(chunk)

    srt_blocks: list[str] = []
    words_out: list[dict] = []
    for idx, grp in enumerate(cues, start=1):
        c_start = grp[0]["start"]
        c_end = grp[-1]["end"]
        text_block = format_two_lines_max3([x["word"] for x in grp])
        srt_blocks.append(f"{idx}\n{fmt_srt_ts(c_start)} --> {fmt_srt_ts(c_end)}\n{text_block}")
        for x in grp:
            words_out.append({"word": x["word"], "start": x["start"], "end": x["end"]})

    with open(os.path.join(args.outdir, "subtitles.srt"), "w", encoding="utf-8") as f:
        f.write("\n\n".join(srt_blocks) + "\n")

    with open(os.path.join(args.outdir, "words.json"), "w", encoding="utf-8") as f:
        json.dump(words_out, f, indent=2, ensure_ascii=False)

    print(f"[OK] ASR selesai: {len(cues)} cues (maks 2 baris x 3 kata), {len(words_out)} words")


if __name__ == "__main__":
    main()

```

## pipeline/3_validate_sync.py

```
import argparse
import json
import os
import re
import sys


def parse_srt_ts(ts: str) -> float:
    m = re.match(r"^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})$", ts.strip())
    if not m:
        return float("nan")
    hh, mm, ss, ms = map(int, m.groups())
    return round(hh * 3600 + mm * 60 + ss + ms / 1000.0, 3)


def parse_srt(srt_text: str) -> list[dict]:
    blocks = re.split(r"\n\s*\n", srt_text.replace("\r\n", "\n").strip())
    cues = []
    for i, blk in enumerate(blocks):
        lines = [l.strip() for l in blk.split("\n") if l.strip()]
        if len(lines) < 2:
            continue
        t_idx = 1 if re.match(r"^\d+$", lines[0]) else 0
        idx_num = int(lines[0]) if t_idx == 1 else (i + 1)
        if t_idx >= len(lines):
            continue
        tm = re.match(r"(\d{1,2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{3})", lines[t_idx])
        if not tm:
            continue
        cues.append({
            "index": idx_num,
            "start": parse_srt_ts(tm.group(1)),
            "end": parse_srt_ts(tm.group(2)),
            "text": " ".join(lines[t_idx + 1 :]),
        })
    return cues


def validate_sync_integrity(vo_duration_sec: float, cues: list[dict], words: list[dict], fps: int = 30) -> list[str]:
    errors: list[str] = []
    total_frames = round(vo_duration_sec * fps)

    if not (vo_duration_sec > 0):
        errors.append(f"voDurationSec tidak valid ({vo_duration_sec}s).")

    if total_frames <= 0 or total_frames != round(vo_duration_sec * fps):
        errors.append(f"totalFrames ({total_frames}) != Math.round(voDurationSec * {fps}).")

    if not cues:
        errors.append("subtitles.srt kosong atau format timestamp rusak.")

    for i, c in enumerate(cues):
        if c["start"] < 0:
            errors.append(f"SRT #{c['index']}: start ({c['start']}s) < 0.")
        if c["end"] <= c["start"]:
            errors.append(f"SRT #{c['index']}: end ({c['end']}s) <= start ({c['start']}s).")
        if i > 0 and c["start"] < cues[i - 1]["end"] - 0.001:
            errors.append(f"SRT #{c['index']}: overlap dengan SRT #{cues[i - 1]['index']}.")
        if vo_duration_sec > 0 and c["end"] > vo_duration_sec + 0.05:
            errors.append(f"SRT #{c['index']}: end ({c['end']}s) > voDurationSec + 0.05 ({vo_duration_sec + 0.05:.3f}s).")

    for w_idx, w in enumerate(words):
        ws, we = float(w["start"]), float(w["end"])
        if we < ws:
            errors.append(f"words.json[{w_idx}] ('{w['word']}'): end ({we}s) < start ({ws}s).")
            continue
        inside = any(ws >= c["start"] - 0.02 and we <= c["end"] + 0.02 for c in cues)
        if not inside:
            errors.append(f"words.json[{w_idx}] ('{w['word']}' {ws}s..{we}s) di luar rentang cue SRT induknya.")

    return errors


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()

    meta = json.load(open(os.path.join(args.outdir, "meta.json"), encoding="utf-8"))
    srt_text = open(os.path.join(args.outdir, "subtitles.srt"), encoding="utf-8").read()
    words = json.load(open(os.path.join(args.outdir, "words.json"), encoding="utf-8"))

    vo_dur = float(meta["voDurationSec"])
    fps = int(meta.get("fps", 30))
    cues = parse_srt(srt_text)
    errors = validate_sync_integrity(vo_dur, cues, words, fps=fps)

    report = {
        "valid": len(errors) == 0,
        "voDurationSec": vo_dur,
        "fps": fps,
        "totalFrames": round(vo_dur * fps),
        "cueCount": len(cues),
        "wordCount": len(words),
        "errors": errors,
    }
    with open(os.path.join(args.outdir, "validation_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    if errors:
        print("[FATAL] GATE VALIDASI GAGAL:", file=sys.stderr)
        for e in errors:
            print("  -", e, file=sys.stderr)
        sys.exit(1)

    print(f"[PASS] Gate Validasi Lulus 1:1 ({report['totalFrames']} frames @ {fps}fps)")


if __name__ == "__main__":
    main()

```

## pipeline/4_render_frames.js

```
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { chromium } = require("playwright");

function parseArgs() {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
  }
  return args;
}

(async () => {
  const args = parseArgs();
  const htmlPath = path.resolve(args.html || "master-base/index.html");
  const registryPath = path.resolve(args.registry || "master-base/assets_library.json");
  const outDir = path.resolve(args.outdir);
  const subtitleMode = args.submode || "word_pill";
  const mode = (args.mode || "full").toLowerCase();
  const isPreview = mode === "preview";

  const meta = JSON.parse(fs.readFileSync(path.join(outDir, "meta.json"), "utf8"));
  const scriptMd = fs.readFileSync(path.join(outDir, "script.md"), "utf8");
  const srtText = fs.readFileSync(path.join(outDir, "subtitles.srt"), "utf8");
  const wordsJson = JSON.parse(fs.readFileSync(path.join(outDir, "words.json"), "utf8"));
  const audioEnvelope = JSON.parse(fs.readFileSync(path.join(outDir, "audio_envelope.json"), "utf8"));
  let assetsRegistry = fs.existsSync(registryPath) ? JSON.parse(fs.readFileSync(registryPath, "utf8")) : null;
  {
    const customArg = args["custom-registry"] || "";
    const candidates = [
      customArg ? path.resolve(customArg) : "",
      path.resolve(outDir, "../../custom_assets.json"),
      path.resolve("workspace/custom_assets.json")
    ].filter(Boolean);
    const foundCustom = candidates.find(fp => fs.existsSync(fp));
    if (foundCustom) {
      const customReg = JSON.parse(fs.readFileSync(foundCustom, "utf8"));
      assetsRegistry = assetsRegistry || {};
      for (const sec of ["poses", "exprs", "shots", "bgPalettes", "props"]) {
        if (customReg[sec] && typeof customReg[sec] === "object") {
          assetsRegistry[sec] = { ...(assetsRegistry[sec] || {}), ...customReg[sec] };
        }
      }
      console.log("[INFO] Merged custom_assets.json:", foundCustom);
    }
  }

  const fps = meta.fps || 30;
  const frameStep = isPreview ? 2 : 1;
  const outFps = fps / frameStep;
  const voDurationSec = Number(meta.voDurationSec);
  const totalFrames = Math.round(voDurationSec * fps);
  const rawVideoPath = path.join(outDir, "visual_raw.mp4");

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: isPreview ? 1 : 2 });
  const page = await context.newPage();
  await page.addInitScript(() => { window.__MASTERBASE_HEADLESS__ = true; });
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  await page.evaluate(() => {
    document.body.style.margin = "0";
    document.body.style.overflow = "hidden";
    const stage = document.getElementById("stage");
    Object.assign(stage.style, { position: "fixed", top: "0", left: "0", width: "540px", height: "960px", zIndex: "99999" });
  });

  const validation = await page.evaluate(bundle => {
    window.initEpisode(bundle);
    return window.validateSyncIntegrity();
  }, {
    episodeNum: meta.episodeNum, episodeTitle: meta.episodeTitle,
    script: scriptMd, srt: srtText, words: wordsJson,
    audioEnvelope, voDurationSec, subtitleMode, assetsRegistry
  });

  if (!validation.ok) {
    console.error("[FATAL] Sync Integrity Gate GAGAL:", validation.errors);
    await browser.close();
    process.exit(1);
  }

  const ffmpeg = spawn("ffmpeg", [
    "-y", "-f", "image2pipe", "-vcodec", "png", "-r", String(outFps), "-i", "-",
    "-c:v", "libx264", "-preset", isPreview ? "ultrafast" : "fast",
    "-crf", isPreview ? "28" : "16", "-pix_fmt", "yuv420p", rawVideoPath
  ], { stdio: ["pipe", "inherit", "inherit"] });

  const stageHandle = await page.$("#stage");
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += frameStep) {
    await page.evaluate(({ f, rate }) => window.renderFrameAt(f, rate), { f: frameIdx, rate: fps });
    const pngBuf = await stageHandle.screenshot({ type: "png" });
    if (!ffmpeg.stdin.write(pngBuf)) await new Promise(r => ffmpeg.stdin.once("drain", r));
  }

  ffmpeg.stdin.end();
  await new Promise((resolve, reject) => ffmpeg.on("close", c => c === 0 ? resolve() : reject(new Error(`FFmpeg exit ${c}`))));
  await browser.close();
  console.log(`[OK] Render (${mode}) selesai: ${Math.ceil(totalFrames / frameStep)} frame -> ${rawVideoPath}`);
})();

```

## pipeline/5_5_audio_designer.py

```
import argparse, json, math, random, re, struct, wave
from pathlib import Path

SR = 48000

def read_wav_info(wav_path: Path):
    with wave.open(str(wav_path), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        return frames / float(rate), rate

def build_duck_curve(env_path: Path, total_samples: int, fps: int = 30):
    env = json.loads(env_path.read_text(encoding="utf-8")) if env_path.exists() else []
    n_env = len(env)
    curve = [1.0] * total_samples
    cur = 1.0
    step = 64
    for i in range(0, total_samples, step):
        idx = min(n_env - 1, int((i / SR) * fps)) if n_env > 0 else -1
        e = float(env[idx].get("energy", 0.0)) if idx >= 0 else 0.0
        target = 0.30 if e > 0.08 else 1.0
        alpha = 0.045 if target < cur else 0.012
        cur += (target - cur) * alpha
        for j in range(i, min(total_samples, i + step)):
            curve[j] = cur
    return curve

def synth_lofi_bgm(total_samples: int, duck_curve):
    chords = [
        (174.61, 220.00, 261.63, 329.63), # Fmaj7
        (164.81, 196.00, 246.94, 293.66), # Em7
        (146.83, 174.61, 220.00, 261.63), # Dm7
        (196.00, 246.94, 293.66, 349.23), # G7sus
    ]
    beat_len = int(SR * 2.4)
    rng = random.Random(1337)
    out = [0.0] * total_samples
    lp = 0.0
    for i in range(total_samples):
        t = i / SR
        chord = chords[(i // beat_len) % len(chords)]
        pos = (i % beat_len) / float(beat_len)
        env = math.sin(min(1.0, pos * 6.0) * math.pi * 0.5) * (1.0 - 0.25 * pos)
        val = sum(math.sin(2.0 * math.pi * f * t + k * 0.4) for k, f in enumerate(chord)) * 0.25
        crackle = (rng.random() - 0.5) * 0.006
        lp += 0.085 * ((val * env * 0.055 + crackle) - lp)
        fade = min(1.0, t / 0.6) * min(1.0, (total_samples - i) / (SR * 0.9))
        out[i] = lp * duck_curve[i] * max(0.0, fade)
    return out

def add_sfx_layers(buf, script_md: str, srt_text: str):
    rng = random.Random(42)
    md_low = script_md.lower()
    if "hujan_jendela" in md_low:
        lp = 0.0
        for i in range(len(buf)):
            lp += 0.14 * (((rng.random() - 0.5) * 0.032) - lp)
            buf[i] += lp
    if "jam_dinding" in md_low:
        for sec in range(1, int(len(buf) / SR)):
            s0 = sec * SR
            for k in range(min(900, len(buf) - s0)):
                env = math.exp(-k / 140.0)
                buf[s0 + k] += math.sin(2.0 * math.pi * 1350.0 * (k / SR)) * env * 0.045

    blocks = [b.strip() for b in re.split(r"\r?\n\s*\r?\n", srt_text.strip()) if b.strip()]
    dir_lines = []
_cur_tag = ""
for _raw in script_md.splitlines():
    _s = _raw.strip()
    if _s.startswith("[POSE:"):
        _cur_tag = _s
    elif _s.startswith('"') and _s.endswith('"') and len(_s) > 2:
        dir_lines.append(_cur_tag)
    for idx, blk in enumerate(blocks):
        lines = blk.splitlines()
        if len(lines) < 2: continue
        m = re.match(r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})", lines[1])
        if not m: continue
        t0 = int(m[1])*3600 + int(m[2])*60 + int(m[3]) + int(m[4])/1000.0
        s0 = min(len(buf) - 1, int(t0 * SR))
        tag = dir_lines[min(len(dir_lines) - 1, idx)].lower() if dir_lines else ""
        if "punchline_snap" in tag:
            for k in range(min(int(SR * 0.18), len(buf) - s0)):
                p = k / (SR * 0.18)
                freq = 420.0 - 280.0 * p
                buf[s0 + k] += math.sin(2.0 * math.pi * freq * (k / SR)) * math.sin(p * math.pi) * 0.09
        if "komen_melayang" in tag:
            for k in range(min(int(SR * 0.11), len(buf) - s0)):
                p = k / (SR * 0.11)
                freq = 587.33 if p < 0.45 else 880.0
                buf[s0 + k] += math.sin(2.0 * math.pi * freq * (k / SR)) * math.sin(p * math.pi) * 0.08
        if "[chuckle]" in tag or "[exhale]" in tag:
            for k in range(min(int(SR * 0.28), len(buf) - s0)):
                p = k / (SR * 0.28)
                pulse = abs(math.sin(p * math.pi * 3.0)) if "[chuckle]" in tag else math.sin(p * math.pi)
                buf[s0 + k] += (rng.random() - 0.5) * 0.055 * pulse

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", required=True)
    args = ap.parse_args()
    out = Path(args.outdir)
    vo_wav = out / "vo.wav"
    if not vo_wav.exists(): return
    dur, _ = read_wav_info(vo_wav)
    total_samples = max(1, int(round(dur * SR)))
    duck = build_duck_curve(out / "audio_envelope.json", total_samples)
    mix = synth_lofi_bgm(total_samples, duck)
    md = (out / "script.md").read_text(encoding="utf-8") if (out / "script.md").exists() else ""
    srt = (out / "subtitles.srt").read_text(encoding="utf-8") if (out / "subtitles.srt").exists() else ""
    add_sfx_layers(mix, md, srt)
    bed_path = out / "bgm_sfx_bed.wav"
    with wave.open(str(bed_path), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
        raw = b"".join(struct.pack("<h", max(-32767, min(32767, int(v * 32767)))) for v in mix)
        wf.writeframes(raw)
    print(f"[OK] Audio designer selesai -> {bed_path} ({dur:.2f}s)")

if __name__ == "__main__":
    main()

```

## pipeline/5_mux_ffmpeg.sh

```
#!/usr/bin/env bash
set -euo pipefail

EP="$1"
OUTDIR="$2"
MODE="${3:-full}"
RAW_MP4="$OUTDIR/visual_raw.mp4"
VO_WAV="$OUTDIR/vo.wav"
BED_WAV="$OUTDIR/bgm_sfx_bed.wav"

[ -f "$RAW_MP4" ] || { echo "[FATAL] File visual tidak ditemukan: $RAW_MP4" >&2; exit 1; }
[ -f "$VO_WAV" ] || { echo "[FATAL] File audio VO tidak ditemukan: $VO_WAV" >&2; exit 1; }

if [ "$MODE" = "preview" ]; then
  OUT_MP4="$OUTDIR/preview_ep${EP}.mp4"
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" \
    -map 0:v:0 -map 1:a:0 -c:v copy \
    -c:a aac -b:a 96k -movflags +faststart -shortest "$OUT_MP4"
  rm -rf "$OUTDIR/frames" "$RAW_MP4"
  echo "[OK] Preview muxing selesai -> $OUT_MP4"
  exit 0
fi

OUT_MP4="$OUTDIR/battery1persen_ep${EP}.mp4"
if [ "${ENABLE_BGM_SFX:-1}" = "1" ] && [ -f "pipeline/5_5_audio_designer.py" ]; then
  python pipeline/5_5_audio_designer.py --outdir "$OUTDIR" || true
fi

if [ -f "$BED_WAV" ]; then
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" -i "$BED_WAV" \
    -filter_complex "[1:a][2:a]amix=inputs=2:duration=first:normalize=0[aout]" \
    -map 0:v:0 -map "[aout]" -c:v copy \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
else
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" \
    -map 0:v:0 -map 1:a:0 -c:v copy \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
fi

rm -rf "$OUTDIR/frames" "$RAW_MP4" "$BED_WAV"
echo "[OK] Muxing selesai -> $OUT_MP4"

```

## pipeline/6_telegram_notify.py

```
import argparse
import glob
import json
import mimetypes
import os
import urllib.request
import uuid


def tg_post_json(token: str, method: str, payload: dict) -> None:
  req = urllib.request.Request(
      f"https://api.telegram.org/bot{token}/{method}",
      data=json.dumps(payload).encode("utf-8"),
      headers={"Content-Type": "application/json"},
      method="POST",
  )
  with urllib.request.urlopen(req, timeout=30) as resp:
    resp.read()


def tg_send_file(
    token: str,
    chat_id: str,
    field: str,
    file_path: str,
    caption: str = "",
    reply_markup: dict | None = None,
) -> None:
  boundary = f"----Boundary{uuid.uuid4().hex}"
  filename = os.path.basename(file_path)
  mime = mimetypes.guess_type(filename)[0] or "application/octet-stream"
  with open(file_path, "rb") as f:
    file_data = f.read()

  parts = [
      (
          f"--{boundary}\r\nContent-Disposition: form-data;"
          f' name="chat_id"\r\n\r\n{chat_id}\r\n'
      ).encode("utf-8")
  ]
  if caption:
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data;"
            f' name="caption"\r\n\r\n{caption[:1020]}\r\n'
        ).encode("utf-8")
    )
  if reply_markup:
    parts.append(
        (
            f"--{boundary}\r\nContent-Disposition: form-data;"
            f' name="reply_markup"\r\n\r\n{json.dumps(reply_markup)}\r\n'
        ).encode("utf-8")
    )
  parts.append(
      (
          f'--{boundary}\r\nContent-Disposition: form-data; name="{field}";'
          f' filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'
      ).encode("utf-8")
  )
  parts.append(file_data)
  parts.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))

  endpoint = "sendVideo" if field == "video" else "sendDocument"
  req = urllib.request.Request(
      f"https://api.telegram.org/bot{token}/{endpoint}",
      data=b"".join(parts),
      headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
      method="POST",
  )
  with urllib.request.urlopen(req, timeout=120) as resp:
    resp.read()


def build_preview_summary(outdir: str, ep: str) -> str:
  title, dur, words_preview = "", 0.0, ""
  meta_p = os.path.join(outdir, "meta.json")
  words_p = os.path.join(outdir, "words.json")
  if os.path.isfile(meta_p):
    m = json.load(open(meta_p, encoding="utf-8"))
    title = m.get("episodeTitle", "")
    dur = float(m.get("voDurationSec", 0))
  if os.path.isfile(words_p):
    ws = json.load(open(words_p, encoding="utf-8"))
    words_preview = " ".join(w.get("word", "") for w in ws)[:420]
  return (
      f"👀 Ep. #{ep} · Preview Siap"
      + (f" — {title}" if title else "")
      + f"\n⏱ Durasi: {dur}s | Subtitle: clean_srt\n"
      + (f"🗣️ Transkrip VO: \"{words_preview}\"\n\n" if words_preview else "\n")
      + "Pilih tindakan di bawah:"
  )


def main() -> None:
  ap = argparse.ArgumentParser()
  ap.add_argument("--status", required=True)
  ap.add_argument("--episode", required=True)
  ap.add_argument("--outdir", default="")
  ap.add_argument("--chat-id", default="")
  ap.add_argument("--mode", default="full")
  args = ap.parse_args()

  token = (
      os.environ.get("TELEGRAM_BOT_TOKEN") or os.environ.get("TG_TOKEN") or ""
  ).strip()
  chat_id = (args.chat_id or os.environ.get("TELEGRAM_CHAT_ID") or "").strip()
  if not token or not chat_id:
    return

  ep = str(args.episode).zfill(3)
  main_menu = {
      "inline_keyboard": [[
          {"text": "📋 Cek Episode", "callback_data": "cek_episode"},
          {"text": "📊 Status Actions", "callback_data": "status"},
      ]]
  }
  try:
    if args.status == "started":
      mode_lbl = "Preview" if args.mode == "preview" else "Render Full"
      tg_post_json(
          token,
          "sendMessage",
          {"chat_id": chat_id, "text": f"⏳ Ep. #{ep} · {mode_lbl} — Dimulai..."},
      )
    elif args.status == "preview":
      prev_mp4 = os.path.join(args.outdir, f"preview_ep{ep}.mp4")
      if not os.path.isfile(prev_mp4):
        cands = sorted(glob.glob(os.path.join(args.outdir, "*.mp4")))
        prev_mp4 = cands[0] if cands else ""
      kb = {
          "inline_keyboard": [
              [{"text": "✅ Setuju · Render Full", "callback_data": f"approve:{ep}"}],
              [
                  {"text": "✏️ Revisi", "callback_data": f"revise:{ep}"},
                  {"text": "❌ Tolak · Stop", "callback_data": f"reject:{ep}"},
              ],
          ]
      }
      if prev_mp4:
        tg_send_file(
            token,
            chat_id,
            "video",
            prev_mp4,
            build_preview_summary(args.outdir, ep),
            kb,
        )
    elif args.status == "success":
      full_mp4 = os.path.join(args.outdir, f"battery1persen_ep{ep}.mp4")
      if not os.path.isfile(full_mp4):
        cands = sorted(glob.glob(os.path.join(args.outdir, "*.mp4")))
        full_mp4 = cands[0] if cands else ""
      if full_mp4:
        tg_send_file(
            token,
            chat_id,
            "video",
            full_mp4,
            f"✅ Ep. #{ep} · Render Full — Selesai (1080x1920 30fps · clean_srt).",
            main_menu,
        )
    elif args.status == "failed":
      mode_lbl = "Preview" if args.mode == "preview" else "Render Full"
      run_id = os.environ.get("GITHUB_RUN_ID", "").strip()
      err_detail = "Pipeline berhenti pada tahap 3. Jalankan Pipeline (1-5)."
      err_file = os.path.join(args.outdir, "validation_error.txt") if args.outdir else ""
      if err_file and os.path.isfile(err_file):
        txt = open(err_file, encoding="utf-8", errors="replace").read().strip()
        if txt:
          err_detail = txt[:3200]
      fail_rows = []
      if run_id:
        fail_rows.append([{"text": "🔍 Detail Log Error", "callback_data": f"errlog:{run_id}:{ep}"}])
      fail_rows.extend(main_menu["inline_keyboard"])
      tg_post_json(
          token,
          "sendMessage",
          {
              "chat_id": chat_id,
              "text": f"❌ Ep. #{ep} · {mode_lbl} — Gagal\n{err_detail}",
              "reply_markup": {"inline_keyboard": fail_rows},
          },
      )
  except Exception as exc:
    print(f"[WARN] Gagal mengirim notifikasi Telegram: {exc}")


if __name__ == "__main__":
  main()

```

## pipeline/package.json

```
{
  "name": "battery1persen-pipeline",
  "private": true,
  "version": "6.0.0",
  "dependencies": {
    "pixelmatch": "^6.0.0",
    "playwright": "^1.50.0",
    "pngjs": "^7.0.0"
  }
}

```

## pipeline/requirements.txt

```
google-genai>=1.0.0
faster-whisper>=1.1.0
numpy>=1.26.0
scipy>=1.12.0
requests>=2.31.0
edge-tts>=6.1.12

```

## pipeline/validate_props_vision.py

```
import argparse, json, os, pathlib, re, subprocess, sys

def extract_catalog_props():
    js = pathlib.Path("master-base/js/props.js").read_text(encoding="utf-8")
    return re.findall(r'"([a-z0-9_]+)"', js.split("const SLOTS")[0])

def render_audit_sheets(props_list, out_dir: pathlib.Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    node_js = out_dir / "_render_audit.js"
    node_js.write_text("""
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
(async () => {
  const props = JSON.parse(process.argv[2]), outDir = process.argv[3];
  const reg = JSON.parse(fs.readFileSync("master-base/assets_library.json", "utf8"));
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  await page.route("**://fonts.gstatic.com/**", r => r.abort());
  await page.goto("file://" + path.resolve("master-base/prototype.html"), { waitUntil: "load" });
  const report = [], cases = [...props.map(p => ({ mode: "single", spec: p })), { mode: "double", spec: props.slice(0, 2).join(" + ") }, { mode: "triple", spec: props.slice(0, 3).join(" + ") }];
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i], frames = [];
    for (const fIdx of [12, 48, 84]) {
      const buf = await page.evaluate(({ spec, fIdx, reg }) => {
        window.initEpisode({ episodeNum: "AUDIT", episodeTitle: "Vision", voDurationSec: 5.0, script: `[POSE: bungkuk_lelah] [SHOT: medium_follow] [PROP: ${spec}] [BG: warm_cream]\\n"audit prop"`, srt: "1\\n00:00:00,000 --> 00:00:05,000\\naudit prop\\n", assetsRegistry: reg });
        window.renderFrameAt(fIdx, 30);
        return document.getElementById("stage").toDataURL("image/png");
      }, { spec: c.spec, fIdx, reg });
      const pngPath = path.join(outDir, `case_${i}_${c.mode}_f${fIdx}.png`);
      fs.writeFileSync(pngPath, Buffer.from(buf.split(",")[1], "base64"));
      frames.push(pngPath);
    }
    report.push({ mode: c.mode, spec: c.spec, frames, animDelta: !fs.readFileSync(frames[0]).equals(fs.readFileSync(frames[2])) });
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, "pixel_gate.json"), JSON.stringify(report, null, 2));
})();
""", encoding="utf-8")
    subprocess.run(["node", str(node_js), json.dumps(props_list), str(out_dir)], check=True)
    return json.loads((out_dir / "pixel_gate.json").read_text(encoding="utf-8"))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=8)
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    all_p = extract_catalog_props()
    target = all_p if args.all else all_p[:max(3, args.sample)]
    out_dir = pathlib.Path("workspace/vision_audit")
    cases = render_audit_sheets(target, out_dir)
    failed = [c for c in cases if not c["animDelta"]]
    summary = {"checked": len(cases), "failed_animation": len(failed)}
    (out_dir / "vision_report.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))
    if failed: sys.exit(1)

if __name__ == "__main__": main()

```

## scripts/fix_limbs_and_verify.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

GUARD_ACTIVE=0
STEP_NAME="inisialisasi"
BASE_COMMIT=""
PRE_UNTRACKED_FILE=""

cleanup_tmp() {
  if [[ -n "${PRE_UNTRACKED_FILE:-}" && -f "$PRE_UNTRACKED_FILE" ]]; then
    rm -f "$PRE_UNTRACKED_FILE"
  fi
}

on_error() {
  local line_no="$1"
  local exit_code="$2"
  echo ""
  echo "============================================================"
  echo "❌ [ERROR] Kegagalan pada tahap: ${STEP_NAME}"
  echo "   Baris skrip: ${line_no} | Exit code: ${exit_code}"
  if [[ "$GUARD_ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "$PRE_UNTRACKED_FILE" && -f "$PRE_UNTRACKED_FILE" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED_FILE"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
  echo "============================================================"
  cleanup_tmp
  exit "$exit_code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup_tmp' EXIT

confirm_prompt() {
  local prompt_msg="$1"
  local ans=""
  read -r -p "$prompt_msg [y/N]: " ans
  [[ "$ans" =~ ^[Yy]$ ]]
}

PRE_UNTRACKED_FILE="$(mktemp)"
git ls-files --others --exclude-standard > "$PRE_UNTRACKED_FILE"

STEP_NAME="1. Sinkronisasi branch main dengan origin/main"
echo "=== [${STEP_NAME}] ==="
git fetch origin
git pull --rebase origin main
BASE_COMMIT="$(git rev-parse HEAD)"
GUARD_ACTIVE=1
echo "[OK] Posisi HEAD: $(git log -1 --oneline)"

STEP_NAME="2. Perbaiki variabel 'ph' & 'by' di MB.drawLimbs (master-base/js/character.js)"
echo ""
echo "=== [${STEP_NAME}] ==="
python3 - << 'PY_FIX_PH'
import pathlib, re, sys

p = pathlib.Path("master-base/js/character.js")
if not p.is_file():
    print("[ERR] master-base/js/character.js tidak ditemukan.", file=sys.stderr)
    sys.exit(1)

src = p.read_text(encoding="utf-8")
m = re.search(r"MB\.drawLimbs\s*=\s*(?:function\s*)?\([^)]*\)\s*(?:=>)?\s*\{", src)
if not m:
    print("[ERR] Definisi MB.drawLimbs tidak ditemukan di master-base/js/character.js.", file=sys.stderr)
    sys.exit(1)

body_slice = src[m.end():m.end() + 2400]
injects = []
if not re.search(r"\b(?:const|let|var)\s+by\b", body_slice):
    injects.append("  const by = -(Number(bh) || 230) / 2;")
if not re.search(r"\b(?:const|let|var)\s+ph\b", body_slice):
    injects.append("  const ph = Number(phase) || 0;")

if injects:
    insert_at = m.end()
    src = src[:insert_at] + "\n" + "\n".join(injects) + src[insert_at:]
    p.write_text(src, encoding="utf-8")
    print("[FIXED] Variabel lokal ditambahkan di MB.drawLimbs:", ", ".join(x.strip() for x in injects))
else:
    print("[OK] Variabel 'by' dan 'ph' sudah terdefinisi di MB.drawLimbs.")
PY_FIX_PH

STEP_NAME="3. Uji Simulasi Render Runtime Seluruh Adegan Ep. 020 & Katalog Aset (Node VM)"
echo ""
echo "=== [${STEP_NAME}] ==="
node - << 'JS_SIM_TEST'
const fs = require("fs");
const vm = require("vm");

function createNoopCtx() {
  const fn = () => {};
  return new Proxy({
    canvas: { width: 540, height: 960 },
    measureText: (txt) => ({ width: String(txt || "").length * 10 })
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return fn;
    },
    set(target, prop, val) {
      target[prop] = val;
      return true;
    }
  });
}

const mockCtx = createNoopCtx();
const mockElements = {
  stage: {
    width: 540,
    height: 960,
    style: {},
    getContext: () => mockCtx
  },
  headerTitle: { textContent: "" },
  previewControls: { style: {} }
};

const win = {
  __MASTERBASE_HEADLESS__: true,
  MB: {}
};

const sandbox = {
  window: win,
  MB: win.MB,
  document: {
    getElementById: (id) => mockElements[id] || null,
    body: { style: {} },
    fonts: { ready: Promise.resolve(), check: () => true }
  },
  console,
  Math,
  Number,
  String,
  Boolean,
  Array,
  Object,
  Map,
  Set,
  RegExp,
  JSON,
  Date,
  setInterval: () => 0,
  clearInterval: () => {}
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const jsFile of [
  "master-base/js/parser.js",
  "master-base/js/character.js",
  "master-base/js/stage.js",
  "master-base/js/core.js"
]) {
  const code = fs.readFileSync(jsFile, "utf8");
  vm.runInContext(code, sandbox, { filename: jsFile });
}

const registry = JSON.parse(fs.readFileSync("master-base/assets_library.json", "utf8"));
const ep20Script = fs.existsSync("episodes/ep020/script.md")
  ? fs.readFileSync("episodes/ep020/script.md", "utf8")
  : '[POSE: melambai_pede] [EXPR: confident] [SHOT: medium] [PROP: parkiran_lambaian] [BG: parkiran_sore]\n"lihat orang melambai di parkiran"';

const ep20Srt = [
  "1\n00:00:00,200 --> 00:00:02,500\nlihat orang melambai di parkiran",
  "2\n00:00:02,600 --> 00:00:05,000\nternyata dia dadah ke belakangku",
  "3\n00:00:05,100 --> 00:00:07,500\ntangan sudah terlanjur di atas",
  "4\n00:00:07,600 --> 00:00:10,000\npura pura benerin helm",
  "5\n00:00:10,100 --> 00:00:12,500\nkepikiran sampai tengah malam",
  "6\n00:00:12,600 --> 00:00:15,000\nsidang tanpa pengacara",
  "7\n00:00:15,100 --> 00:00:17,500\nbaterai sosial habis total",
  "8\n00:00:17,600 --> 00:00:19,800\nku anggap lagi ngusir nyamuk"
].join("\n\n");

const initRes = win.initEpisode({
  episodeNum: "020",
  episodeTitle: "Dadah Salah Alamat",
  voDurationSec: 20.0,
  script: ep20Script,
  srt: ep20Srt,
  words: [
    { word: "lihat", start: 0.2, end: 0.6 },
    { word: "orang", start: 0.6, end: 1.0 }
  ],
  audioEnvelope: Array.from({ length: 600 }, (_, i) => ({ open: i % 10 < 5 ? 0.5 : 0.0, shape: i % 10 < 5 ? "openA" : "closed" })),
  subtitleMode: "word_pill",
  assetsRegistry: registry
});

if (!initRes.ok) {
  console.error("[ERR] initEpisode Ep. 020 gagal validasi:", initRes.errors);
  process.exit(1);
}

// Render semua segmen Ep. 020 (uji semua armPose, expr, prop, bg, dan camera)
for (let f = 0; f < 600; f += 15) {
  win.renderFrameAt(f, 30);
}

// Uji juga seluruh pose & prop yang terdaftar di assets_library.json
const allPoses = Object.keys(registry.poses || {});
const allProps = Object.keys(registry.props || {});
const maxLen = Math.max(allPoses.length, allProps.length);
const catalogLines = [];
for (let i = 0; i < maxLen; i++) {
  const ps = allPoses[i % allPoses.length];
  const pr = allProps[i % allProps.length];
  catalogLines.push(`[POSE: ${ps}] [EXPR: shocked] [SHOT: medium] [PROP: ${pr}] [BG: parkiran_sore]\n"baris uji katalog ${i + 1}"`);
}
const catalogSrt = catalogLines.map((_, idx) => {
  const s = idx * 1.0 + 0.1;
  const e = idx * 1.0 + 0.9;
  const fmt = (sec) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, "0");
    const ss = String(Math.floor(sec % 60)).padStart(2, "0");
    const ms = String(Math.round((sec % 1) * 1000)).padStart(3, "0");
    return `00:${mm}:${ss},${ms}`;
  };
  return `${idx + 1}\n${fmt(s)} --> ${fmt(e)}\nbaris uji katalog ${idx + 1}`;
}).join("\n\n");

win.initEpisode({
  episodeNum: "999",
  episodeTitle: "Catalog Smoke Test",
  voDurationSec: maxLen + 1,
  script: catalogLines.join("\n\n"),
  srt: catalogSrt,
  words: [],
  audioEnvelope: [],
  subtitleMode: "word_pill",
  assetsRegistry: registry
});
for (let f = 0; f < (maxLen + 1) * 30; f += 15) {
  win.renderFrameAt(f, 30);
}

console.log(`[OK] Runtime Smoke Test lulus 100% (${allPoses.length} pose, ${allProps.length} prop, seluruh adegan Ep. 020 bebas ReferenceError).`);
JS_SIM_TEST

STEP_NAME="4. Uji Preflight Lokal (scripts/preflight.sh)"
echo ""
echo "=== [${STEP_NAME}] ==="
bash scripts/preflight.sh

STEP_NAME="5. Commit & Push ke origin/main"
echo ""
echo "=== [${STEP_NAME}] ==="
git status -s
if confirm_prompt "Simpan perbaikan 'ph' di MB.drawLimbs & skrip uji ke origin/main?"; then
  git add master-base/js/character.js scripts/fix_limbs_and_verify.sh
  if ! git diff --cached --quiet; then
    git commit -m "fix(character): define ph in MB.drawLimbs and add runtime smoke test"
    git push origin main
    BASE_COMMIT="$(git rev-parse HEAD)"
    echo "✅ [OK] Perbaikan berhasil di-push ke origin/main."
  else
    echo "[INFO] Tidak ada perubahan baru untuk di-commit."
  fi
else
  echo "🔄 Membatalkan perubahan lokal ke commit ${BASE_COMMIT:0:7}..."
  git reset --hard "$BASE_COMMIT" >/dev/null
  rm -f scripts/fix_limbs_and_verify.sh
fi

GUARD_ACTIVE=0
echo ""
echo "✅ [SELESAI] Seluruh pengecekan & perbaikan selesai tanpa error."

```

## scripts/github_bot.py

```
import os, re, json, subprocess, urllib.request
from pathlib import Path

TOKEN = os.environ["GITHUB_TOKEN"]
REPO = os.environ["GITHUB_REPOSITORY"]
EVENT = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
OUT_FILE = os.environ.get("GITHUB_OUTPUT", "")

def gh_api(path, data=None, method=None):
    url = path if path.startswith("http") else f"https://api.github.com/repos/{REPO}{path}"
    headers = {"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json", "User-Agent": "gh-studio-bot"}
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, method=method or ("POST" if body else "GET"), headers=headers)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))

def save_to_state(rel_path, content_bytes, msg):
    subprocess.run(["git", "fetch", "origin", "state"], check=True)
    if not Path("/tmp/state-tree").exists():
        subprocess.run(["git", "worktree", "add", "/tmp/state-tree", "origin/state"], check=True)
    target = Path("/tmp/state-tree") / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content_bytes)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.name", "battery1persen-bot"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "config", "user.email", "bot@users.noreply.github.com"], check=True)
    subprocess.run(["git", "-C", "/tmp/state-tree", "add", "."], check=True)
    diff = subprocess.run(["git", "-C", "/tmp/state-tree", "diff", "--cached", "--quiet"])
    if diff.returncode != 0:
        subprocess.run(["git", "-C", "/tmp/state-tree", "commit", "-m", msg], check=True)
        subprocess.run(["git", "-C", "/tmp/state-tree", "push", "origin", "HEAD:state"], check=True)

def download_attachment(url):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN}", "User-Agent": "gh-studio-bot"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

def set_output(should_produce=False, ep="", topic=""):
    if OUT_FILE:
        with open(OUT_FILE, "a", encoding="utf-8") as f:
            f.write(f"should_produce={'true' if should_produce else 'false'}\n")
            f.write(f"episode_id={ep}\n")
            f.write(f"topic={topic}\n")

def main():
    item = EVENT.get("comment") or EVENT.get("issue") or {}
    issue = EVENT.get("issue") or {}
    if item.get("user", {}).get("type") == "Bot":
        return set_output(False)
    if item.get("author_association") not in {"OWNER", "COLLABORATOR", "MEMBER"}:
        return set_output(False)

    issue_num = issue.get("number")
    body = (item.get("body") or "").strip()
    reply = lambda txt: gh_api(f"/issues/{issue_num}/comments", {"body": txt}) if issue_num else None

    if re.match(r"^/status\b", body, re.I):
        runs = gh_api("/actions/runs?per_page=5").get("workflow_runs", [])
        lines = ["### Status 5 Run Terakhir"] + [f"- **{r['name']}** (#{r['run_number']}): `{r['conclusion'] or r['status']}`" for r in runs]
        reply("\n".join(lines))
        return set_output(False)

    m_prod = re.search(r"(?:^|\r?\n)\s*/produksi(?:@\w+)?\s+(\d+)(?:\s*\|\s*topik:\s*([^\r\n]+))?", body, re.M | re.I)
    if m_prod:
        ep = m_prod.group(1).zfill(3)
        raw_top = (m_prod.group(2) or "").strip()
        if not raw_top:
            lines = [l.strip() for l in body.splitlines()[1:] if l.strip() and not l.strip().startswith("http")]
            raw_top = lines[0][:120] if lines else f"Episode {ep}"
        topic = raw_top
        reply(f"🚀 **Ep. #{ep}** diproses oleh GitHub Bot (`{topic}`). Video MP4 akan dikirim ke Telegram setelah selesai.")
        return set_output(True, ep, topic)

    att_urls = re.findall(r"https://github\.com/[^\s\)\"']+", body)

    m_nas = re.match(r"^/naskah\s+(\d+)(?:\s*\n([\s\S]+))?$", body, re.I)
    if m_nas:
        ep = m_nas.group(1).zfill(3)
        raw = download_attachment(att_urls[0]) if att_urls else (m_nas.group(2) or "").strip().encode("utf-8")
        if not raw:
            reply("❌ Sertakan isi naskah di bawah `/naskah 018` atau lampirkan file `.md`.")
            return set_output(False)
        save_to_state(f"episodes/ep{ep}/input_script.md", raw, f"state(ep{ep}): script via github issue")
        reply(f"📝 Naskah **Ep. #{ep}** tersimpan di `state`. Memulai produksi & kirim hasil ke Telegram...")
        return set_output(True, ep, "")

    m_vo = re.match(r"^/vo\s+(\d+)", body, re.I)
    if m_vo and att_urls:
        ep = m_vo.group(1).zfill(3)
        save_to_state(f"episodes/ep{ep}/input_vo.bin", download_attachment(att_urls[0]), f"state(ep{ep}): vo via github issue")
        reply(f"🎙️ Audio VO **Ep. #{ep}** tersimpan di `state`. Memulai sinkronisasi & render ke Telegram...")
        return set_output(True, ep, "")

    set_output(False)

if __name__ == "__main__":
    main()

```

## scripts/preflight.sh

```
#!/usr/bin/env bash
set -e
echo "[1/3] Cek JSON..."
python -m json.tool master-base/assets_library.json > /dev/null
echo "[2/3] Cek Sintaks Python..."
find pipeline scripts -name "*.py" -exec python -m py_compile {} +
echo "[3/3] Cek Sintaks JavaScript..."
find master-base pipeline -maxdepth 3 -name "*.js" -not -path "*/node_modules/*" -exec node --check {} +
echo "[PASS] Semua modul valid & siap push!"

```

## scripts/run_ep020_stages.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

STAGE_ACTIVE=0
STAGE_NUM=0
STAGE_TITLE=""
BASE_COMMIT=""
PRE_UNTRACKED_FILE=""

cleanup_tmp() {
  if [[ -n "${PRE_UNTRACKED_FILE:-}" && -f "$PRE_UNTRACKED_FILE" ]]; then
    rm -f "$PRE_UNTRACKED_FILE"
  fi
}

on_error() {
  local line_no="$1"
  local exit_code="$2"
  echo ""
  echo "============================================================"
  echo "❌ [ERROR] Kegagalan terdeteksi pada Tahap ${STAGE_NUM}: ${STAGE_TITLE}"
  echo "   Baris skrip: ${line_no} | Exit code: ${exit_code}"
  if [[ "$STAGE_ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "$PRE_UNTRACKED_FILE" && -f "$PRE_UNTRACKED_FILE" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED_FILE"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
  echo "============================================================"
  cleanup_tmp
  exit "$exit_code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup_tmp' EXIT

confirm_prompt() {
  local prompt_msg="$1"
  local ans=""
  read -r -p "$prompt_msg [y/N]: " ans
  [[ "$ans" =~ ^[Yy]$ ]]
}

ensure_clean_main() {
  local branch
  branch="$(git rev-parse --abbrev-ref HEAD)"
  if [[ "$branch" != "main" ]]; then
    echo "⚠️  Branch aktif saat ini adalah '$branch' (bukan 'main')."
    if confirm_prompt "Pindah ke branch 'main' sekarang?"; then
      git checkout main
    else
      echo "🛑 Dibatalkan oleh pengguna."
      exit 0
    fi
  fi
  git fetch origin
  git pull --rebase origin main
}

begin_stage() {
  STAGE_NUM="$1"
  STAGE_TITLE="$2"
  echo ""
  echo "------------------------------------------------------------"
  echo "▶️  TAHAP ${STAGE_NUM}/7 — ${STAGE_TITLE}"
  echo "------------------------------------------------------------"
  if ! confirm_prompt "Mulai eksekusi Tahap ${STAGE_NUM} (${STAGE_TITLE})?"; then
    echo "⏸️  Tahap ${STAGE_NUM} ditunda atas permintaan Anda. Tidak ada file diubah."
    exit 0
  fi
  BASE_COMMIT="$(git rev-parse HEAD)"
  PRE_UNTRACKED_FILE="$(mktemp)"
  git ls-files --others --exclude-standard > "$PRE_UNTRACKED_FILE"
  STAGE_ACTIVE=1
}

finish_stage() {
  local commit_msg="$1"
  echo "🔍 Menjalankan Uji Lapis 1 (scripts/preflight.sh)..."
  bash scripts/preflight.sh

  STAGE_ACTIVE=0
  echo ""
  echo "📋 Ringkasan perubahan Tahap ${STAGE_NUM}:"
  git status -s
  git diff --stat

  if [[ -z "$(git status --porcelain)" ]]; then
    echo "ℹ️  Tidak ada perubahan file baru pada Tahap ${STAGE_NUM}."
    cleanup_tmp
    return 0
  fi

  if confirm_prompt "Commit & push Tahap ${STAGE_NUM} ke origin/main?"; then
    STAGE_ACTIVE=1
    git add -A
    git commit -m "$commit_msg"
    git push origin main
    STAGE_ACTIVE=0
    echo "✅ Tahap ${STAGE_NUM} berhasil di-push ke origin/main."
  else
    if confirm_prompt "Batalkan (rollback) perubahan lokal Tahap ${STAGE_NUM} sekarang?"; then
      git reset --hard "$BASE_COMMIT" >/dev/null
      echo "🔄 Perubahan lokal Tahap ${STAGE_NUM} dibatalkan."
    else
      echo "📌 Perubahan lokal Tahap ${STAGE_NUM} disimpan belum ter-commit."
    fi
  fi
  cleanup_tmp
}

ask_advance() {
  local next_num="$1"
  local next_title="$2"
  echo ""
  if ! confirm_prompt "Lanjut ke Tahap ${next_num} (${next_title})?"; then
    echo "⏸️  Berhenti setelah Tahap ${STAGE_NUM}. Untuk lanjut nanti jalankan:"
    echo "    bash scripts/run_ep020_stages.sh ${next_num}"
    exit 0
  fi
}

# ============================================================
# TAHAP 1: Bug Registry, Alias Shot/Pose, & Koneksi EXPR/EMOTION
# ============================================================
run_stage_1() {
  begin_stage 1 "Bug Registry, Alias Shot/Pose, & Koneksi EXPR/EMOTION"

  python3 - << 'PY'
import json, pathlib, re, sys

# 1A. Perbaiki master-base/assets_library.json (shot keys & pose meleleh_lantai)
reg_path = pathlib.Path("master-base/assets_library.json")
if not reg_path.is_file():
    print("[ERR] master-base/assets_library.json tidak ditemukan", file=sys.stderr)
    sys.exit(1)

reg = json.loads(reg_path.read_text(encoding="utf-8"))
if "shots" not in reg or "poses" not in reg:
    print("[ERR] Struktur 'shots' atau 'poses' tidak ditemukan di assets_library.json", file=sys.stderr)
    sys.exit(1)

shot_map = {
    "medium": ("medium_follow", {"zoom": 1.0, "offsetX": 0, "offsetY": 0, "tiltDeg": 0}),
    "closeup_face": ("closeup_deadpan", {"zoom": 1.45, "offsetX": 0, "offsetY": -140, "tiltDeg": 0}),
    "low_floor": ("low_floor_melt", {"zoom": 1.25, "offsetX": 0, "offsetY": 160, "tiltDeg": 0}),
    "dolly_tilt": ("overthink_dutch", {"zoom": 1.2, "offsetX": 0, "offsetY": -40, "tiltDeg": -4}),
}
for target_key, (source_key, fallback_val) in shot_map.items():
    if target_key not in reg["shots"]:
        base_obj = reg["shots"].get(source_key, fallback_val)
        reg["shots"][target_key] = dict(base_obj) if isinstance(base_obj, dict) else fallback_val

pose_fallbacks = {
    "meleleh_lantai": reg["poses"].get("ngesot_malas", reg["poses"].get("tepar_kasur", {})),
    "babu_pasrah": reg["poses"].get("bungkuk_lelah", {}),
    "duduk_makan": reg["poses"].get("duduk_santai", {}),
    "duduk_warung": reg["poses"].get("duduk_santai", {}),
}
for p_key, p_tmpl in pose_fallbacks.items():
    if p_key not in reg["poses"] and isinstance(p_tmpl, dict) and p_tmpl:
        reg["poses"][p_key] = dict(p_tmpl)

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json diperbarui (shots & poses kompatibel).")

# 1B. Perbaiki pipeline/1_generate_script_vo.py (pisahkan meleleh_lantai & tambah EXPR/EMOTION)
gen_path = pathlib.Path("pipeline/1_generate_script_vo.py")
if not gen_path.is_file():
    print("[ERR] pipeline/1_generate_script_vo.py tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = gen_path.read_text(encoding="utf-8")
required_symbols = ["VALID_POSES", "POSE_ALIASES", "VALID_EXPRS", "normalize_external_script"]
for sym in required_symbols:
    if sym not in src:
        print(f"[ERR] Simbol '{sym}' tidak ditemukan di 1_generate_script_vo.py", file=sys.stderr)
        sys.exit(1)

# Tambahkan meleleh_lantai ke VALID_POSES jika belum ada
if '"meleleh_lantai"' not in src.split("POSE_ALIASES")[0]:
    src = src.replace('"tepar_kasur",', '"tepar_kasur",\n    "meleleh_lantai",', 1)

# Hapus pengalihan meleleh_lantai -> tepar_kasur di POSE_ALIASES
src = re.sub(r'^\s*"meleleh_lantai"\s*:\s*"tepar_kasur"\s*,?\s*\n', '', src, flags=re.MULTILINE)

# Tambahkan embarrassed & confident ke VALID_EXPRS
for ex in ("embarrassed", "confident"):
    if f'"{ex}"' not in src:
        src = src.replace('"sleepy_heavy"', f'"sleepy_heavy", "{ex}"', 1)

# Hubungkan EMOTION ke EXPR di normalize_external_script
emotion_hook = '''            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""
            elif "EMOTION" in tags:
                emo_map = {"malu": "embarrassed", "percaya_diri": "confident", "kaget": "shocked", "sedih": "sad", "panik": "panic", "datar": "deadpan"}
                mapped_emo = emo_map.get(tags["EMOTION"], tags["EMOTION"])
                cur_expr = mapped_emo if mapped_emo in VALID_EXPRS else ""'''

target_expr_block = '''            if "EXPR" in tags:
                cur_expr = tags["EXPR"] if tags["EXPR"] in VALID_EXPRS else ""'''

if target_expr_block in src and 'elif "EMOTION" in tags:' not in src:
    src = src.replace(target_expr_block, emotion_hook, 1)

gen_path.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py diperbarui (meleleh_lantai terpisah & EMOTION->EXPR aktif).")

# 1C. Audit lokal parser.js & core.js untuk menyiapkan patch JS presisi di Tahap 2
for js_file in ("master-base/js/parser.js", "master-base/js/core.js"):
    p = pathlib.Path(js_file)
    if p.is_file():
        funcs = re.findall(r'(?:function\s+\w+|MB\.\w+\s*=)', p.read_text(encoding="utf-8"))
        print(f"[AUDIT] {js_file}: ditemukan simbol {funcs}")
PY

  finish_stage "fix(registry): align shot keys, separate meleleh_lantai, and map EMOTION to EXPR (Tahap 1)"
}

# ============================================================
# TAHAP 2 - 7: Modular Hook + Uji Berjenjang + Konfirmasi
# ============================================================
run_modular_stage() {
  local num="$1"
  local title="$2"
  local commit_msg="$3"
  local hook_script="scripts/stages/stage_${num}.sh"

  begin_stage "$num" "$title"
  if [[ -f "$hook_script" ]]; then
    bash "$hook_script"
    finish_stage "$commit_msg"
  else
    STAGE_ACTIVE=0
    cleanup_tmp
    echo "ℹ️  Modul detail '${hook_script}' belum diisi."
    echo "    Silakan konfirmasi pembuatan kode Tahap ${num} (${title}) terlebih dahulu."
    exit 0
  fi
}

# ============================================================
# ENTRYPOINT & CLI
# ============================================================
if [[ "${1:-}" == "--undo" ]]; then
  echo "⚠️  Anda akan membatalkan commit terakhir di origin/main menggunakan git revert."
  if confirm_prompt "Jalankan 'git revert --no-edit HEAD && git push origin main'?"; then
    git revert --no-edit HEAD
    git push origin main
    echo "✅ Commit terakhir berhasil di-revert."
  else
    echo "🛑 Undo dibatalkan."
  fi
  exit 0
fi

START_STAGE="${1:-1}"
ensure_clean_main

if [[ "$START_STAGE" -le 1 ]]; then
  run_stage_1
  ask_advance 2 "Sinkronisasi Directive Waktu Dialog & Mode word_pill"
fi

if [[ "$START_STAGE" -le 2 ]]; then
  run_modular_stage 2 "Sinkronisasi Directive Waktu Dialog & Mode word_pill" "feat(sync): time-based visual cues and word_pill highlight (Tahap 2)"
  ask_advance 3 "Animasi Pose & Gerakan Karakter Episode 020"
fi

if [[ "$START_STAGE" -le 3 ]]; then
  run_modular_stage 3 "Animasi Pose & Gerakan Karakter Episode 020" "feat(char): add Ep.020 wave, freeze, helmet-touch, and slump animations (Tahap 3)"
  ask_advance 4 "Aset Kanvas Parkiran, Helm, Siluet Orang Kedua, & Komentar Melayang"
fi

if [[ "$START_STAGE" -le 4 ]]; then
  run_modular_stage 4 "Aset Kanvas Parkiran, Helm, Siluet Orang Kedua, & Komentar Melayang" "feat(stage): add parking lot bg, helmet, second silhouette, and floating comments (Tahap 4)"
  ask_advance 5 "Naskah Final Episode 020 (4 Segmen, 8 Dialog, 18-28s) & VO Riko"
fi

if [[ "$START_STAGE" -le 5 ]]; then
  run_modular_stage 5 "Naskah Final Episode 020 (4 Segmen, 8 Dialog, 18-28s) & VO Riko" "feat(ep020): add finalized 4-segment script and VO metadata (Tahap 5)"
  ask_advance 6 "Uji Preflight, Golden Test Parity (<0.5%), & Render Preview"
fi

if [[ "$START_STAGE" -le 6 ]]; then
  run_modular_stage 6 "Uji Preflight, Golden Test Parity (<0.5%), & Render Preview" "test(ep020): verify preflight, golden parity, and preview render (Tahap 6)"
  ask_advance 7 "Render Final Full (1080x1920 30fps) & Checklist Validasi TikTok"
fi

if [[ "$START_STAGE" -le 7 ]]; then
  run_modular_stage 7 "Render Final Full (1080x1920 30fps) & Checklist Validasi TikTok" "release(ep020): finalize full render and TikTok validation checklist (Tahap 7)"
fi

echo ""
echo "🎉 Seluruh rangkaian tahap selesai dengan aman!"

```

## scripts/run_fix_by.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

ACTIVE=0
BASE_COMMIT=""
PRE_UNTRACKED=""

cleanup() {
  [[ -n "${PRE_UNTRACKED:-}" && -f "$PRE_UNTRACKED" ]] && rm -f "$PRE_UNTRACKED"
}

on_error() {
  local line_no="$1"
  local code="$2"
  echo ""
  echo "❌ [ERROR] Gagal pada baris ${line_no} (exit code ${code})."
  if [[ "$ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "${PRE_UNTRACKED:-}" && -f "$PRE_UNTRACKED" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali ke ${BASE_COMMIT:0:7}."
  fi
  cleanup
  exit "$code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup' EXIT

git fetch origin
git pull --rebase origin main

BASE_COMMIT="$(git rev-parse HEAD)"
PRE_UNTRACKED="$(mktemp)"
git ls-files --others --exclude-standard > "$PRE_UNTRACKED"
ACTIVE=1

python3 - << 'PY'
import pathlib, re, sys

p = pathlib.Path("master-base/js/character.js")
if not p.is_file():
    print("[ERR] master-base/js/character.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = p.read_text(encoding="utf-8")
m = re.search(r"MB\.drawLimbs\s*=\s*(?:function\s*\(([^)]*)\)\s*\{|\(([^)]*)\)\s*=>\s*\{)", src)
if not m:
    print("[ERR] Blok MB.drawLimbs tidak ditemukan di master-base/js/character.js", file=sys.stderr)
    sys.exit(1)

body_start = m.end()
depth = 1
idx = body_start
while idx < len(src) and depth > 0:
    ch = src[idx]
    if ch == "{":
        depth += 1
    elif ch == "}":
        depth -= 1
    idx += 1

if depth != 0:
    print("[ERR] Kurung kurawal MB.drawLimbs tidak seimbang", file=sys.stderr)
    sys.exit(1)

func_body = src[body_start:idx - 1]
if re.search(r"\bby\b", func_body) and not re.search(r"\b(const|let|var)\s+by\b", func_body):
    decl = "\n  const by = -(Number(bh) || 230) / 2;"
    new_func_body = decl + func_body
    src = src[:body_start] + new_func_body + src[idx - 1:]
    p.write_text(src, encoding="utf-8")
    print("[OK] Variabel 'by' ditambahkan di awal MB.drawLimbs (master-base/js/character.js).")
elif re.search(r"\b(const|let|var)\s+by\b", func_body):
    print("[INFO] Variabel 'by' sudah terdefinisi di MB.drawLimbs.")
else:
    print("[ERR] Referensi 'by' tidak terdeteksi di dalam MB.drawLimbs", file=sys.stderr)
    sys.exit(1)
PY

bash scripts/preflight.sh
git status -s

read -r -p "Commit & push perbaikan 'by' di MB.drawLimbs ke origin/main? [y/N]: " ans
if [[ "$ans" =~ ^[Yy]$ ]]; then
  git add master-base/js/character.js
  git commit -m "fix(stage): define by in MB.drawLimbs to prevent ReferenceError during render"
  git push origin main
  ACTIVE=0
  echo "✅ Berhasil di-push ke origin/main."
else
  ACTIVE=0
  echo "⏸️  Dibatalkan sebelum commit/push. Perubahan lokal dibatalkan agar repo bersih."
  git reset --hard "$BASE_COMMIT" >/dev/null
fi

```

## scripts/run_fix_by_push.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

ACTIVE=0
BASE_COMMIT=""
PRE_UNTRACKED=""

cleanup() {
  [[ -n "${PRE_UNTRACKED:-}" && -f "$PRE_UNTRACKED" ]] && rm -f "$PRE_UNTRACKED"
}

rollback_to_base() {
  if [[ -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "${PRE_UNTRACKED:-}" && -f "$PRE_UNTRACKED" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
}

on_error() {
  local line_no="$1"
  local code="$2"
  echo ""
  echo "❌ [ERROR] Gagal pada baris ${line_no} (exit code ${code})."
  if [[ "$ACTIVE" -eq 1 ]]; then
    rollback_to_base
  fi
  cleanup
  exit "$code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup' EXIT

git fetch origin
git pull --rebase origin main

BASE_COMMIT="$(git rev-parse HEAD)"
PRE_UNTRACKED="$(mktemp)"
git ls-files --others --exclude-standard > "$PRE_UNTRACKED"
ACTIVE=1

python3 - << 'PY'
import pathlib, re, sys

p = pathlib.Path("master-base/js/character.js")
if not p.is_file():
    print("[ERR] master-base/js/character.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = p.read_text(encoding="utf-8")
m = re.search(r"MB\.drawLimbs\s*=\s*(?:function\s*\(([^)]*)\)\s*\{|\(([^)]*)\)\s*=>\s*\{)", src)
if not m:
    print("[ERR] Blok MB.drawLimbs tidak ditemukan di master-base/js/character.js", file=sys.stderr)
    sys.exit(1)

body_start = m.end()
depth = 1
idx = body_start
while idx < len(src) and depth > 0:
    ch = src[idx]
    if ch == "{":
        depth += 1
    elif ch == "}":
        depth -= 1
    idx += 1

if depth != 0:
    print("[ERR] Kurung kurawal MB.drawLimbs tidak seimbang", file=sys.stderr)
    sys.exit(1)

func_body = src[body_start:idx - 1]
if re.search(r"\bby\b", func_body) and not re.search(r"\b(const|let|var)\s+by\b", func_body):
    decl = "\n  const by = -(Number(bh) || 230) / 2;"
    src = src[:body_start] + decl + func_body + src[idx - 1:]
    p.write_text(src, encoding="utf-8")
    print("[OK] Variabel 'by' ditambahkan di awal MB.drawLimbs (master-base/js/character.js).")
elif re.search(r"\b(const|let|var)\s+by\b", func_body):
    print("[INFO] Variabel 'by' sudah terdefinisi di MB.drawLimbs.")
else:
    print("[ERR] Referensi 'by' tidak terdeteksi di dalam MB.drawLimbs", file=sys.stderr)
    sys.exit(1)
PY

bash scripts/preflight.sh
git status -s

read -r -p "Commit & push perbaikan 'by' di MB.drawLimbs ke origin/main? [y/N]: " ans
if [[ "$ans" =~ ^[Yy]$ ]]; then
  git add master-base/js/character.js
  git commit -m "fix(stage): define by in MB.drawLimbs to prevent ReferenceError during render"
  git push origin main
  ACTIVE=0
  echo "✅ Berhasil di-commit & di-push ke origin/main."
else
  ACTIVE=0
  echo "⏸️  Dibatalkan oleh pengguna. Menjalankan rollback ke ${BASE_COMMIT:0:7}..."
  rollback_to_base
fi

```

## scripts/run_pre_stage7_check.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

GUARD_ACTIVE=0
STEP_NAME="inisialisasi"
BASE_COMMIT=""
PRE_UNTRACKED_FILE=""

cleanup_tmp() {
  if [[ -n "${PRE_UNTRACKED_FILE:-}" && -f "$PRE_UNTRACKED_FILE" ]]; then
    rm -f "$PRE_UNTRACKED_FILE"
  fi
}

on_error() {
  local line_no="$1"
  local exit_code="$2"
  echo ""
  echo "============================================================"
  echo "❌ [ERROR] Kegagalan pada tahap: ${STEP_NAME}"
  echo "   Baris skrip: ${line_no} | Exit code: ${exit_code}"
  if [[ "$GUARD_ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    if [[ -n "$PRE_UNTRACKED_FILE" && -f "$PRE_UNTRACKED_FILE" ]]; then
      while IFS= read -r uf; do
        [[ -z "$uf" ]] && continue
        if ! grep -Fxq "$uf" "$PRE_UNTRACKED_FILE"; then
          rm -rf "$uf"
        fi
      done < <(git ls-files --others --exclude-standard)
    fi
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
  echo "============================================================"
  cleanup_tmp
  exit "$exit_code"
}

trap 'on_error $LINENO $?' ERR
trap 'cleanup_tmp' EXIT

confirm_prompt() {
  local prompt_msg="$1"
  local ans=""
  read -r -p "$prompt_msg [y/N]: " ans
  [[ "$ans" =~ ^[Yy]$ ]]
}

PRE_UNTRACKED_FILE="$(mktemp)"
git ls-files --others --exclude-standard > "$PRE_UNTRACKED_FILE"

STEP_NAME="1. Sinkronisasi branch main & state dengan origin"
echo "=== [${STEP_NAME}] ==="
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$BRANCH" != "main" ]]; then
  echo "⚠️  Branch aktif saat ini '$BRANCH' (bukan 'main')."
  confirm_prompt "Pindah ke branch 'main' sekarang?" || exit 0
  git checkout main
fi
git fetch origin
git pull --rebase origin main
BASE_COMMIT="$(git rev-parse HEAD)"
GUARD_ACTIVE=1
echo "[OK] Posisi HEAD selaras dengan origin/main: $(git log -1 --oneline)"

STEP_NAME="2. Verifikasi definisi 'by' di MB.drawLimbs (master-base/js/character.js)"
echo ""
echo "=== [${STEP_NAME}] ==="
python3 - << 'PY_CHECK_BY'
import pathlib, re, sys

p = pathlib.Path("master-base/js/character.js")
if not p.is_file():
    print("[ERR] master-base/js/character.js tidak ditemukan.", file=sys.stderr)
    sys.exit(1)

src = p.read_text(encoding="utf-8")
m = re.search(r"MB\.drawLimbs\s*=\s*(?:function\s*)?\([^)]*\)\s*(?:=>)?\s*\{", src)
if not m:
    print("[ERR] Definisi MB.drawLimbs tidak ditemukan di master-base/js/character.js.", file=sys.stderr)
    sys.exit(1)

body_slice = src[m.end():m.end() + 1800]
if re.search(r"\b(?:const|let|var)\s+by\b", body_slice):
    print("[OK] Variabel 'by' sudah terdefinisi aman di MB.drawLimbs.")
else:
    insert_at = m.end()
    src = src[:insert_at] + "\n  const by = -(Number(bh) || 230) / 2;" + src[insert_at:]
    p.write_text(src, encoding="utf-8")
    print("[FIXED] Variabel 'by' berhasil ditambahkan di awal MB.drawLimbs.")
PY_CHECK_BY

STEP_NAME="3. Uji Sintaks & Kontrak Lokal (scripts/preflight.sh)"
echo ""
echo "=== [${STEP_NAME}] ==="
bash scripts/preflight.sh

STEP_NAME="4. Commit & Push (Hanya Jika Ada Perubahan Nyata)"
echo ""
echo "=== [${STEP_NAME}] ==="
if [[ -n "$(git diff --name-only)" ]]; then
  git status -s
  if confirm_prompt "Ditemukan perubahan file. Commit & push ke origin/main?"; then
    git add master-base/js/character.js
    if ! git diff --cached --quiet; then
      git commit -m "fix(stage): define by in MB.drawLimbs to prevent ReferenceError during render"
      git push origin main
      BASE_COMMIT="$(git rev-parse HEAD)"
      echo "[OK] Perubahan berhasil di-push ke origin/main."
    fi
  else
    echo "🔄 Membatalkan perubahan lokal ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
  fi
else
  echo "[OK] Tidak ada file inti yang perlu di-commit (fix 'by' sudah aktif)."
fi

STEP_NAME="5. Audit Status & Artefak Episode 020 di Branch state"
echo ""
echo "=== [${STEP_NAME}] ==="
STATUS_JSON="$(git show origin/state:episodes/ep020/status.json 2>/dev/null || echo "")"
if [[ -z "$STATUS_JSON" ]]; then
  echo "[WARN] episodes/ep020/status.json belum ditemukan di branch state."
else
  echo "[INFO] Status Ep. 020 (branch state): ${STATUS_JSON}"
fi

STAGE_VAL="$(python3 -c 'import json, sys; print(json.loads(sys.argv[1]).get("stage", "")) if sys.argv[1] else print("")' "$STATUS_JSON")"
if [[ "$STAGE_VAL" == "preview_ready" || "$STAGE_VAL" == "completed" ]]; then
  mkdir -p workspace/episodes/ep020
  git archive origin/state "episodes/ep020" | tar -x -C workspace
  python3 - << 'PY_AUDIT_EP'
import json, pathlib, re, sys

ep_dir = pathlib.Path("workspace/episodes/ep020")
for req in ("meta.json", "subtitles.srt", "words.json"):
    if not (ep_dir / req).is_file():
        print(f"[ERR] Artefak wajib Ep. 020 belum lengkap: {req}", file=sys.stderr)
        sys.exit(1)

meta = json.loads((ep_dir / "meta.json").read_text(encoding="utf-8"))
dur = float(meta.get("voDurationSec") or meta.get("duration_sec") or 0)
srt_blocks = [b.strip() for b in re.split(r"\n\s*\n", (ep_dir / "subtitles.srt").read_text(encoding="utf-8").strip()) if b.strip()]
words = json.loads((ep_dir / "words.json").read_text(encoding="utf-8"))
w_cnt = len(words) if isinstance(words, list) else len(words.get("words", []))
print(f"[OK] Audit Preview Ep. 020 Lulus | Durasi VO: {dur:.2f}s | Layar SRT: {len(srt_blocks)} | Token ASR: {w_cnt}")
PY_AUDIT_EP
elif [[ "$STAGE_VAL" == "failed" ]]; then
  ERR_DETAIL="$(git show origin/state:episodes/ep020/error_detail.txt 2>/dev/null || echo "Tidak ada error_detail.txt")"
  echo "⚠️  [PERHATIAN] Run Ep. 020 terakhir berstatus 'failed':"
  echo "$ERR_DETAIL"
elif [[ "$STAGE_VAL" == "waiting_vo" ]]; then
  echo "⏳ [INFO] Ep. 020 masih berstatus 'waiting_vo' (menunggu unggahan vo.wav di Telegram)."
fi

GUARD_ACTIVE=0
echo ""
echo "✅ [SELESAI] Pengecekan pra-Tahap 7 selesai tanpa error."

```

## scripts/run_with_rollback.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

if [[ $# -lt 1 ]]; then
  echo "Pakai: bash scripts/run_with_rollback.sh \"<perintah atau path skrip>\""
  exit 1
fi

CMD_TO_RUN="$*"
BASE_COMMIT="$(git rev-parse HEAD)"
PRE_UNTRACKED="$(mktemp)"
git ls-files --others --exclude-standard > "$PRE_UNTRACKED"
ACTIVE=1

cleanup() {
  rm -f "$PRE_UNTRACKED"
}

rollback() {
  local line_no="$1"
  local code="$2"
  echo ""
  echo "❌ [ERROR] Gagal pada baris ${line_no} (exit code ${code})."
  if [[ "$ACTIVE" -eq 1 && -n "$BASE_COMMIT" ]]; then
    echo "🔄 Menjalankan ROLLBACK OTOMATIS ke commit ${BASE_COMMIT:0:7}..."
    git reset --hard "$BASE_COMMIT" >/dev/null
    while IFS= read -r uf; do
      [[ -z "$uf" ]] && continue
      if ! grep -Fxq "$uf" "$PRE_UNTRACKED"; then
        rm -rf "$uf"
      fi
    done < <(git ls-files --others --exclude-standard)
    echo "✅ [ROLLBACK SELESAI] Repositori kembali bersih di commit ${BASE_COMMIT:0:7}."
  fi
  cleanup
  exit "$code"
}

trap 'rollback $LINENO $?' ERR
trap 'cleanup' EXIT

echo "▶️  Menjalankan: $CMD_TO_RUN"
eval "$CMD_TO_RUN"
ACTIVE=0
echo "✅ Selesai tanpa error."

```

## scripts/stages/stage_2.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

# 2A. Tambahkan kamus preset 'exprs' ke master-base/assets_library.json (tanpa mengubah poses lama)
python3 - << 'PY_2A'
import json, pathlib

reg_path = pathlib.Path("master-base/assets_library.json")
reg = json.loads(reg_path.read_text(encoding="utf-8"))

expr_presets = {
    "neutral": {},
    "confident": {"lidDrop": 0.42, "pupilR": 4.8, "eyeLookX": 1.0, "eyeLookY": 0.5, "earDroop": 0.05, "smile": 0.72, "browMode": "raised"},
    "embarrassed": {"lidDrop": 0.68, "pupilR": 5.2, "eyeLookX": -3.2, "eyeLookY": 3.4, "earDroop": 0.58, "smile": 0.18, "browMode": "sad_tilt"},
    "shocked": {"lidDrop": 0.22, "pupilR": 5.5, "eyeLookX": 0.0, "eyeLookY": 0.0, "earDroop": 0.0, "smile": 0.05, "browMode": "raised"},
    "deadpan": {"lidDrop": 0.78, "pupilR": 4.3, "eyeLookX": 0.0, "eyeLookY": 2.2, "earDroop": 0.35, "smile": 0.12, "browMode": "flat"},
    "smug": {"lidDrop": 0.52, "pupilR": 4.6, "eyeLookX": 2.0, "eyeLookY": 1.0, "earDroop": 0.10, "smile": 0.68, "browMode": "curious"},
    "sad": {"lidDrop": 0.82, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 3.5, "earDroop": 0.62, "smile": 0.10, "browMode": "sad_tilt"},
    "panic": {"lidDrop": 0.28, "pupilR": 5.4, "eyeLookX": -2.0, "eyeLookY": 1.5, "earDroop": 0.12, "smile": 0.05, "browMode": "furrowed"},
    "sleepy_heavy": {"lidDrop": 0.88, "pupilR": 4.2, "eyeLookX": 0.0, "eyeLookY": 3.8, "earDroop": 0.55, "smile": 0.20, "browMode": "sleepy"},
}

reg.setdefault("exprs", {})
for k, v in expr_presets.items():
    reg["exprs"].setdefault(k, v)

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json: kamus preset 'exprs' siap.")
PY_2A

# 2B. Perbarui master-base/js/parser.js (parse EXPR/EMOTION + alignCuesToDirs berbasis waktu & teks dialog)
cat << 'PARSER_EOF' > master-base/js/parser.js
window.MB = window.MB || {};

MB.BG_PALETTES = {
  warm_cream: [245, 224, 152],
  warm_gold: [247, 220, 111],
  lavender_night: [212, 198, 228],
  soft_mint: [186, 224, 202],
  peach_afternoon: [242, 204, 165],
  sage_morning: [212, 228, 188]
};

MB.DEFAULT_REGISTRY = {
  poses: {
    bungkuk_lelah: { yOffset: 13, tilt: 0.075, slouchH: 20, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.08, wingDroop: 0.44, lidDrop: 0.80, pupilR: 4.4, eyeLookX: 0, eyeLookY: 3.0, earDroop: 0.48, smile: 0.28, browMode: "empathetic", armPose: "heavy_droop", legPose: "stand", tailPose: "drag_ground", nodAmp: 1.35 },
    berdiri: { yOffset: 0, tilt: 0.0, slouchH: 0, sitBlend: 0, sprawlBlend: 0, flyHeight: 0, wingAngle: 0.22, wingDroop: 0.0, lidDrop: 0.72, pupilR: 4.6, eyeLookX: 0, eyeLookY: 2.0, earDroop: 0.15, smile: 0.45, browMode: "sleepy", armPose: "droop", legPose: "stand", tailPose: "lazy", nodAmp: 1.0 }
  },
  exprs: {},
  shots: { medium_follow: { zoom: 1.04, anchor: "body", panX: 0, panY: 0, tiltAmp: 0.006, dolly: 0.02 } },
  props: { none: [] },
  bgPalettes: { ...MB.BG_PALETTES }
};

MB.cleanText = r => String(r || "").toLowerCase().replace(/[-–—]/g, " ").replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

MB.parseTs = ts => {
  const m = String(ts || "").trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000) : 0;
};

MB.parseSrt = srtText => {
  return String(srtText || "").trim().split(/\r?\n\s*\r?\n/).map((b, idx) => {
    const lines = b.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const tm = lines[1] && lines[1].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!tm) return null;
    return Object.freeze({
      index: idx + 1,
      start: +MB.parseTs(tm[1]).toFixed(3),
      end: +MB.parseTs(tm[2]).toFixed(3),
      text: MB.cleanText(lines.slice(2).join(" "))
    });
  }).filter(Boolean);
};

MB.parseDirs = (mdText, customPalettes = {}) => {
  const palettes = { ...MB.BG_PALETTES, ...(customPalettes || {}) };
  let pose = "bungkuk_lelah", expr = "", shot = "medium_follow", prop = "none", bg = palettes.warm_cream;
  const out = [];
  for (const raw of String(mdText || "").split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const pm = l.match(/\[POSE:\s*([a-z0-9_]+)\]/i); if (pm) pose = pm[1].toLowerCase();
    const exm = l.match(/\[(?:EXPR|EMOTION):\s*([a-z0-9_]+)(?:[^\]]*)\]/i); if (exm) expr = exm[1].toLowerCase();
    const sm = l.match(/\[SHOT:\s*([a-z0-9_]+)\]/i); if (sm) shot = sm[1].toLowerCase();
    const prm = l.match(/\[PROP:\s*([a-z0-9_]+)\]/i); if (prm) prop = prm[1].toLowerCase();
    const bm = l.match(/\[BG:\s*([a-z0-9_]+)\]/i); if (bm && palettes[bm[1].toLowerCase()]) bg = palettes[bm[1].toLowerCase()];
    const noTags = l.replace(/\[[^\]]+\]/g, " ");
    for (const qm of noTags.matchAll(/"([^"]+)"/g)) {
      if (qm[1].trim()) out.push({ pose, expr, shot, prop, bg, text: MB.cleanText(qm[1]) });
    }
  }
  return out.length ? out : [{ pose, expr, shot, prop, bg, text: "" }];
};

MB.alignCuesToDirs = (rawCues, dirs) => {
  if (!dirs || !dirs.length) return rawCues.map(c => Object.freeze({ ...c }));
  if (dirs.length === 1) return rawCues.map(c => Object.freeze({ ...c, ...dirs[0] }));

  const dirTokens = dirs.map(d => (d.text || "").split(" ").filter(Boolean));
  const dirWeights = dirTokens.map(toks => Math.max(1, toks.length));
  const totalDirW = dirWeights.reduce((a, b) => a + b, 0);
  const cumDir = [];
  let accD = 0;
  for (const w of dirWeights) {
    cumDir.push(accD / totalDirW);
    accD += w;
  }

  const cueTokens = rawCues.map(c => (c.text || "").split(" ").filter(Boolean));
  const cueWeights = cueTokens.map(toks => Math.max(1, toks.length));
  const totalCueW = cueWeights.reduce((a, b) => a + b, 0);

  let curIdx = 0;
  let accC = 0;
  return rawCues.map((c, i) => {
    const midProg = (accC + cueWeights[i] * 0.5) / Math.max(1, totalCueW);
    accC += cueWeights[i];

    let baseIdx = 0;
    for (let j = 0; j < cumDir.length; j++) {
      if (midProg >= cumDir[j]) baseIdx = j;
    }

    const cToks = cueTokens[i];
    const winStart = curIdx;
    const winEnd = Math.min(dirs.length - 1, Math.max(curIdx + 2, baseIdx + 1));
    let bestIdx = Math.max(curIdx, baseIdx);
    let bestScore = 0;

    if (cToks.length) {
      for (let j = winStart; j <= winEnd; j++) {
        const dSet = new Set(dirTokens[j]);
        if (!dSet.size) continue;
        let hits = 0;
        for (const t of cToks) if (dSet.has(t)) hits++;
        const score = hits / cToks.length;
        if (score >= 0.34 && score > bestScore) {
          bestScore = score;
          bestIdx = j;
        }
      }
    }

    curIdx = bestIdx;
    const { text: _dirText, ...dirProps } = dirs[bestIdx];
    return Object.freeze({ ...c, ...dirProps });
  });
};
PARSER_EOF

# 2C. Perluas browMode di master-base/js/character.js dengan verifikasi baris target
python3 - << 'PY_2C'
import pathlib, sys

p = pathlib.Path("master-base/js/character.js")
txt = p.read_text(encoding="utf-8")
old = 'const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" ? -3 * side : (p.browMode === "warm" ? -2 : 0));'
new = 'const browDy = p.browMode === "curious" ? (side === 1 ? -5 : -2) : (p.browMode === "empathetic" || p.browMode === "sad_tilt" ? -3 * side : (p.browMode === "warm" ? -2 : (p.browMode === "raised" ? -5 : (p.browMode === "furrowed" ? 3 * side : (p.browMode === "flat" ? 1.5 : 0)))));'
if old not in txt:
    print("[ERR] Target browDy tidak ditemukan di master-base/js/character.js", file=sys.stderr)
    sys.exit(1)
p.write_text(txt.replace(old, new, 1), encoding="utf-8")
print("[OK] character.js: browMode ekspresi terhubung.")
PY_2C

# 2D. Perbarui master-base/js/core.js (pakai MB.alignCuesToDirs + ekspresi refCue.expr)
cat << 'CORE_EOF' > master-base/js/core.js
(() => {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const W = 540, H = 960;

  if (window.__MASTERBASE_HEADLESS__) {
    const pc = document.getElementById("previewControls");
    if (pc) pc.style.display = "none";
  }

  let REGISTRY = { ...MB.DEFAULT_REGISTRY };
  const state = { voDurationSec: 10, cues: [], dirs: [], words: [], env: [], subtitleMode: "clean_srt" };
  const sp = {
    x: new MB.Spring(254), y: new MB.Spring(542), tilt: new MB.Spring(0.02), slouch: new MB.Spring(8),
    sit: new MB.Spring(0), sprawl: new MB.Spring(0), fly: new MB.Spring(0),
    wingAng: new MB.Spring(0.22), wingDroop: new MB.Spring(0.1),
    lid: new MB.Spring(0.75), pupil: new MB.Spring(4.5), lx: new MB.Spring(0), ly: new MB.Spring(2.4),
    ear: new MB.Spring(0.2), smile: new MB.Spring(0.35)
  };
  let curBg = [245, 224, 152], cam = { zoom: 1, panX: 0, panY: 0, tilt: 0 };

  window.getTotalFrames = (fps = 30) => Math.round(Number(state.voDurationSec || 10) * fps);

  window.validateSyncIntegrity = () => {
    const errors = [];
    if (!(state.voDurationSec > 0)) errors.push("voDurationSec invalid");
    if (!state.cues.length) errors.push("SRT kosong");
    state.cues.forEach((c, i) => {
      if (c.end <= c.start) errors.push(`Cue #${c.index} durasi <= 0`);
      if (i > 0 && c.start + 0.001 < state.cues[i - 1].end) errors.push(`Cue #${c.index} overlap`);
      if (/[A-Z.,?!:;]/.test(c.text)) errors.push(`Cue #${c.index} ada huruf besar/tanda baca`);
    });
    if (state.cues.length && state.cues[state.cues.length - 1].end > state.voDurationSec + 0.05) errors.push("Cue akhir lewat VO");
    return { ok: errors.length === 0, errors };
  };

  window.initEpisode = bundle => {
    if (bundle.assetsRegistry) {
      REGISTRY = {
        poses: { ...MB.DEFAULT_REGISTRY.poses, ...(bundle.assetsRegistry.poses || {}) },
        exprs: { ...MB.DEFAULT_REGISTRY.exprs, ...(bundle.assetsRegistry.exprs || {}) },
        shots: { ...MB.DEFAULT_REGISTRY.shots, ...(bundle.assetsRegistry.shots || {}) },
        props: { ...MB.DEFAULT_REGISTRY.props, ...(bundle.assetsRegistry.props || {}) },
        bgPalettes: { ...MB.BG_PALETTES, ...(bundle.assetsRegistry.bgPalettes || {}) }
      };
    }
    state.voDurationSec = Number(bundle.voDurationSec || 10);
    state.dirs = MB.parseDirs(bundle.script, REGISTRY.bgPalettes);
    state.words = (bundle.words || []).map(w => Object.freeze({ word: MB.cleanText(w.word), start: +w.start, end: +w.end }));
    state.env = bundle.audioEnvelope || [];
    state.subtitleMode = bundle.subtitleMode || "clean_srt";

    const hdr = document.getElementById("headerTitle");
    if (hdr && bundle.episodeNum) hdr.textContent = `battery1persen · #${bundle.episodeNum} ${bundle.episodeTitle || ""}`.trim();

    const rawCues = MB.parseSrt(bundle.srt);
    state.cues = MB.alignCuesToDirs(rawCues, state.dirs);
    return window.validateSyncIntegrity();
  };

  window.renderFrameAt = (frameIdx, fps = 30) => {
    const dt = 1 / fps, tAudio = frameIdx * dt;
    const activeCue = state.cues.find(c => tAudio >= c.start && tAudio <= c.end) || null;
    const refCue = activeCue || [...state.cues].reverse().find(c => tAudio >= c.start) || state.cues[0] || { pose: "bungkuk_lelah", expr: "", shot: "medium_follow", prop: "none", bg: [245, 224, 152] };

    for (let c = 0; c < 3; c++) curBg[c] = MB.lerp(curBg[c], refCue.bg[c], 0.08);
    ctx.fillStyle = `rgb(${Math.round(curBg[0])},${Math.round(curBg[1])},${Math.round(curBg[2])})`;
    ctx.fillRect(0, 0, W, H);

    const p = REGISTRY.poses[refCue.pose] || Object.values(REGISTRY.poses)[0];
    const exObj = (refCue.expr && REGISTRY.exprs && REGISTRY.exprs[refCue.expr]) ? REGISTRY.exprs[refCue.expr] : null;
    const env = state.env[frameIdx] || { open: 0, shape: "closed" };
    const nod = MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = Math.sin(ph);
    const ex = p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0);
    const ey = p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : br * 2.2);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + nod.droop * 0.075 - nod.snap * 0.03, dt);
    const slouch = sp.slouch.step((p.slouchH || 8) + nod.droop * 5, dt);
    const sit = sp.sit.step(p.sitBlend || 0, dt), sprawl = sp.sprawl.step(p.sprawlBlend || 0, dt), fly = sp.fly.step(p.flyHeight || 0, dt);
    const wingAng = sp.wingAng.step((p.wingAngle ?? 0.22) + br * 0.04, dt), wingDroop = sp.wingDroop.step(p.wingDroop ?? 0.1, dt);

    const tLid = exObj?.lidDrop ?? p.lidDrop ?? 0.74;
    const tPupil = exObj?.pupilR ?? p.pupilR ?? 4.5;
    const tLookX = exObj?.eyeLookX ?? p.eyeLookX ?? 0;
    const tLookY = exObj?.eyeLookY ?? p.eyeLookY ?? 2.4;
    const tEar = exObj?.earDroop ?? p.earDroop ?? 0.2;
    const tSmile = exObj?.smile ?? p.smile ?? 0.35;
    const activeBrow = exObj?.browMode || p.browMode || "sleepy";

    const lid = sp.lid.step(tLid, dt), pupilR = sp.pupil.step(tPupil, dt);
    const lookX = sp.lx.step(tLookX, dt), lookY = sp.ly.step(tLookY, dt);
    const ear = sp.ear.step(tEar + nod.droop * 0.14, dt), smile = sp.smile.step(tSmile, dt);

    const s = REGISTRY.shots[refCue.shot] || REGISTRY.shots.medium_follow;
    const headY = cy - (230 - slouch) * 0.16;
    const ax = (s.anchor === "head" || s.anchor === "floor" || s.anchor === "body") ? cx : 254;
    const ay = s.anchor === "head" ? headY : (s.anchor === "floor" ? 640 : (s.anchor === "body" ? cy : 540));
    const prog = activeCue ? Math.max(0, Math.min(1, (tAudio - activeCue.start) / Math.max(0.2, activeCue.end - activeCue.start))) : 0;

    cam.zoom = MB.lerp(cam.zoom, (s.zoom || 1) + (s.dolly || 0) * prog, 0.08);
    cam.panX = MB.lerp(cam.panX, (s.panX || 0) + (254 - ax) * (s.anchor === "head" ? 0.5 : 0), 0.08);
    cam.panY = MB.lerp(cam.panY, s.anchor === "head" ? Math.max(s.panY || 0, 560 - headY) : (s.panY || 0), 0.08);
    cam.tilt = MB.lerp(cam.tilt, Math.sin(ph * 0.6) * (s.tiltAmp || 0), 0.06);

    ctx.save();
    ctx.translate(ax + cam.panX, ay + cam.panY); ctx.rotate(cam.tilt); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-ax, -ay);

    const groundY = 708, shadowScale = Math.max(0.55, 1 - fly / 160);
    ctx.fillStyle = `rgba(29,27,25,${(0.14 * shadowScale).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(cx, groundY, 96 * (1 + sprawl * 0.3) * shadowScale, 15 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
    MB.drawCleanInkLine(ctx, cx - 98 * shadowScale, groundY + 1, cx + 104 * shadowScale, groundY, { width: 3.3, color: `rgba(29,27,25,${(0.52 * shadowScale).toFixed(3)})`, amp: 1.15, overshoot: 4.0, seed: 91 });

    ctx.font = '15px "Patrick Hand", cursive'; ctx.fillStyle = "rgba(29,27,25,0.42)"; ctx.textAlign = "center"; ctx.fillText("@jadikancerita", 254, 754);

    const bw = 152 + sprawl * 10, bh = 230 - slouch, bx = -bw / 2, by = -bh / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);

    MB.drawWings(ctx, bx, bw, by + bh * 0.43, wingAng, wingDroop, refCue.pose === "ngambang_pasrah");
    MB.drawTail(ctx, bx + bw - 8, by + bh * 0.78, p.tailPose || "lazy", ph);
    MB.drawEarsAndCap(ctx, by, ear);

    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx, by, bw, bh, 26, 14, 1.05), { width: 5.4, fill: "#fffdf6", overshoot: 4.5 });
    MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(bx + 1.6, by + 1.6, bw - 3.2, bh - 3.2, 25, 29, 1.55), { width: 1.85, color: "rgba(29,27,25,0.36)", overshoot: 3.2 });

    const barX = bx + 14, barY = by + bh - 35, barW = bw - 28, pulse = 0.56 + 0.30 * Math.sin(ph * 1.2);
    ctx.fillStyle = `rgba(222,72,62,${pulse.toFixed(2)})`; ctx.beginPath(); ctx.roundRect(barX, barY, barW, 22, 8); ctx.fill();
    MB.drawCleanInkLine(ctx, barX + 2, barY - 4, barX + barW - 2, barY - 4, { width: 2.1, color: "rgba(29,27,25,0.42)", amp: 0.6, overshoot: 1.6, seed: 48 });
    ctx.font = 'bold 24px "Patrick Hand", cursive'; ctx.fillStyle = `rgba(185,42,35,${pulse.toFixed(2)})`; ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText("1%", 0, barY - 5);

    MB.drawFace(ctx, by + bh * 0.36, { lidDrop: lid, pupilR, eyeLookX: lookX, eyeLookY: lookY, browMode: activeBrow, smile, mouthOpen: env.open, mouthShape: env.shape, phase: ph, nodDroop: nod.droop });
    MB.drawLimbs(ctx, bx, bw, bh, sit, sprawl, p.armPose || "droop", p.legPose || "stand", ph);
    ctx.restore();

    MB.drawProps(ctx, REGISTRY, refCue.prop || "none", { stage: { x: 0, y: 0 }, ground: { x: cx, y: groundY }, body: { x: cx, y: cy }, head: { x: cx, y: headY } });
    ctx.restore();

    MB.drawSubtitle(ctx, activeCue, state.words, tAudio, state.subtitleMode);
  };

  if (!window.__MASTERBASE_HEADLESS__) {
    window.initEpisode({
      episodeNum: "014", episodeTitle: "Pratinjau Modular", voDurationSec: 6.0,
      script: '[POSE: bungkuk_lelah] [SHOT: medium_follow] [PROP: none] [BG: warm_cream]\n"daya tinggal satu persen"',
      srt: "1\n00:00:00,200 --> 00:00:03,800\ndaya tinggal satu persen\n"
    });
    let simFrame = 0, playing = false, timer = null;
    window.renderFrameAt(0, 30);
    document.getElementById("btnSim")?.addEventListener("click", () => {
      playing = !playing;
      document.getElementById("btnSim").textContent = playing ? "⏸ Pause" : "▶ Test Simulasi";
      if (playing) timer = setInterval(() => { simFrame = (simFrame + 1) % 180; window.renderFrameAt(simFrame, 30); }, 1000 / 30);
      else clearInterval(timer);
    });
    document.getElementById("btnReset")?.addEventListener("click", () => { simFrame = 0; window.renderFrameAt(0, 30); });
  }
})();
CORE_EOF

# 2E. Selaraskan pemetaan directive & mode word_pill di pipeline & workflow
python3 - << 'PY_2E'
import pathlib, sys

ad_path = pathlib.Path("pipeline/5_5_audio_designer.py")
ad_src = ad_path.read_text(encoding="utf-8")
old_ad = 'dir_lines = [l.strip() for l in script_md.splitlines() if l.strip().startswith("[")]'
new_ad = '''dir_lines = []
_cur_tag = ""
for _raw in script_md.splitlines():
    _s = _raw.strip()
    if _s.startswith("[POSE:"):
        _cur_tag = _s
    elif _s.startswith('"') and _s.endswith('"') and len(_s) > 2:
        dir_lines.append(_cur_tag)'''
if old_ad not in ad_src:
    print("[ERR] Target dir_lines tidak ditemukan di pipeline/5_5_audio_designer.py", file=sys.stderr)
    sys.exit(1)
ad_path.write_text(ad_src.replace(old_ad, new_ad, 1), encoding="utf-8")

rf_path = pathlib.Path("pipeline/4_render_frames.js")
rf_src = rf_path.read_text(encoding="utf-8")
if 'const subtitleMode = args.submode || "clean_srt";' not in rf_src:
    print("[ERR] Target subtitleMode tidak ditemukan di pipeline/4_render_frames.js", file=sys.stderr)
    sys.exit(1)
rf_path.write_text(rf_src.replace('const subtitleMode = args.submode || "clean_srt";', 'const subtitleMode = args.submode || "word_pill";', 1), encoding="utf-8")

wf_path = pathlib.Path(".github/workflows/produce-episode.yml")
wf_src = wf_path.read_text(encoding="utf-8")
if '--submode "clean_srt"' not in wf_src:
    print("[ERR] Target --submode clean_srt tidak ditemukan di produce-episode.yml", file=sys.stderr)
    sys.exit(1)
wf_path.write_text(wf_src.replace('--submode "clean_srt"', '--submode "word_pill"', 1), encoding="utf-8")

print("[OK] 5_5_audio_designer.py, 4_render_frames.js, & produce-episode.yml diselaraskan (word_pill aktif).")
PY_2E

```

## scripts/stages/stage_3.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

# 3A. Tambahkan 5 pose Episode 020 ke master-base/assets_library.json (pose lama tetap utuh)
python3 - << 'PY_3A'
import json, pathlib, sys

reg_path = pathlib.Path("master-base/assets_library.json")
if not reg_path.is_file():
    print("[ERR] master-base/assets_library.json tidak ditemukan", file=sys.stderr)
    sys.exit(1)

reg = json.loads(reg_path.read_text(encoding="utf-8"))
reg.setdefault("poses", {})

ep020_poses = {
    "melambai_pede": {
        "yOffset": -6, "tilt": -0.03, "slouchH": -6,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.42, "wingDroop": 0.0,
        "lidDrop": 0.38, "pupilR": 4.9, "eyeLookX": 2.2, "eyeLookY": -0.5,
        "earDroop": 0.04, "smile": 0.78, "browMode": "raised",
        "armPose": "wave_hand", "legPose": "stand", "tailPose": "perk",
        "nodAmp": 0.35, "motion": "look_glance"
    },
    "freeze_kaget": {
        "yOffset": -10, "tilt": 0.045, "slouchH": -4,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.55, "wingDroop": 0.0,
        "lidDrop": 0.20, "pupilR": 5.6, "eyeLookX": 3.5, "eyeLookY": 0.0,
        "earDroop": 0.0, "smile": 0.04, "browMode": "raised",
        "armPose": "freeze_up", "legPose": "stand", "tailPose": "stiff",
        "nodAmp": 0.0, "motion": "freeze"
    },
    "pegang_helm_malu": {
        "yOffset": 6, "tilt": 0.065, "slouchH": 12,
        "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.14, "wingDroop": 0.30,
        "lidDrop": 0.68, "pupilR": 5.1, "eyeLookX": -3.4, "eyeLookY": 3.2,
        "earDroop": 0.58, "smile": 0.22, "browMode": "sad_tilt",
        "armPose": "touch_helmet", "legPose": "stand", "tailPose": "tuck",
        "nodAmp": 0.75, "motion": "sway"
    },
    "duduk_overthink": {
        "yOffset": 42, "tilt": 0.08, "slouchH": 22,
        "sitBlend": 1.0, "sprawlBlend": 0, "flyHeight": 0,
        "wingAngle": 0.08, "wingDroop": 0.45,
        "lidDrop": 0.76, "pupilR": 4.6, "eyeLookX": -1.8, "eyeLookY": 3.8,
        "earDroop": 0.52, "smile": 0.12, "browMode": "furrowed",
        "armPose": "hold_phone", "legPose": "sit", "tailPose": "lazy",
        "nodAmp": 1.1, "motion": "look_glance"
    },
    "jatuh_kasur_pasrah": {
        "yOffset": 84, "tilt": 0.14, "slouchH": 34,
        "sitBlend": 0.25, "sprawlBlend": 1.0, "flyHeight": 0,
        "wingAngle": 0.04, "wingDroop": 0.65,
        "lidDrop": 0.88, "pupilR": 4.2, "eyeLookX": 0.0, "eyeLookY": 4.0,
        "earDroop": 0.72, "smile": 0.16, "browMode": "sad_tilt",
        "armPose": "sprawl_limp", "legPose": "sprawl", "tailPose": "drag_ground",
        "nodAmp": 0.6, "motion": "nod_resign"
    }
}

for k, v in ep020_poses.items():
    reg["poses"][k] = v

reg_path.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("[OK] assets_library.json: 5 pose Episode 020 ditambahkan.")
PY_3A

# 3B. Daftarkan 5 pose & ekspresi baru ke VALID_POSES / VALID_EXPRS di pipeline/1_generate_script_vo.py
python3 - << 'PY_3B'
import pathlib, sys

gen_path = pathlib.Path("pipeline/1_generate_script_vo.py")
src = gen_path.read_text(encoding="utf-8")

if "VALID_POSES" not in src or "VALID_EXPRS" not in src:
    print("[ERR] VALID_POSES atau VALID_EXPRS tidak ditemukan di 1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)

new_poses = ("melambai_pede", "freeze_kaget", "pegang_helm_malu", "duduk_overthink", "jatuh_kasur_pasrah")
for pose_name in new_poses:
    if f'"{pose_name}"' not in src:
        src = src.replace('"meleleh_lantai",', f'"meleleh_lantai",\n    "{pose_name}",', 1)

for ex_name in ("shocked", "deadpan", "sad", "panic", "smug"):
    if f'"{ex_name}"' not in src:
        src = src.replace('"confident"', f'"confident", "{ex_name}"', 1)

gen_path.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py: 5 pose & ekspresi Episode 020 terdaftar.")
PY_3B

# 3C. Tambahkan 5 animasi lengan & tangan ke MB.drawLimbs di master-base/js/character.js
python3 - << 'PY_3C'
import pathlib, re, sys

char_path = pathlib.Path("master-base/js/character.js")
src = char_path.read_text(encoding="utf-8")

m = re.search(r'MB\.drawLimbs\s*=\s*\([^)]*\)\s*=>\s*\{', src)
if not m:
    print("[ERR] Definisi MB.drawLimbs tidak ditemukan di character.js", file=sys.stderr)
    sys.exit(1)

body_start = m.end()
body = src[body_start:]
leg_pos = body.find("legPose")
arm_pos = body.find("armPose")
if arm_pos == -1 or (leg_pos != -1 and arm_pos < leg_pos):
    print("[ERR] Urutan blok legPose/armPose di MB.drawLimbs tidak sesuai ekspektasi", file=sys.stderr)
    sys.exit(1)

line_start = body.rfind("\n", 0, arm_pos)
if line_start == -1:
    print("[ERR] Gagal menemukan awal baris armPose di MB.drawLimbs", file=sys.stderr)
    sys.exit(1)

custom_arms_code = '''
  if (["wave_hand", "freeze_up", "touch_helmet", "hold_phone", "sprawl_limp"].includes(armPose)) {
    const shY = by + bh * 0.48;
    const ink = { width: 4.4, color: "#1d1b19", amp: 0.9, overshoot: 2.5, seed: 31 };
    if (armPose === "wave_hand") {
      const wave = Math.sin(ph * 5.2) * 18;
      MB.drawCleanInkLine(ctx, bx + 6, shY, bx - 16, by + bh * 0.74, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 26, by + bh * 0.18, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 26, by + bh * 0.18, bx + bw + 34 + wave, by - bh * 0.08, { ...ink, seed: 37 });
      MB.drawCleanInkLine(ctx, bx + bw + 44 + wave * 0.7, by - bh * 0.12, bx + bw + 52 + wave * 0.7, by - bh * 0.03, { width: 2.2, color: "rgba(29,27,25,0.55)", amp: 0.4, overshoot: 1, seed: 41 });
    } else if (armPose === "freeze_up") {
      MB.drawCleanInkLine(ctx, bx + 6, shY, bx - 20, by + bh * 0.66, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.16, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.16, bx + bw + 20, by - bh * 0.06, { ...ink, seed: 43 });
      MB.drawCleanInkLine(ctx, bx + bw + 32, by - bh * 0.10, bx + bw + 42, by - bh * 0.15, { width: 2.4, color: "#1d1b19", amp: 0.3, overshoot: 1, seed: 47 });
      MB.drawCleanInkLine(ctx, bx + bw + 34, by - bh * 0.01, bx + bw + 45, by - bh * 0.01, { width: 2.4, color: "#1d1b19", amp: 0.3, overshoot: 1, seed: 49 });
    } else if (armPose === "touch_helmet") {
      const rub = Math.sin(ph * 3.6) * 3.5;
      MB.drawCleanInkLine(ctx, bx + 6, shY + 2, bx - 14, by + bh * 0.76, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY - 2, bx + bw + 24, by + bh * 0.14, ink);
      MB.drawCleanInkLine(ctx, bx + bw + 24, by + bh * 0.14, bx + bw * 0.56 + rub, by - 10, { ...ink, seed: 53 });
    } else if (armPose === "hold_phone") {
      MB.drawCleanInkLine(ctx, bx + 8, shY + 4, -14, by + bh * 0.62, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 8, shY + 4, 14, by + bh * 0.62, { ...ink, seed: 59 });
      ctx.save();
      ctx.fillStyle = "#2b2d38";
      ctx.beginPath(); ctx.roundRect(-13, by + bh * 0.45, 26, 36, 5); ctx.fill();
      ctx.fillStyle = "rgba(218, 240, 255, 0.90)";
      ctx.beginPath(); ctx.roundRect(-10, by + bh * 0.47, 20, 30, 3); ctx.fill();
      ctx.restore();
    } else if (armPose === "sprawl_limp") {
      MB.drawCleanInkLine(ctx, bx + 6, shY + 6, bx - 36, by + bh * 0.78, ink);
      MB.drawCleanInkLine(ctx, bx + bw - 6, shY + 6, bx + bw + 36, by + bh * 0.78, { ...ink, seed: 61 });
    }
    return;
  }
'''

if 'wave_hand' not in src:
    insert_idx = body_start + line_start
    src = src[:insert_idx] + custom_arms_code + src[insert_idx:]
    char_path.write_text(src, encoding="utf-8")

print("[OK] character.js: 5 animasi tangan & lengan Episode 020 ditambahkan.")
PY_3C

# 3D. Tambahkan variasi gerak kepala & tubuh (freeze, look_glance, nod_resign) di master-base/js/core.js
python3 - << 'PY_3D'
import pathlib, sys

core_path = pathlib.Path("master-base/js/core.js")
src = core_path.read_text(encoding="utf-8")

old_block = '''    const nod = MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = Math.sin(ph);
    const ex = p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0);
    const ey = p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : br * 2.2);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + nod.droop * 0.075 - nod.snap * 0.03, dt);'''

new_block = '''    const isFreeze = p.motion === "freeze";
    const nod = isFreeze ? { droop: 0, snap: 0 } : MB.computeMicroSleepNod(tAudio, p.nodAmp ?? 1.0, Boolean(activeCue) && env.open >= 0.14);

    const ph = tAudio * 2.05, br = isFreeze ? 0 : Math.sin(ph);
    const ex = isFreeze ? 5 : (p.motion === "waddle" ? Math.sin(ph * 2.1) * 14 : (p.motion === "sway" ? Math.sin(ph * 1.7) * 8 : 0));
    const ey = isFreeze ? -3 : (p.motion === "waddle" ? -Math.abs(Math.cos(ph * 2.1)) * 5 : (p.motion === "hover" ? Math.sin(ph * 1.45) * 5 : (p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 3.4 : br * 2.2)));
    const resignTilt = p.motion === "nod_resign" ? Math.sin(ph * 0.85) * 0.032 : (p.motion === "look_glance" ? Math.sin(ph * 1.15) * 0.018 : 0);

    const cx = sp.x.step(254 + ex, dt);
    const cy = sp.y.step(542 + (p.yOffset || 0) + ey + nod.droop * 6.5 - nod.snap * 2.5, dt);
    const tilt = sp.tilt.step((p.tilt || 0) + br * 0.012 + resignTilt + nod.droop * 0.075 - nod.snap * 0.03, dt);'''

if old_block not in src:
    print("[ERR] Target blok motion di master-base/js/core.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

old_look = '    const tLookX = exObj?.eyeLookX ?? p.eyeLookX ?? 0;'
new_look = '    const glanceX = p.motion === "look_glance" ? Math.sin(ph * 1.35) * 1.8 : 0;\n    const tLookX = (exObj?.eyeLookX ?? p.eyeLookX ?? 0) + glanceX;'

if old_look not in src:
    print("[ERR] Target tLookX di master-base/js/core.js tidak ditemukan", file=sys.stderr)
    sys.exit(1)

src = src.replace(old_block, new_block, 1).replace(old_look, new_look, 1)
core_path.write_text(src, encoding="utf-8")
print("[OK] core.js: variasi gerak freeze, look_glance, dan nod_resign aktif.")
PY_3D

```

## scripts/stages/stage_4.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

python3 - << 'PY'
import json, pathlib, re, sys

reg_p = pathlib.Path("master-base/assets_library.json")
reg = json.loads(reg_p.read_text(encoding="utf-8"))
reg.setdefault("bgPalettes", {})["parkiran_sore"] = [236, 206, 174]
for k in ("hujan_jendela", "komen_melayang", "parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm"):
    reg.setdefault("props", {}).setdefault(k, [])
reg_p.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

stage_p = pathlib.Path("master-base/js/stage.js")
src = re.sub(r'\n*\(\(\)\s*=>\s*\{\s*const\s+origDrawProps\s*=\s*MB\.drawProps;[\s\S]*?\}\)\(\);\s*$', '', stage_p.read_text(encoding="utf-8"))
v6_addon = '''
(() => {
  const origDrawProps = MB.drawProps;
  MB.drawProps = (ctx, registry, propName, anchors = {}) => {
    const t = Number(anchors.time || 0), ph = t * 2.05, boil = Math.floor(t * 8) % 3;
    const clampBox = (x, y, w, h) => {
      const cw = Math.min(w, 420), ch = Math.min(h, 456);
      return { x: Math.max(24, Math.min(446 - cw, x)), y: Math.max(282, Math.min(740 - ch, y)), w: cw, h: ch };
    };
    const bubble = (bx, by, bw, bh, txt, alpha = 0.90) => {
      const b = clampBox(bx, by, bw, bh);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(b.x, b.y, b.w, b.h, 11, 420 + boil, 0.8), { width: 2.8, fill: `rgba(255,253,246,${alpha})`, overshoot: 2 });
      ctx.save(); ctx.font = 'bold 16px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19";
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, b.x + b.w / 2, b.y + b.h / 2 + 1); ctx.restore();
    };
    const body = anchors.body || { x: 254, y: 542 }, head = anchors.head || { x: 254, y: 506 }, gY = (anchors.ground && anchors.ground.y) || 708;
    if (propName === "hujan_jendela") {
      const w = clampBox(body.x - 210, body.y - 180, 110, 142);
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(w.x, w.y, w.w, w.h, 10, 401, 0.8), { width: 3.2, color: "rgba(29,27,25,0.68)", fill: "rgba(255,253,246,0.45)", overshoot: 2.2 });
      MB.drawCleanInkLine(ctx, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 402 });
      MB.drawCleanInkLine(ctx, w.x, w.y + w.h * 0.55, w.x + w.w, w.y + w.h * 0.55, { width: 2.4, color: "rgba(29,27,25,0.55)", amp: 0.6, overshoot: 1, seed: 403 });
      ctx.save(); ctx.strokeStyle = "rgba(29,27,25,0.45)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) { const dp = (ph * 0.95 + i * 0.19) % 1, dx = w.x + w.w * (0.18 + (i % 3) * 0.3) - dp * 8, dy = w.y + 12 + dp * (w.h - 26); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx - 5, dy + 12); ctx.stroke(); }
      ctx.restore(); return;
    }
    if (propName === "komen_melayang") {
      [["eh salah orang ya?", -196, -182, 138], ["malunya tembus atap", 86, -138, 142], ["pura2 benerin helm", -192, -46, 138]].forEach(([txt, dx, dy, bw], i) => {
        bubble(body.x + dx + Math.cos(ph * 0.8 + i) * 3, body.y + dy + Math.sin(ph * 1.1 + i * 1.7) * 5, bw, 36, txt);
      }); return;
    }
    if (propName === "parkiran_lambaian" || propName === "parkiran_salah_alamat" || propName === "parkiran_helm") {
      MB.drawCleanInkLine(ctx, 42, gY + 3, 434, gY + 3, { width: 3.0, color: "rgba(255,253,246,0.75)", amp: 0.8, overshoot: 2, seed: 430 });
      const sign = clampBox(46, 392, 44, 44);
      MB.drawCleanInkLine(ctx, sign.x + 22, sign.y + 44, sign.x + 22, gY, { width: 3.2, color: "rgba(29,27,25,0.65)", amp: 0.7, overshoot: 1, seed: 431 });
      MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(sign.x, sign.y, 44, 44, 9, 432, 0.8), { width: 3.2, fill: "#d6eaf8", overshoot: 2 });
      ctx.save(); ctx.font = 'bold 22px "Patrick Hand", cursive'; ctx.fillStyle = "#1d1b19"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("P", sign.x + 22, sign.y + 23); ctx.restore();
      if (propName === "parkiran_lambaian") bubble(324, 352 + Math.sin(ph * 1.3) * 5, 98, 36, "~ hai!");
      if (propName === "parkiran_salah_alamat") bubble(316, 352 + Math.sin(ph * 1.3) * 5, 118, 36, "eh salah... →");
      if (propName === "parkiran_helm") {
        const hm = clampBox(head.x - 42, head.y - 68, 84, 50);
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x, hm.y, hm.w, hm.h, 22, 440 + boil, 0.85), { width: 3.8, fill: "#fffdf6", overshoot: 2.2 });
        MB.strokeCleanPoly(ctx, MB.getCleanRoundedPts(hm.x + 10, hm.y + 18, hm.w - 20, 18, 7, 442, 0.6), { width: 2.4, fill: "rgba(214,234,248,0.75)", overshoot: 1.5 });
      }
      return;
    }
    return origDrawProps(ctx, registry, propName, anchors);
  };
})();
'''
stage_p.write_text(src.rstrip() + "\n\n" + v6_addon.lstrip(), encoding="utf-8")
print("[OK] 4A-4B: stage.js diganti bersih ke versi minimalis v6 tanpa siluet hitam.")
PY

python3 - << 'PY'
import pathlib, sys
p = pathlib.Path("pipeline/1_generate_script_vo.py")
src = p.read_text(encoding="utf-8")
if '"parkiran_sore"' not in src:
    src = src.replace('"peach_afternoon",', '"peach_afternoon",\n    "parkiran_sore",', 1)
for pr in ("parkiran_lambaian", "parkiran_salah_alamat", "parkiran_helm"):
    if f'"{pr}"' not in src:
        src = src.replace('"komen_melayang",', f'"komen_melayang",\n    "{pr}",', 1)
p.write_text(src, encoding="utf-8")
print("[OK] 4C: 1_generate_script_vo.py terverifikasi.")
PY

```

## scripts/stages/stage_5.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

# 5A. Tulis Naskah Final Episode 020 (Dadah Salah Alamat) ke episodes/ep020/script.md
mkdir -p episodes/ep020
cat << 'SCRIPT_EOF' > episodes/ep020/script.md
EPISODE: 020
TITLE: Dadah Salah Alamat
TARGET DURATION: 18-28s
VOICE CHARACTER: Riko — pria Indonesia awal 20-an, santai, deadpan ringan, sempat panik malu lalu pasrah total.

## Segmen 1 — Lambaian Maut & Kejutan Salah Alamat
[POSE: melambai_pede] [EXPR: confident] [SHOT: medium] [PROP: parkiran_lambaian] [BG: parkiran_sore]
"lihat orang melambai di parkiran langsung ku balas penuh percaya diri"

[POSE: freeze_kaget] [EXPR: shocked] [SHOT: closeup_face] [PROP: parkiran_salah_alamat] [BG: parkiran_sore]
"ternyata dia dadah ke orang di belakangku"

## Segmen 2 — Upaya Penyelamatan
[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: medium] [PROP: parkiran_helm] [BG: parkiran_sore]
"tangan sudah terlanjur di atas mau turun rasanya kaku banget"

[POSE: pegang_helm_malu] [EXPR: embarrassed] [SHOT: closeup_face] [PROP: parkiran_helm] [BG: parkiran_sore]
"akhirnya ku belokkan ke kepala pura pura benerin helm padahal pas"

## Segmen 3 — Sidang Tengah Malam
[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: dolly_tilt] [PROP: komen_melayang] [BG: lavender_night]
"pulangnya dikira sudah selesai ternyata malah kepikiran sampai tengah malam"

[POSE: duduk_overthink] [EXPR: overthinking] [SHOT: closeup_face] [PROP: komen_melayang] [BG: lavender_night]
"otakku mutar ulang kejadian tadi kayak sidang tanpa pengacara"

## Segmen 4 — Pasrah Total
[POSE: jatuh_kasur_pasrah] [EXPR: resigned] [SHOT: low_floor] [PROP: none] [BG: warm_cream]
"baterai sosial langsung habis total padahal cuma salah dadah doang"

[POSE: jatuh_kasur_pasrah] [EXPR: deadpan] [SHOT: medium] [PROP: none] [BG: warm_cream]
"besok kalau ada yang melambai mending ku anggap lagi ngusir nyamuk"
SCRIPT_EOF
echo "[OK] episodes/ep020/script.md ditulis (4 segmen, 8 dialog, target 18-28 detik)."

# 5B. Aktifkan renderer properti vektor kustom (custom_assets.json) di master-base/js/stage.js
python3 - << 'PY_5B'
import pathlib, sys

stage_path = pathlib.Path("master-base/js/stage.js")
src = stage_path.read_text(encoding="utf-8")
anchor = "    return origDrawProps(ctx, registry, propName, anchors);"
if anchor not in src:
    print("[ERR] Anchor origDrawProps tidak ditemukan di master-base/js/stage.js", file=sys.stderr)
    sys.exit(1)

vector_renderer = '''    const customShapes = registry?.props?.[propName];
    if (Array.isArray(customShapes) && customShapes.length > 0) {
      ctx.save();
      customShapes.forEach((sh, idx) => {
        const ref = anchors?.[sh.anchor || "body"] || body;
        const bobY = sh.floatAmp ? Math.sin(t * (sh.floatFreq || 2.2) + idx) * sh.floatAmp : 0;
        const cw = Math.min(Number(sh.w || 40), 420), ch = Math.min(Number(sh.h || 30), 456);
        const ox = Math.max(24, Math.min(446 - cw, ref.x + Number(sh.dx || 0)));
        const oy = Math.max(282, Math.min(740 - ch, ref.y + Number(sh.dy || 0) + bobY));
        ctx.save();
        if (sh.fill) ctx.fillStyle = sh.fill;
        if (sh.stroke) {
          ctx.strokeStyle = sh.stroke;
          ctx.lineWidth = Number(sh.lineWidth || 2.8);
        }
        const kind = sh.type || "rect";
        if (kind === "rect") {
          ctx.beginPath();
          ctx.roundRect(ox, oy, Number(sh.w || 40), Number(sh.h || 30), Number(sh.r || 8));
          if (sh.fill) ctx.fill();
          if (sh.stroke) ctx.stroke();
        } else if (kind === "circle") {
          ctx.beginPath();
          ctx.arc(ox, oy, Number(sh.r || 16), 0, Math.PI * 2);
          if (sh.fill) ctx.fill();
          if (sh.stroke) ctx.stroke();
        } else if (kind === "line") {
          MB.drawCleanInkLine(ctx, ox, oy, ref.x + Number(sh.dx2 ?? (Number(sh.dx || 0) + 30)), ref.y + Number(sh.dy2 ?? sh.dy ?? 0) + bobY, {
            width: Number(sh.lineWidth || 3.0),
            color: sh.stroke || "#1d1b19",
            amp: 0.75,
            overshoot: 2.0,
            seed: 200 + idx
          });
        } else if (kind === "text" && sh.text) {
          ctx.font = sh.font || 'bold 16px "Patrick Hand", cursive';
          ctx.fillStyle = sh.fill || "#1d1b19";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(sh.text), ox, oy);
        }
        ctx.restore();
      });
      ctx.restore();
      return;
    }
'''

if "const customShapes = registry?.props?.[propName];" not in src:
    src = src.replace(anchor, vector_renderer + anchor, 1)
    stage_path.write_text(src, encoding="utf-8")
print("[OK] stage.js: renderer properti vektor kustom (custom_assets.json) aktif.")
PY_5B

# 5C. Gabungkan custom_assets.json di pipeline/4_render_frames.js (idempoten)
node - << 'JS_5C'
const fs = require("fs");
const p = "pipeline/4_render_frames.js";
let src = fs.readFileSync(p, "utf8");

if (!src.includes("Merged custom_assets.json:")) {
  const regRegex = /\b(?:const|let)\s+assetsRegistry\s*=\s*fs\.existsSync\(registryPath\)\s*\?\s*JSON\.parse\(fs\.readFileSync\(registryPath,\s*["']utf8["']\)\)\s*:\s*null;/;
  const match = src.match(regRegex);
  if (!match) {
    console.error("[ERR] Baris assetsRegistry tidak ditemukan di pipeline/4_render_frames.js");
    process.exit(1);
  }
  const replacement = `let assetsRegistry = fs.existsSync(registryPath) ? JSON.parse(fs.readFileSync(registryPath, "utf8")) : null;
  {
    const customArg = args["custom-registry"] || "";
    const candidates = [
      customArg ? path.resolve(customArg) : "",
      path.resolve(outDir, "../../custom_assets.json"),
      path.resolve("workspace/custom_assets.json")
    ].filter(Boolean);
    const foundCustom = candidates.find(fp => fs.existsSync(fp));
    if (foundCustom) {
      const customReg = JSON.parse(fs.readFileSync(foundCustom, "utf8"));
      assetsRegistry = assetsRegistry || {};
      for (const sec of ["poses", "exprs", "shots", "bgPalettes", "props"]) {
        if (customReg[sec] && typeof customReg[sec] === "object") {
          assetsRegistry[sec] = { ...(assetsRegistry[sec] || {}), ...customReg[sec] };
        }
      }
      console.log("[INFO] Merged custom_assets.json:", foundCustom);
    }
  }`;
  src = src.replace(match[0], replacement);
  fs.writeFileSync(p, src, "utf8");
}
console.log("[OK] 4_render_frames.js: dukungan --custom-registry & merge custom_assets.json aktif.");
JS_5C

# 5D. Aktifkan Smart Reusable & Extensible Assets + fallback script episode di pipeline/1_generate_script_vo.py
python3 - << 'PY_5D'
import pathlib, re, sys

p = pathlib.Path("pipeline/1_generate_script_vo.py")
src = p.read_text(encoding="utf-8")

if "VALID_BGS" not in src or 'ap.add_argument("--outdir"' not in src or "args = ap.parse_args()" not in src:
    print("[ERR] Pola VALID_BGS, ap.add_argument('--outdir'), atau ap.parse_args() tidak ditemukan di pipeline/1_generate_script_vo.py", file=sys.stderr)
    sys.exit(1)

if "--custom-registry" not in src:
    src = src.replace(
        'ap.add_argument("--outdir"',
        'ap.add_argument("--custom-registry", default="", help="Path ke custom_assets.json reusable")\n    ap.add_argument("--outdir"',
        1
    )

helper_code = '''
import pathlib as _pathlib

def _resolve_custom_assets_path(custom_arg: str = "", outdir: str = "") -> _pathlib.Path:
    if custom_arg:
        return _pathlib.Path(custom_arg)
    if outdir:
        cand = _pathlib.Path(outdir).resolve().parents[1] / "custom_assets.json"
        if cand.parent.exists():
            return cand
    return _pathlib.Path("workspace/custom_assets.json")


def load_reusable_custom_assets(custom_arg: str = "", outdir: str = "") -> dict:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    if not cpath.is_file():
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    try:
        data = json.loads(cpath.read_text(encoding="utf-8"))
    except Exception:
        return {"poses": {}, "exprs": {}, "shots": {}, "bgPalettes": {}, "props": {}}
    for key, target in (("poses", "VALID_POSES"), ("exprs", "VALID_EXPRS"), ("shots", "VALID_SHOTS"), ("props", "VALID_PROPS"), ("bgPalettes", "VALID_BGS")):
        seq = globals().get(target)
        items = data.get(key) or {}
        if isinstance(items, dict) and seq is not None:
            for name in items:
                if name not in seq:
                    if isinstance(seq, set):
                        seq.add(name)
                    elif isinstance(seq, list):
                        seq.append(name)
                    elif isinstance(seq, tuple):
                        globals()[target] = seq + (name,)
                        seq = globals()[target]
    return data


def sync_extensible_tags_to_custom_assets(script_text: str, custom_arg: str = "", outdir: str = "", raw_llm_text: str = "") -> None:
    cpath = _resolve_custom_assets_path(custom_arg, outdir)
    data = load_reusable_custom_assets(custom_arg, outdir)
    changed = False

    m_block = re.search(r"CUSTOM_ASSETS_JSON:\\s*(\\{[\\s\\S]+?\\})\\s*(?:\\n\\n|$)", raw_llm_text or "")
    if m_block:
        try:
            ext = json.loads(m_block.group(1))
            for sec in ("poses", "exprs", "shots", "bgPalettes", "props"):
                if isinstance(ext.get(sec), dict):
                    data.setdefault(sec, {})
                    for k, v in ext[sec].items():
                        if k not in data[sec]:
                            data[sec][k] = v
                            changed = True
        except Exception:
            pass

    base_reg = {}
    base_path = _pathlib.Path("master-base/assets_library.json")
    if base_path.is_file():
        base_reg = json.loads(base_path.read_text(encoding="utf-8"))

    tag_specs = [
        ("poses", r"\\[POSE:\\s*([a-z0-9_]+)\\]", {"yOffset": 4, "tilt": 0.02, "slouchH": 10, "sitBlend": 0, "sprawlBlend": 0, "flyHeight": 0, "wingAngle": 0.2, "wingDroop": 0.15, "lidDrop": 0.72, "pupilR": 4.5, "eyeLookX": 0, "eyeLookY": 2.2, "earDroop": 0.25, "smile": 0.35, "browMode": "sleepy", "armPose": "droop", "legPose": "stand", "tailPose": "lazy", "nodAmp": 1.0}),
        ("exprs", r"\\[(?:EXPR|EMOTION):\\s*([a-z0-9_]+)\\]", {"lidDrop": 0.65, "pupilR": 4.5, "eyeLookX": 0.0, "eyeLookY": 1.8, "earDroop": 0.25, "smile": 0.30, "browMode": "sleepy"}),
        ("shots", r"\\[SHOT:\\s*([a-z0-9_]+)\\]", {"zoom": 1.06, "anchor": "body", "panX": 0, "panY": 0, "tiltAmp": 0.006, "dolly": 0.02}),
        ("bgPalettes", r"\\[BG:\\s*([a-z0-9_]+)\\]", [240, 224, 178]),
        ("props", r"\\[PROP:\\s*([a-z0-9_]+)\\]", [{"type": "rect", "anchor": "body", "dx": 95, "dy": -40, "w": 46, "h": 34, "r": 8, "fill": "rgba(255,253,246,0.92)", "stroke": "#1d1b19"}]),
    ]
    for sec, pat, default_def in tag_specs:
        base_keys = set((base_reg.get(sec) or {}).keys())
        data.setdefault(sec, {})
        for found in re.findall(pat, script_text or "", flags=re.I):
            key = found.lower()
            if key not in base_keys and key not in data[sec]:
                data[sec][key] = default_def
                changed = True

    if changed:
        cpath.parent.mkdir(parents=True, exist_ok=True)
        cpath.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\\n", encoding="utf-8")
        print(f"[INFO] custom_assets.json diperbarui (reusable & extensible): {cpath}")
    load_reusable_custom_assets(custom_arg, outdir)
'''

if "load_reusable_custom_assets" not in src:
    m_bgs = re.search(r"^VALID_BGS\s*=\s*[\{\[\(]", src, flags=re.M)
    if not m_bgs:
        print("[ERR] Pembuka blok VALID_BGS tidak ditemukan", file=sys.stderr)
        sys.exit(1)
    open_ch = src[m_bgs.end() - 1]
    close_ch = {"{": "}", "[": "]", "(": ")"}[open_ch]
    depth = 0
    end_idx = -1
    for idx in range(m_bgs.end() - 1, len(src)):
        ch = src[idx]
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                end_idx = idx + 1
                break
    if end_idx == -1:
        print("[ERR] Penutup blok VALID_BGS tidak seimbang", file=sys.stderr)
        sys.exit(1)
    src = src[:end_idx] + "\n" + helper_code + src[end_idx:]

hook_after_parse = '''args = ap.parse_args()
    load_reusable_custom_assets(getattr(args, "custom_registry", ""), args.outdir)
    if not getattr(args, "script_file", ""):
        _repo_script = _pathlib.Path(f"episodes/ep{str(args.episode).zfill(3)}/script.md")
        if _repo_script.is_file():
            args.script_file = str(_repo_script)'''

if "load_reusable_custom_assets(getattr(args" not in src:
    src = src.replace("args = ap.parse_args()", hook_after_parse, 1)

norm_target = "script_text = normalize_external_script(raw_script)"
if norm_target in src and "sync_extensible_tags_to_custom_assets(raw_script" not in src:
    src = src.replace(
        norm_target,
        'sync_extensible_tags_to_custom_assets(raw_script, getattr(args, "custom_registry", ""), args.outdir)\n            ' + norm_target,
        1
    )

p.write_text(src, encoding="utf-8")
print("[OK] 1_generate_script_vo.py: mesin reusable/extensible custom_assets.json & fallback script.md aktif.")
PY_5D

# 5E. Hubungkan custom_assets.json pada branch state di .github/workflows/produce-episode.yml
python3 - << 'PY_5E'
import pathlib, sys

wf_path = pathlib.Path(".github/workflows/produce-episode.yml")
src = wf_path.read_text(encoding="utf-8")

fetch_old = '          git archive origin/state "episodes/ep$EP" 2>/dev/null | tar -x -C workspace || true'
fetch_new = '''          git archive origin/state "episodes/ep$EP" 2>/dev/null | tar -x -C workspace || true
          git show origin/state:custom_assets.json > workspace/custom_assets.json 2>/dev/null || true'''

step1_old = '          run_step "1_generate_script_vo" python pipeline/1_generate_script_vo.py --episode "$EP" --topic "$TOPIC" --script-file "$MD_IN" --vo-file "$VO_IN" --outdir "$OUTDIR"'
step1_new = '          run_step "1_generate_script_vo" python pipeline/1_generate_script_vo.py --episode "$EP" --topic "$TOPIC" --script-file "$MD_IN" --vo-file "$VO_IN" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR"'

step4_old = '          run_step "4_render_frames" node pipeline/4_render_frames.js --html "master-base/index.html" --registry "master-base/assets_library.json" --outdir "$OUTDIR" --submode "word_pill" --mode "$MODE"'
step4_new = '          run_step "4_render_frames" node pipeline/4_render_frames.js --html "master-base/index.html" --registry "master-base/assets_library.json" --custom-registry "workspace/custom_assets.json" --outdir "$OUTDIR" --submode "word_pill" --mode "$MODE"'

save_old = '          cp workspace/episodes/ep$EP/*.{md,srt,json} "/tmp/state-tree/episodes/ep$EP/" 2>/dev/null || true'
save_new = '''          cp workspace/episodes/ep$EP/*.{md,srt,json} "/tmp/state-tree/episodes/ep$EP/" 2>/dev/null || true
          [ -f workspace/custom_assets.json ] && cp workspace/custom_assets.json /tmp/state-tree/custom_assets.json || true'''

for old, new, label in (
    (fetch_old, fetch_new, "fetch custom_assets.json"),
    (step1_old, step1_new, "step 1 --custom-registry"),
    (step4_old, step4_new, "step 4 --custom-registry"),
    (save_old, save_new, "save custom_assets.json"),
):
    if old not in src and new not in src:
        print(f"[ERR] Pola '{label}' tidak ditemukan di produce-episode.yml", file=sys.stderr)
        sys.exit(1)
    if new not in src:
        src = src.replace(old, new, 1)

wf_path.write_text(src, encoding="utf-8")
print("[OK] produce-episode.yml: sinkronisasi custom_assets.json pada branch state terhubung.")
PY_5E

# 5F. Validasi preflight lokal di main, lalu daftarkan Ep. 020 ke branch state (--no-verify agar pre-push main tidak jalan di worktree state)
bash scripts/preflight.sh

TMP_STATE=$(mktemp -d)
cleanup_state() {
  git worktree remove -f "$TMP_STATE" 2>/dev/null || rm -rf "$TMP_STATE"
}
trap cleanup_state EXIT

git fetch origin state
git worktree add "$TMP_STATE" origin/state
mkdir -p "$TMP_STATE/episodes/ep020"
cp episodes/ep020/script.md "$TMP_STATE/episodes/ep020/input_script.md"
printf '{"episode":"020","stage":"waiting_vo","mode":"preview"}\n' > "$TMP_STATE/episodes/ep020/status.json"
printf '{"ep":"020","stage":"waiting_vo"}\n' > "$TMP_STATE/episodes/_active.json"
[ -f "$TMP_STATE/custom_assets.json" ] || printf '{"poses":{},"exprs":{},"shots":{},"bgPalettes":{},"props":{}}\n' > "$TMP_STATE/custom_assets.json"

(
  cd "$TMP_STATE"
  git config user.name "battery1persen-bot"
  git config user.email "bot@users.noreply.github.com"
  git add episodes/ep020 episodes/_active.json custom_assets.json
  git diff --cached --quiet || (git commit -m "chore(state): stage ep020 script waiting_vo & init custom_assets" && git push --no-verify origin HEAD:state)
)
echo "[OK] Branch state: Ep. #020 terdaftar (waiting_vo) & custom_assets.json siap."

```

## scripts/stages/stage_6.sh

```
#!/usr/bin/env bash
set -Eeuo pipefail

# 6A. Uji Lapis 1: Validasi Sintaks & Kontrak Lokal
echo "=== [6A] Validasi Preflight Lokal ==="
bash scripts/preflight.sh

# 6B. Uji Lapis 2: Golden Test Parity (< 0.5%) jika Playwright tersedia di lokal
echo "=== [6B] Cek Golden Test Visual Parity ==="
if [ -f "tests/golden/test_visual_parity.js" ] && node -e 'require.resolve("playwright")' 2>/dev/null; then
  node tests/golden/test_visual_parity.js
  echo "[OK] Golden Test Visual Parity (< 0.5%) lulus di lokal."
else
  echo "[INFO] Playwright tidak terpasang di Termux lokal; Golden Test otomatis diverifikasi di GitHub Actions."
fi

# 6C. Audit Status & Artefak Episode 020 pada Branch state
echo "=== [6C] Audit Status & Sinkronisasi Episode 020 di Branch state ==="
git fetch origin state

STATUS_JSON=$(git show origin/state:episodes/ep020/status.json 2>/dev/null || echo "")
if [ -z "$STATUS_JSON" ]; then
  echo "[ERR] episodes/ep020/status.json belum ditemukan di branch state." >&2
  exit 1
fi
echo "[INFO] Status Ep. 020 di branch state: $STATUS_JSON"

if git show origin/state:custom_assets.json >/dev/null 2>&1; then
  echo "[OK] custom_assets.json terverifikasi ada di branch state."
else
  echo "[WARN] custom_assets.json belum ditemukan di branch state."
fi

STAGE_VAL=$(python3 -c 'import json, sys; print(json.loads(sys.argv[1]).get("stage", ""))' "$STATUS_JSON")

if [ "$STAGE_VAL" = "waiting_vo" ]; then
  echo ""
  echo "⏳ [MENUNGGU VO] Naskah Episode 020 sudah siap di branch state (stage: waiting_vo)."
  echo "👉 Silakan unggah file rekaman suara (vo.wav / audio Riko) melalui Bot Telegram sekarang."
  echo "   Setelah GitHub Actions selesai merender Preview, jalankan kembali: bash scripts/run_ep020_stages.sh 6"
  exit 0
fi

# Jika stage sudah preview_ready atau completed, tarik metadata & validasi kontrak subtitle/durasi
mkdir -p workspace/episodes/ep020
git archive origin/state "episodes/ep020" | tar -x -C workspace

python3 - << 'PY_6C'
import json, pathlib, re, sys

ep_dir = pathlib.Path("workspace/episodes/ep020")
meta_p = ep_dir / "meta.json"
srt_p = ep_dir / "subtitles.srt"
words_p = ep_dir / "words.json"

for req in (meta_p, srt_p, words_p):
    if not req.is_file():
        print(f"[ERR] Artefak wajib belum ada di branch state: {req}", file=sys.stderr)
        sys.exit(1)

meta = json.loads(meta_p.read_text(encoding="utf-8"))
dur = float(meta.get("voDurationSec") or meta.get("duration_sec") or 0)
print(f"[INFO] Durasi VO terdeteksi: {dur:.2f} detik (target: 18-28 detik)")
if dur < 16.0 or dur > 32.0:
    print(f"[WARN] Durasi {dur:.2f}s berada di luar rentang ideal 18-28s.")

srt_text = srt_p.read_text(encoding="utf-8").strip()
blocks = [b.strip() for b in re.split(r"\n\s*\n", srt_text) if b.strip()]
for idx, blk in enumerate(blocks, 1):
    lines = blk.splitlines()
    if len(lines) < 3:
        continue
    text_lines = lines[2:]
    if len(text_lines) > 2:
        print(f"[ERR] Cue #{idx} memiliki {len(text_lines)} baris (maksimal 2 baris).", file=sys.stderr)
        sys.exit(1)
    for ln in text_lines:
        words = ln.strip().split()
        if len(words) > 3:
            print(f"[ERR] Cue #{idx} baris '{ln}' memiliki {len(words)} kata (maksimal 3 kata).", file=sys.stderr)
            sys.exit(1)
        if ln != ln.lower() or re.search(r"[^\w\s]", ln):
            print(f"[ERR] Cue #{idx} baris '{ln}' melanggar aturan huruf kecil tanpa tanda baca.", file=sys.stderr)
            sys.exit(1)

words_data = json.loads(words_p.read_text(encoding="utf-8"))
word_count = len(words_data) if isinstance(words_data, list) else len(words_data.get("words", []))
print(f"[OK] Audit Subtitle & ASR lulus: {len(blocks)} layar SRT (maks 2x3 kata, huruf kecil, tanpa tanda baca), {word_count} token kata.")
PY_6C

echo "[OK] Tahap 6 selesai: seluruh validasi preflight & artefak Preview Episode 020 lulus."

```

## scripts/stages/stage_7.sh

```
#!/usr/bin/env bash
set -euo pipefail

EP="${1:-021}"
EP_PAD=$(printf "%03d" "$((10#$EP))")

echo "=== [7A] Audit Status Ep. #${EP_PAD} di Branch state ==="
git fetch origin state
STATUS_JSON=$(git show "origin/state:episodes/ep${EP_PAD}/status.json" 2>/dev/null || echo "")
if [ -z "$STATUS_JSON" ]; then
  echo "[ERR] episodes/ep${EP_PAD}/status.json tidak ditemukan di branch state." >&2
  exit 1
fi
echo "[OK] Status Ep. #${EP_PAD} (state): ${STATUS_JSON}"

META_JSON=$(git show "origin/state:episodes/ep${EP_PAD}/meta.json" 2>/dev/null || echo "{}")
TITLE=$(python3 -c 'import json, sys; d=json.loads(sys.argv[1]); print(d.get("episodeTitle", "Episode " + sys.argv[2]))' "$META_JSON" "$EP_PAD")
DUR=$(python3 -c 'import json, sys; d=json.loads(sys.argv[1]); print(d.get("voDurationSec", "-"))' "$META_JSON")

echo "=== [7B] Buat Checklist Rilis & Validasi TikTok Ep. #${EP_PAD} ==="
mkdir -p "episodes/ep${EP_PAD}"
cat << MD_EOF > "episodes/ep${EP_PAD}/tiktok_checklist.md"
# Checklist Rilis & Validasi Final — Episode #${EP_PAD}

- **Judul Episode:** ${TITLE}
- **Durasi VO:** ${DUR} detik
- **Target Spesifikasi Output:** MP4 H.264 (\`1080x1920\`, \`30 fps\`, \`CRF 16\`, audio AAC + BGM/SFX bed)
- **Mode Subtitle:** \`clean_srt\` (maks. 2 baris × 3 kata per layar, sinkron timestamp kata)

## 1. Validasi Pra-Unggah (Setelah File \`battery1persen_ep${EP_PAD}.mp4\` Diterima di Telegram)
- [ ] Resolusi vertikal \`1080x1920\` penuh tanpa *black bar* samping/atas-bawah.
- [ ] Seluruh properti pintar (\`custom_assets.json\`) muncul proporsional dan tidak terpotong batas aman 9:16.
- [ ] Subtitle tidak menabrak UI bawah TikTok (judul/deskripsi) maupun ikon kanan (like/komen/share).
- [ ] Keseimbangan volume VO Riko jernih di atas BGM & SFX.

## 2. Langkah Pemicu Render Full (Opsi 7A)
1. Buka Bot Telegram **battery1persen**.
2. Tekan tombol **✅ Setuju · Render Full** pada pesan Preview Ep. #${EP_PAD} (atau tekan **📋 Cek Episode** → **🚀 Full Ep. #${EP_PAD}**).
3. Tunggu notifikasi \`✅ Ep. #${EP_PAD} · Render Full — Selesai\` dan unduh file MP4 finalnya.
MD_EOF

echo "[OK] Checklist tersimpan di episodes/ep${EP_PAD}/tiktok_checklist.md"

```

## tests/golden/generate_golden.js

```
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const GOLDEN_TIMESTAMPS = [0.5, 3.0, 7.5, 10.5, 13.0, 16.0, 18.0];
const FPS = 30;
const TARGET_FRAMES = new Map(GOLDEN_TIMESTAMPS.map(t => [Math.round(t * FPS), t]));
const MAX_FRAME = Math.max(...TARGET_FRAMES.keys());

(async () => {
  const refHtmlPath = path.resolve('reference/battery1persen_Master_Base_Studio_v6.html');
  const fontPath = path.resolve('master-base/fonts/PatrickHand-Regular.ttf');
  const outDir = path.resolve('tests/golden');
  fs.mkdirSync(outDir, { recursive: true });

  const fontBase64 = fs.readFileSync(fontPath).toString('base64');
  const localFontCss = `
    @font-face {
      font-family: 'Patrick Hand';
      src: url('data:font/ttf;base64,${fontBase64}') format('truetype');
      font-weight: 100 900;
      font-style: normal;
      font-display: block;
    }
  `;

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const context = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();

  // Arahkan permintaan Google Fonts di HTML referensi ke font lokal agar deterministik 100%
  await page.route('**://[fonts.googleapis.com/](https://fonts.googleapis.com/)**', route => {
    route.fulfill({ status: 200, contentType: 'text/css', body: localFontCss });
  });
  await page.route('**://[fonts.gstatic.com/](https://fonts.gstatic.com/)**', route => route.abort());

  await page.goto('file://' + refHtmlPath, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.initEpisode({ fps: 30, voDurationSec: 18.60 });
  });

  for (let i = 0; i <= MAX_FRAME; i++) {
    const dataUrl = await page.evaluate(({ idx, rate, capture }) => {
      window.renderFrameAt(idx, rate);
      if (!capture) return null;
      return document.getElementById('stage').toDataURL('image/png');
    }, { idx: i, rate: FPS, capture: TARGET_FRAMES.has(i) });

    if (dataUrl) {
      const t = TARGET_FRAMES.get(i);
      const fname = `golden_t${t.toFixed(1).replace('.', '_')}.png`;
      fs.writeFileSync(
        path.join(outDir, fname),
        Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
      );
      console.log(`[GOLDEN] Tersimpan ${fname} (frame ${i}, t=${t.toFixed(1)}s)`);
    }
  }

  await browser.close();
})();

```

## tests/golden/test_visual_parity.js

```
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const _pm = require('pixelmatch');
const pixelmatch = _pm.default || _pm;
const { chromium } = require('playwright');

const GOLDEN_TIMESTAMPS = [0.5, 3.0, 7.5, 10.5, 13.0, 16.0, 18.0];
const FPS = 30;
const TARGET_FRAMES = new Map(GOLDEN_TIMESTAMPS.map(t => [Math.round(t * FPS), t]));
const MAX_FRAME = Math.max(...TARGET_FRAMES.keys());
const MAX_DIFF_PERCENT = 0.5;

(async () => {
  const htmlPath = path.resolve('master-base/index.html');
  const goldenDir = path.resolve('tests/golden');
  const diffDir = path.join(goldenDir, 'diffs');
  fs.mkdirSync(diffDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const context = await browser.newContext({
    viewport: { width: 540, height: 960 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();

  await page.goto('file://' + htmlPath, { waitUntil: 'load' });
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    window.initEpisode({ fps: 30, voDurationSec: 18.60 });
    return document.fonts.check('bold 38px "Patrick Hand"');
  });
  console.log(`[INFO] Patrick Hand font loaded: ${fontLoaded}`);

  let allPassed = true;

  for (let i = 0; i <= MAX_FRAME; i++) {
    const dataUrl = await page.evaluate(({ idx, rate, capture }) => {
      window.renderFrameAt(idx, rate);
      if (!capture) return null;
      return document.getElementById('stage').toDataURL('image/png');
    }, { idx: i, rate: FPS, capture: TARGET_FRAMES.has(i) });

    if (!dataUrl) continue;

    const t = TARGET_FRAMES.get(i);
    const tag = `t${t.toFixed(1).replace('.', '_')}`;
    const goldenPath = path.join(goldenDir, `golden_${tag}.png`);
    if (!fs.existsSync(goldenPath)) {
      throw new Error(`Golden PNG tidak ditemukan: ${goldenPath}`);
    }

    const imgGolden = PNG.sync.read(fs.readFileSync(goldenPath));
    const imgActual = PNG.sync.read(Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    const { width, height } = imgGolden;
    const diffPng = new PNG({ width, height });

    const diffPixels = pixelmatch(imgGolden.data, imgActual.data, diffPng.data, width, height, {
      threshold: 0.1
    });
    const totalPixels = width * height;
    const diffPercent = (diffPixels / totalPixels) * 100;
    const pass = diffPercent < MAX_DIFF_PERCENT;

    console.log(
      `[${pass ? 'PASS' : 'FAIL'}] t=${t.toFixed(1)}s (frame ${i}): diff=${diffPercent.toFixed(4)}% (${diffPixels}/${totalPixels} px)`
    );

    if (!pass) {
      allPassed = false;
      fs.writeFileSync(path.join(diffDir, `diff_${tag}.png`), PNG.sync.write(diffPng));
    }
  }

  await browser.close();
  if (!allPassed) {
    console.error(`[FATAL] Golden Test GAGAL: selisih piksel melebihi batas ${MAX_DIFF_PERCENT}%`);
    process.exit(1);
  }
  console.log('[OK] Semua 7 frame Golden Test LULUS (< 0.5% selisih piksel).');
})();

```

## worker.js

```
export default {
  async fetch(req, env, ctx) {
    if (req.method !== "POST") return new Response("OK");
    if (!env.WEBHOOK_SECRET || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
      return new Response("Forbidden", { status: 403 });
    }
    const update = await req.json();
    ctx.waitUntil(handle(update, env));
    return new Response("OK");
  },
};

const MENU = {
  inline_keyboard: [[
    { text: "📋 Cek Episode", callback_data: "cek_episode" },
    { text: "📊 Status Actions", callback_data: "status" },
  ]],
};

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
};

const fmtWib = (iso) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} WIB`;
};

const fmtDur = (startIso, endIso) => {
  if (!startIso) return "0d";
  const sec = Math.max(0, Math.round((new Date(endIso || Date.now()) - new Date(startIso)) / 1000));
  return sec < 60 ? `${sec}d` : `${Math.floor(sec / 60)}m ${sec % 60}d`;
};

async function handle(update, env) {
  const cb = update.callback_query;
  const msg = cb ? cb.message : update.message;
  if (!msg) return;
  const chat = String(msg.chat.id);

  const tg = async (method, body) => {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.json();
  };
  const say = (text, reply_markup = MENU) => tg("sendMessage", { chat_id: chat, text, reply_markup });

  if (cb) await tg("answerCallbackQuery", { callback_query_id: cb.id });

  const allowed = (env.ALLOWED_CHAT_IDS || "").split(",").map((x) => x.trim());
  if (!allowed.includes(chat)) return say(`⛔ Akses ditolak. Chat ID Anda: ${chat}`);

  const gh = async (path, method = "GET", body) => {
    const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.GITHUB_PAT}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "tg-worker",
      },
      body: body && JSON.stringify(body),
    });
    if (!r.ok && !(method === "GET" && r.status === 404)) {
      throw new Error(`GitHub ${r.status} pada ${method} ${path.split("?")[0]}`);
    }
    return r.status === 204 || r.status === 404 ? null : r.json();
  };

  const putStateText = async (path, text, message) => {
    const old = await gh(`${path}?ref=state`);
    const bytes = new TextEncoder().encode(text);
    await gh(path, "PUT", { message, content: toB64(bytes), branch: "state", sha: old?.sha });
  };

  const putStateBin = async (path, arrayBuf, message) => {
    const old = await gh(`${path}?ref=state`);
    await gh(path, "PUT", { message, content: toB64(arrayBuf), branch: "state", sha: old?.sha });
  };

  const getStateText = async (path) => {
    const res = await gh(`${path}?ref=state`);
    if (!res?.content) return null;
    const bin = atob(res.content.replace(/\n/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };

  const getStateJson = async (path) => {
    const txt = await getStateText(path);
    return txt ? JSON.parse(txt) : null;
  };

  const getRunStepInfo = async (runId) => {
    const jd = await gh(`/actions/runs/${runId}/jobs`);
    const steps = jd?.jobs?.[0]?.steps || [];
    const active = steps.find((st) => st.status === "in_progress");
    const failed = steps.find((st) => st.conclusion === "failure");
    return { activeStep: active?.name || "", failedStep: failed?.name || "" };
  };

  const getEpisodeNums = async () => {
    const items = await gh("/contents/episodes?ref=state");
    const nums = (Array.isArray(items) ? items : [])
      .map((x) => x.name.match(/^ep(\d+)$/)?.[1])
      .filter(Boolean)
      .map((n) => parseInt(n, 10))
      .sort((a, b) => a - b);
    const latest = nums.length ? nums[nums.length - 1] : 0;
    return {
      nums,
      latestEp: String(latest).padStart(3, "0"),
      nextEp: String(latest + 1).padStart(3, "0"),
    };
  };

  const triggerRender = async (ep, mode, topic = "") => {
    await putStateText(
      `/contents/episodes/ep${ep}/status.json`,
      JSON.stringify({ episode: ep, stage: mode === "preview" ? "rendering_preview" : "rendering_full", mode }),
      `state(ep${ep}): stage ${mode}`
    );
    await putStateText(
      "/contents/episodes/_active.json",
      JSON.stringify({ ep, stage: mode === "preview" ? "rendering_preview" : "rendering_full" }),
      `state: active ep${ep}`
    );
    await gh("/dispatches", "POST", {
      event_type: "produce_episode",
      client_payload: { episode_id: ep, mode, topic, chat_id: chat },
    });
  };

  const download = async (fileId) => {
    const info = await tg("getFile", { file_id: fileId });
    if (!info.ok) throw new Error("File gagal diambil (maksimal 20 MB)");
    const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${info.result.file_path}`);
    return r.arrayBuffer();
  };

  try {
    const rawText = cb ? cb.data : (msg.text || msg.caption || "").trim();
    const audio = !cb ? (msg.voice || msg.audio || (msg.document && !/\.md$|\.txt$/i.test(msg.document.file_name || "") ? msg.document : null)) : null;
    const docScript = !cb && msg.document && /\.md$|\.txt$/i.test(msg.document.file_name || "") ? msg.document : null;

    if (rawText === "status" || /^\/status\b/i.test(rawText)) {
      const d = await gh("/actions/runs?per_page=25");
      const runs = d?.workflow_runs || [];
      const prodRuns = runs.filter((r) => (r.path || "").endsWith("/produce-episode.yml")).slice(0, 4);

      const prodLines = [];
      let latestFailed = null;

      for (const r of prodRuns) {
        const title = (r.display_title || r.name || "").replace(/^🎬\s*/, "") || `Run #${r.run_number}`;
        const tStart = r.run_started_at || r.created_at;
        const wib = fmtWib(tStart);
        if (r.status === "in_progress") {
          const { activeStep } = await getRunStepInfo(r.id);
          prodLines.push(`• ⏳ ${title} — Berjalan${activeStep ? ` (${activeStep})` : ""} · ${fmtDur(tStart)} (${wib})`);
        } else if (r.status === "queued") {
          prodLines.push(`• ⏳ ${title} — Antre · ${fmtDur(tStart)} (${wib})`);
        } else if (r.conclusion === "success") {
          prodLines.push(`• ✅ ${title} — Selesai · ${fmtDur(tStart, r.updated_at)} (${wib})`);
        } else if (r.conclusion === "failure") {
          const { failedStep } = await getRunStepInfo(r.id);
          prodLines.push(`• ❌ ${title} — Gagal${failedStep ? ` (${failedStep})` : ""} · ${fmtDur(tStart, r.updated_at)} (${wib})`);
          if (!latestFailed) latestFailed = r;
        } else {
          prodLines.push(`• 🛑 ${title} — Dibatalkan · ${fmtDur(tStart, r.updated_at)} (${wib})`);
        }
      }

      const sysBadge = (suffix, wfName, label) => {
        const sr = runs.find((r) => (r.path || "").endsWith(suffix) || r.name === wfName);
        if (!sr) return `${label} -`;
        const ic = sr.conclusion === "success" ? "✅" : sr.conclusion === "failure" ? "❌" : "⏳";
        return `${label} #${sr.run_number} ${ic}`;
      };
      const sysLine = `⚙️ Sistem: ${sysBadge("/deploy-worker.yml", "Deploy Worker", "Bot")} · ${sysBadge("/golden-test.yml", "Syntax & Contract Guard", "Guard")} · ${sysBadge("/bundle-repo.yml", "Auto Bundle Repo", "Bundle")}`;

      const kbRows = [];
      if (latestFailed) {
        const epMatch = (latestFailed.display_title || latestFailed.name || "").match(/#(\d+)/)?.[1] || "000";
        kbRows.push([{ text: "🔍 Detail Log Error", callback_data: `errlog:${latestFailed.id}:${epMatch}` }]);
      }
      kbRows.push([
        { text: "📋 Cek Episode", callback_data: "cek_episode" },
        { text: "📊 Status Actions", callback_data: "status" },
      ]);

      return say(
        `🎬 Status Produksi Video\n${prodLines.join("\n") || "• Belum ada riwayat produksi."}\n\n${sysLine}`,
        { inline_keyboard: kbRows }
      );
    }

    const cbErrLog = rawText.match(/^errlog:(\d+):(\d+)$/);
    if (cbErrLog) {
      const runId = cbErrLog[1];
      const ep = cbErrLog[2].padStart(3, "0");
      const runInfo = await gh(`/actions/runs/${runId}`);
      const { failedStep } = await getRunStepInfo(runId);
      const errTxt = ep !== "000" ? await getStateText(`/contents/episodes/ep${ep}/error_detail.txt`) : null;
      const snippet = (errTxt || "Catatan error lokal tidak tersedia. Buka tautan log GitHub di bawah.").trim().slice(0, 2800);
      const runUrl = runInfo?.html_url || `https://github.com/${env.GITHUB_REPO}/actions/runs/${runId}`;
      return say(
        `🔍 Detail Error Ep. #${ep}\n• Tahap Gagal: ${failedStep || "Tidak diketahui"}\n• Penyebab:\n${snippet}\n\n🔗 Log Lengkap GitHub:\n${runUrl}`
      );
    }

    if (rawText === "cek_episode" || /^\/(episode|cek)\b/i.test(rawText)) {
      const { nums, latestEp, nextEp } = await getEpisodeNums();
      const recent = nums.slice(-5).reverse();
      const rows = [];
      const stageLabel = {
        completed: "Selesai (Full)",
        preview_ready: "Preview Siap",
        rendering_preview: "Sedang Render Preview",
        rendering_full: "Sedang Render Full",
        waiting_vo: "Menunggu File vo.wav",
        failed: "Gagal",
        cancelled: "Dibatalkan",
        archived: "Tersimpan",
      };
      for (const n of recent) {
        const ep = String(n).padStart(3, "0");
        const st = await getStateJson(`/contents/episodes/ep${ep}/status.json`);
        const stage = st?.stage || "archived";
        const icon = stage === "completed" ? "✅" : stage === "preview_ready" ? "👀" : stage === "failed" ? "❌" : stage === "cancelled" ? "🛑" : "⏳";
        rows.push(`${icon} Ep. #${ep} — ${stageLabel[stage] || stage}`);
      }
      const kb = {
        inline_keyboard: [
          latestEp !== "000" ? [
            { text: `👀 Preview Ep. #${latestEp}`, callback_data: `repreview:${latestEp}` },
            { text: `🚀 Full Ep. #${latestEp}`, callback_data: `approve:${latestEp}` },
          ] : [],
          [
            { text: "📋 Cek Episode", callback_data: "cek_episode" },
            { text: "📊 Status Actions", callback_data: "status" },
          ],
        ].filter((r) => r.length),
      };
      return say(`📂 Daftar Episode Terakhir:\n${rows.join("\n") || "Belum ada episode."}\n\n➕ Episode baru berikutnya: #${nextEp}\nKirim /narasi + skrip + lampiran vo.wav`, kb);
    }

    const cbApprove = rawText.match(/^approve:(\d+)$/);
    if (cbApprove) {
      const ep = cbApprove[1].padStart(3, "0");
      await triggerRender(ep, "full");
      return say(`🚀 Ep. #${ep} · Render Full — Dimulai (1080x1920 30fps + BGM/SFX)...`);
    }

    const cbRepreview = rawText.match(/^repreview:(\d+)$/);
    if (cbRepreview) {
      const ep = cbRepreview[1].padStart(3, "0");
      await triggerRender(ep, "preview");
      return say(`🔄 Ep. #${ep} · Preview — Dimulai ulang...`);
    }

    const cbRevise = rawText.match(/^revise:(\d+)$/);
    if (cbRevise) {
      const ep = cbRevise[1].padStart(3, "0");
      return say(`✏️ Pilih bagian yang ingin direvisi pada Ep. #${ep}:`, {
        inline_keyboard: [
          [
            { text: "📝 Revisi Naskah", callback_data: `rev_script:${ep}` },
            { text: "🎨 Revisi Visual", callback_data: `rev_visual:${ep}` },
          ],
          [
            { text: "🎙️ Revisi Audio", callback_data: `rev_audio:${ep}` },
            { text: "🔄 Render Ulang Preview", callback_data: `repreview:${ep}` },
          ],
        ],
      });
    }

    const cbRevMode = rawText.match(/^rev_(script|visual|audio):(\d+)$/);
    if (cbRevMode) {
      const kind = cbRevMode[1];
      const ep = cbRevMode[2].padStart(3, "0");
      const stage = `revising_${kind}`;
      await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage }), `state(ep${ep}): ${stage}`);
      await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage }), `state: active ${stage}`);
      if (kind === "audio") {
        return say(`🎙️ Kirim file vo.wav baru untuk Ep. #${ep} sekarang (naskah lama tetap dipakai).`);
      }
      if (kind === "visual") {
        return say(`🎨 Kirim skrip dengan tag [POSE] [SHOT] [BG] [PROP] yang sudah diperbaiki untuk Ep. #${ep} (audio VO lama tetap dipakai).`);
      }
      return say(`📝 Kirim teks narasi/skrip revisi untuk Ep. #${ep} sekarang (audio VO lama tetap dipakai).`);
    }

    const cbReject = rawText.match(/^reject:(\d+)$/);
    if (cbReject) {
      const ep = cbReject[1].padStart(3, "0");
      const runsData = await gh("/actions/runs?per_page=10");
      for (const r of runsData?.workflow_runs || []) {
        if ((r.path || "").endsWith("/produce-episode.yml") && (r.status === "in_progress" || r.status === "queued")) {
          await gh(`/actions/runs/${r.id}/cancel`, "POST");
        }
      }
      await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage: "cancelled" }), `state(ep${ep}): cancelled`);
      await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage: "cancelled" }), `state: active cancelled`);
      return say(`🛑 Ep. #${ep} ditolak & dihentikan. Proses render aktif telah dibatalkan.`);
    }

    const narasiM = rawText.match(/^\/narasi(?:@\w+)?(?:\s+(\d+))?(?:[^\S\r\n]*\r?\n([\s\S]+))?$/i);
    if (narasiM) {
      const { nextEp } = await getEpisodeNums();
      const ep = narasiM[1] ? narasiM[1].padStart(3, "0") : nextEp;
      let scriptBody = (narasiM[2] || "").trim();
      if (docScript) scriptBody = new TextDecoder().decode(await download(docScript.file_id)).trim();

      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, scriptBody + "\n", `state(ep${ep}): narasi script`);
      }
      if (audio) {
        await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): narasi vo`);
        await triggerRender(ep, "preview");
        return say(`🎬 Naskah & VO Ep. #${ep} diterima! Menjalankan Preview...`);
      }
      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/status.json`, JSON.stringify({ episode: ep, stage: "waiting_vo" }), `state(ep${ep}): waiting_vo`);
        await putStateText("/contents/episodes/_active.json", JSON.stringify({ ep, stage: "waiting_vo" }), `state: active waiting_vo`);
        return say(`📝 Naskah Ep. #${ep} tersimpan! Sekarang kirim lampiran vo.wav untuk memulai Preview.`);
      }
      return say(`Format:\n/narasi\n<isi skrip lengkap>\n+ lampiran vo.wav (bisa dalam 1 pesan atau kirim skrip dulu lalu vo.wav).`);
    }

    const active = await getStateJson("/contents/episodes/_active.json");
    if (active?.ep && audio && ["waiting_vo", "revising_audio"].includes(active.stage) && !/^\/(vo|produksi|naskah)\b/i.test(rawText)) {
      const ep = active.ep;
      await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): vo attached`);
      await triggerRender(ep, "preview");
      return say(`🎙️ Audio VO untuk Ep. #${ep} diterima! Menjalankan Preview...`);
    }

    if (active?.ep && !audio && ["revising_script", "revising_visual"].includes(active.stage) && !rawText.startsWith("/")) {
      const ep = active.ep;
      const scriptBody = docScript ? new TextDecoder().decode(await download(docScript.file_id)).trim() : rawText;
      if (scriptBody) {
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, scriptBody + "\n", `state(ep${ep}): ${active.stage}`);
        await triggerRender(ep, "preview");
        return say(`✏️ Revisi Ep. #${ep} disimpan! Menjalankan ulang preview render rendah...`);
      }
    }

    const m = rawText.match(/^\/(produksi|naskah|vo)(?:@\w+)?\s+(\d+)(?:[^\S\r\n]*\|[^\S\r\n]*topik:\s*([^\r\n]+))?(?:[^\S\r\n]*\r?\n([\s\S]+))?$/i);
    if (m) {
      const cmd = m[1].toLowerCase();
      const ep = m[2].padStart(3, "0");
      if (cmd === "vo") {
        if (!audio) return say(`Lampirkan audio dengan caption /vo ${ep}`);
        await putStateBin(`/contents/episodes/ep${ep}/input_vo.bin`, await download(audio.file_id), `state(ep${ep}): vo via telegram`);
        await triggerRender(ep, "preview");
        return say(`🎙️ Audio Ep. #${ep} tersimpan, preview cepat dimulai.`);
      }
      if (cmd === "naskah") {
        const script = docScript ? new TextDecoder().decode(await download(docScript.file_id)).trim() : (m[4] || "").trim();
        if (!script) return say(`Isi naskah di baris berikutnya atau lampirkan file .md.`);
        await putStateText(`/contents/episodes/ep${ep}/input_script.md`, script + "\n", `state(ep${ep}): script via telegram`);
        await triggerRender(ep, "preview");
        return say(`📝 Naskah Ep. #${ep} tersimpan, preview cepat dimulai.`);
      }
      const topic = (m[3] || "").trim();
      await triggerRender(ep, "full", topic);
      return say(`🚀 Render FULL Ep. #${ep} dimulai.`);
    }

    const { nextEp } = await getEpisodeNums();
    return say(`Perintah Utama:\n/narasi (otomatis Ep. #${nextEp})\n<tempel skrip Google VO Generator>\n+ lampiran vo.wav\n\n(Bisa dikirim sekaligus dalam 1 pesan, atau kirim skrip dulu lalu kirim vo.wav di pesan berikutnya.)`);
  } catch (e) {
    return say(`❌ ${e.message}`);
  }
}

```

## wrangler.toml

```
name = "battery1persen-bot"
main = "worker.js"
compatibility_date = "2026-01-01"
keep_vars = true

```

