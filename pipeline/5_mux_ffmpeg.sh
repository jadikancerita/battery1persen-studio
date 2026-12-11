#!/usr/bin/env bash
set -euo pipefail

EP="$1"
OUTDIR="$2"
MODE="${3:-full}"
RAW_MP4="$OUTDIR/visual_raw.mp4"
VO_WAV="$OUTDIR/vo.wav"
BED_WAV="$OUTDIR/bgm_sfx_bed.wav"

[ -f "$RAW_MP4" ] || { echo "[FATAL] File visual tidak ditemukan: $RAW_MP4" >&2; exit 1; }
[ -f "$VO_WAV" ] || { echo "[FATAL] File audio VO tidak ditemukan: $VO_WAV" >&2; exit 1; }

if [ "$MODE" = "preview" ]; then
  OUT_MP4="$OUTDIR/preview_ep${EP}.mp4"
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" \
    -map 0:v:0 -map 1:a:0 -c:v copy \
    -c:a aac -b:a 96k -movflags +faststart -shortest "$OUT_MP4"
  rm -rf "$OUTDIR/frames" "$RAW_MP4"
  echo "[OK] Preview muxing selesai -> $OUT_MP4"
  exit 0
fi

OUT_MP4="$OUTDIR/battery1persen_ep${EP}.mp4"
if [ "${ENABLE_BGM_SFX:-1}" = "1" ] && [ -f "pipeline/5_5_audio_designer.py" ]; then
  python pipeline/5_5_audio_designer.py --outdir "$OUTDIR" || true
fi

if [ -f "$BED_WAV" ]; then
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" -i "$BED_WAV" \
    -filter_complex "[1:a][2:a]amix=inputs=2:duration=first:normalize=0[aout]" \
    -map 0:v:0 -map "[aout]" -c:v copy \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
else
  ffmpeg -y -i "$RAW_MP4" -i "$VO_WAV" \
    -map 0:v:0 -map 1:a:0 -c:v copy \
    -c:a aac -b:a 192k -movflags +faststart -shortest "$OUT_MP4"
fi

rm -rf "$OUTDIR/frames" "$RAW_MP4" "$BED_WAV"
echo "[OK] Muxing selesai -> $OUT_MP4"
