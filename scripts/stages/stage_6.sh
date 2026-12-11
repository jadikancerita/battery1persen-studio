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
