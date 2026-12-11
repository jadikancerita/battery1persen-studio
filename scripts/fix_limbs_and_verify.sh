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
