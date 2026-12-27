#!/usr/bin/env bash
set -euo pipefail

ID1="7722107178168995082"
ID2="7722107754260761865"

URL1="https://sf11-cdn-tos.douyinstatic.com/obj/ies-music/7722107540666157887.mp3"
URL2="https://sf11-cdn-tos.douyinstatic.com/obj/ies-music/7722108040945961771.mp3"

OUT="${ID1} ${ID2} 29m 50s.mp3"

MAX_TOTAL_SEC=1790   # 29:50
SILENCE_SEC=15       # 15s silence after speedup
SAFETY_SEC=5         # cushion below 29:50

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

RAW1="$WORKDIR/raw1.mp3"
RAW2="$WORKDIR/raw2.mp3"
NORM1="$WORKDIR/norm1.wav"
NORM2="$WORKDIR/norm2.wav"

# Download with browser-like headers so CDN does not throttle or drop mid-stream
curl -fsSL -A "Mozilla/5.0" "$URL1" -o "$RAW1"
curl -fsSL -A "Mozilla/5.0" "$URL2" -o "$RAW2"

# Decode to uniform 44.1kHz stereo WAV so timestamps, sample rates, and channels match
ffmpeg -v error -y -i "$RAW1" -ar 44100 -ac 2 -c:a pcm_s16le "$NORM1"
ffmpeg -v error -y -i "$RAW2" -ar 44100 -ac 2 -c:a pcm_s16le "$NORM2"

get_duration() {
  ffprobe -v error -show_entries format=duration \
    -of default=noprint_wrappers=1:nokey=1 "$1"
}

DUR1=$(get_duration "$NORM1")
DUR2=$(get_duration "$NORM2")

read -r TEMPO EST_TOTAL <<EOF
$(awk -v d1="$DUR1" -v d2="$DUR2" -v max="$MAX_TOTAL_SEC" -v sil="$SILENCE_SEC" -v pad="$SAFETY_SEC" '
BEGIN {
  raw_audio = d1 + d2;
  target_audio = max - sil - pad;
  factor = raw_audio / target_audio;
  if (factor < 1.0) factor = 1.0;
  est_total = (raw_audio / factor) + sil;
  printf "%.6f %.2f\n", factor, est_total;
}')
EOF

echo "Output file: $OUT"
echo "Track 1 ($ID1): ${DUR1}s | Track 2 ($ID2): ${DUR2}s"
echo "Auto atempo: ${TEMPO}x | Estimated total: ${EST_TOTAL}s (max: ${MAX_TOTAL_SEC}s)"

ffmpeg -v error -y \
  -i "$NORM1" \
  -i "$NORM2" \
  -f lavfi -t "$SILENCE_SEC" -i anullsrc=r=44100:cl=stereo \
  -filter_complex "[0:a]atempo=${TEMPO},aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a1];[1:a]atempo=${TEMPO},aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a2];[2:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[sil];[a1][sil][a2]concat=n=3:v=0:a=1[out]" \
  -map "[out]" -c:a libmp3lame -q:a 2 "$OUT"

echo "Done -> $OUT"