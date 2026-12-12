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
