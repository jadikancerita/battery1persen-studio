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
