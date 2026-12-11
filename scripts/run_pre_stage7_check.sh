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
