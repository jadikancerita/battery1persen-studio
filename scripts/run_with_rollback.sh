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
