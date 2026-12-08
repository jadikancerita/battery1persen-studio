#!/usr/bin/env bash
set -euo pipefail
ffmpeg -y -i "$2/visual_raw.mp4" -i "$2/vo.wav" -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -profile:v high -level 4.2 -pix_fmt yuv420p -crf 18 -preset medium \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$2/battery1persen_$1.mp4"
rm -f "$2/visual_raw.mp4"
