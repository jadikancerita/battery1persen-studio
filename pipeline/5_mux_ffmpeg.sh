#!/usr/bin/env bash
set -euo pipefail

EP="$1"
OUTDIR="$2"
FRAMES_DIR="$OUTDIR/frames"
VO_WAV="$OUTDIR/vo.wav"
OUT_MP4="$OUTDIR/battery1persen_ep${EP}.mp4"
OUT_WEBM="$OUTDIR/battery1persen_ep${EP}.webm"

ffmpeg -y \
  -framerate 30 \
  -i "$FRAMES_DIR/frame_%06d.png" \
  -i "$VO_WAV" \
  -c:v libx264 \
  -preset medium \
  -crf 18 \
  -pix_fmt yuv420p \
  -c:a aac \
  -b:a 192k \
  -movflags +faststart \
  -shortest \
  "$OUT_MP4"

if [ "${ENABLE_WEBM:-0}" = "1" ]; then
  ffmpeg -y \
    -framerate 30 \
    -i "$FRAMES_DIR/frame_%06d.png" \
    -i "$VO_WAV" \
    -c:v libvpx-vp9 \
    -crf 30 \
    -b:v 0 \
    -c:a libopus \
    -b:a 128k \
    -shortest \
    "$OUT_WEBM"
fi

rm -rf "$FRAMES_DIR"
echo "[OK] Muxing selesai -> $OUT_MP4"
