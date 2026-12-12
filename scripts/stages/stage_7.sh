#!/usr/bin/env bash
set -Eeuo pipefail

echo "=== [7A] Validasi Preflight & Kesiapan Produksi Full ==="
bash scripts/preflight.sh
node --check worker.js

echo "=== [7B] Audit Status Episode 020 di Branch state ==="
git fetch origin state
STATUS_JSON=$(git show origin/state:episodes/ep020/status.json 2>/dev/null || echo "")
if [ -z "$STATUS_JSON" ]; then
  echo "[ERR] episodes/ep020/status.json tidak ditemukan di branch state." >&2
  exit 1
fi
echo "[INFO] Status Ep. 020 saat ini: $STATUS_JSON"

echo "=== [7C] Susun Checklist Validasi Kualitas & TikTok (episodes/ep020/tiktok_checklist.md) ==="
mkdir -p episodes/ep020
cat << 'CHECK_EOF' > episodes/ep020/tiktok_checklist.md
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
CHECK_EOF
echo "[OK] Checklist ditulis ke episodes/ep020/tiktok_checklist.md"

echo "=== [7D] Langkah Pemicu Render Final Full (1080x1920 30fps) ==="
echo "[OK] Tahap 7 siap: silakan tekan tombol 'Setujui & Render Full' pada pesan Preview Ep. #020 di Bot Telegram"
echo "     (atau jalankan workflow 'Produce Episode' dengan episode=020 dan mode=full)."
