#!/usr/bin/env bash
set -e
echo "[1/3] Cek JSON..."
python -m json.tool master-base/assets_library.json > /dev/null
echo "[2/3] Cek Sintaks Python..."
find pipeline scripts -name "*.py" -exec python -m py_compile {} +
echo "[3/3] Cek Sintaks JavaScript..."
find master-base pipeline -maxdepth 3 -name "*.js" -not -path "*/node_modules/*" -exec node --check {} +
echo "[PASS] Semua modul valid & siap push!"
