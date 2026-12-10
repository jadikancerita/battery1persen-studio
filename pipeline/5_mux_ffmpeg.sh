#!/usr/bin/env bash
set -euo pipefail

EP="$1"
OUTDIR="$2"
FRAMES_DIR="$OUTDIR/frames"
VO_WAV="$OUTDIR/vo.wav"
BED_WAV="$OUTDIR/bgm_sfx_bed.wav"
OUT_MP4="$OUTDIR/battery1persen_ep${EP}.mp4"
OUT_WEBM="$OUTDIR/battery1persen_ep${EP}.webm"

if [ "${ENABLE_BGM_SFX:-1}" = "1" ] && [ -f "pipeline/5_5_audio_designer.py" ]; then
  python pipeline/5_5_audio_designer.py --outdir "$OUTDIR" || true
fi

if [ -f "$BED_WAV" ]; then
  ffmpeg -y -framerate 30 -i "$FRAMES_DIR/frame_%06d.png" -i "$VO_WAV" -i "$BED_WAV" \
    -filter_complex "[1:a][2:a]amix=inputs=2:duration=first:normalize=0[aout]" \
    -map 0:v:0 -map "[aout]" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
else
  ffmpeg -y -framerate 30 -i "$FRAMES_DIR/frame_%06d.png" -i "$VO_WAV" \
    -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
fi

if [ "${ENABLE_WEBM:-0}" = "1" ]; then
  ffmpeg -y -framerate 30 -i "$FRAMES_DIR/frame_%06d.png" -i "$VO_WAV" \
    -c:v libvpx-vp9 -crf 30 -b:v 0 -c:a libopus -b:a 128k -shortest "$OUT_WEBM"
fi

rm -rf "$FRAMES_DIR" "$BED_WAV"
echo "[OK] Muxing selesai -> $OUT_MP4"
