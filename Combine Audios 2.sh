#!/usr/bin/env bash
set -euo pipefail

MAX_TOTAL_SEC=1790   # 29:50
SILENCE_SEC=15       # 15s silence after speedup between each track
SAFETY_SEC=5         # cushion below 29:50
MAX_SPEED=3.0        # maximum allowed atempo multiplier

if [ "$#" -lt 4 ] || [ $(( "$#" % 2 )) -ne 0 ]; then
  echo "Usage: $0 <id1> <url1> <id2> <url2> [<id3> <url3> ...]" >&2
  exit 1
fi

IDS=()
URLS=()
while [ "$#" -gt 0 ]; do
  IDS+=("$1")
  URLS+=("$2")
  shift 2
done

COUNT="${#URLS[@]}"
GAPS=$(( COUNT - 1 ))
TOTAL_SILENCE_SEC=$(( GAPS * SILENCE_SEC ))

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

get_duration() {
  ffprobe -v error -show_entries format=duration \
    -of default=noprint_wrappers=1:nokey=1 "$1"
}

RAW_FILES=()
DURS=()
RAW_SUM="0"

# Step 1: Download MP3s and probe durations directly (no upfront WAV conversion)
for i in $(seq 0 $(( COUNT - 1 ))); do
  raw_path="$WORKDIR/raw_${i}.mp3"
  curl -fsSL -A "Mozilla/5.0" "${URLS[$i]}" -o "$raw_path"
  dur=$(get_duration "$raw_path")
  RAW_FILES+=("$raw_path")
  DURS+=("$dur")
  RAW_SUM=$(awk -v s="$RAW_SUM" -v d="$dur" 'BEGIN { printf "%.6f", s + d }')
done

# Step 2: Evaluate unified speed (max 3.0x), check 29m50s cap, and compute track ranges
EVAL_OUT=$(awk \
  -v raw="$RAW_SUM" \
  -v max="$MAX_TOTAL_SEC" \
  -v sil_total="$TOTAL_SILENCE_SEC" \
  -v pad="$SAFETY_SEC" \
  -v max_spd="$MAX_SPEED" \
  -v n="$COUNT" \
  -v sil="$SILENCE_SEC" \
  -v durs_str="${DURS[*]}" \
  -v ids_str="${IDS[*]}" '
function fmt_mmss(sec,    m, s, whole) {
  whole = int(sec + 0.5);
  m = int(whole / 60);
  s = whole % 60;
  return sprintf("%02dm%02ds", m, s);
}
BEGIN {
  split(durs_str, durs, " ");
  split(ids_str, ids, " ");

  target_sped_audio = max - sil_total - pad;
  if (target_sped_audio <= 0) target_sped_audio = 1.0;

  min_required_factor = raw / target_sped_audio;
  if (min_required_factor < 1.0) min_required_factor = 1.0;

  factor = sprintf("%.2f", min_required_factor + 0.0049);
  if (factor + 0.0 < 1.0) factor = "1.00";

  est_total_at_max = (raw / max_spd) + sil_total;

  if ((factor + 0.0) > max_spd || est_total_at_max > max) {
    print "STATUS=EXCEEDS";
    max_raw_budget = target_sped_audio * max_spd;
    excess_raw = raw - max_raw_budget;
    if (excess_raw < 0) excess_raw = 0;
    excess_sped = excess_raw / max_spd;

    printf "RAW_SUM=%.2f\n", raw;
    printf "SILENCE_TOTAL=%d\n", sil_total;
    printf "EST_AT_MAX_SPEED=%.2f\n", est_total_at_max;
    printf "MAX_ALLOWED=%d\n", max;
    printf "EXCESS_RAW=%.2f\n", excess_raw;
    printf "EXCESS_SPED=%.2f\n", excess_sped;

    for (i = 1; i <= n; i++) {
      share = (raw > 0) ? (durs[i] / raw) : 0;
      cut_raw = excess_raw * share;
      keep_raw = durs[i] - cut_raw;
      if (keep_raw < 0) keep_raw = 0;
      printf "PROP_CUT|%s|%.2f|%.2f|%.2f\n", ids[i], durs[i], cut_raw, keep_raw;
    }

    running_raw = raw;
    for (k = 1; k < n; k++) {
      idx = n - k + 1;
      running_raw -= durs[idx];
      rem_gaps = n - k - 1;
      rem_sil = (rem_gaps > 0) ? (rem_gaps * sil) : 0;
      new_total = (running_raw / max_spd) + rem_sil;
      printf "DROP_TAIL|%d|%s|%.2f\n", k, ids[idx], new_total;
      if (new_total <= (max - pad)) break;
    }
  } else {
    spd = factor + 0.0;
    cursor = 0.0;
    ranges = "";
    for (i = 1; i <= n; i++) {
      sped_len = durs[i] / spd;
      start_t = cursor;
      end_t = cursor + sped_len;
      seg = sprintf("[%s-%s]", fmt_mmss(start_t), fmt_mmss(end_t));
      ranges = (ranges == "") ? seg : (ranges " " seg);
      cursor = end_t;
      if (i < n) cursor += sil;
    }
    est_total = cursor;
    printf "STATUS=OK\n";
    printf "TEMPO=%s\n", factor;
    printf "EST_TOTAL=%.2f\n", est_total;
    printf "RANGES=%s\n", ranges;
  }
}')

STATUS=$(echo "$EVAL_OUT" | awk -F= '/^STATUS=/{print $2}')

if [ "$STATUS" != "OK" ]; then
  RAW_FMT=$(echo "$EVAL_OUT" | awk -F= '/^RAW_SUM=/{print $2}')
  SIL_FMT=$(echo "$EVAL_OUT" | awk -F= '/^SILENCE_TOTAL=/{print $2}')
  EST_MAX=$(echo "$EVAL_OUT" | awk -F= '/^EST_AT_MAX_SPEED=/{print $2}')
  MAX_LIM=$(echo "$EVAL_OUT" | awk -F= '/^MAX_ALLOWED=/{print $2}')
  EXC_RAW=$(echo "$EVAL_OUT" | awk -F= '/^EXCESS_RAW=/{print $2}')
  EXC_SPD=$(echo "$EVAL_OUT" | awk -F= '/^EXCESS_SPED=/{print $2}')

  {
    echo "ERROR: Cannot fit within 29m 50s (${MAX_LIM}s) at max speed ${MAX_SPEED}x."
    echo "  Raw audio total : ${RAW_FMT}s"
    echo "  Silence total   : ${SIL_FMT}s (${GAPS} gaps x ${SILENCE_SEC}s)"
    echo "  Total at ${MAX_SPEED}x  : ${EST_MAX}s (exceeds ${MAX_LIM}s limit)"
    echo ""
    echo "Suggested cuts to fit within 29m 50s at ${MAX_SPEED}x speed:"
    echo "  1. Trim ${EXC_RAW}s of raw audio total (${EXC_SPD}s at ${MAX_SPEED}x speed)."
    echo "$EVAL_OUT" | awk -F'|' '/^PROP_CUT\|/{
      printf "       - ID %s: raw %.2fs -> cut %.2fs (keep %.2fs)\n", $2, $3, $4, $5
    }'
    echo "  2. Drop trailing tracks (each dropped track removes its audio + ${SILENCE_SEC}s gap):"
    echo "$EVAL_OUT" | awk -F'|' '/^DROP_TAIL\|/{
      printf "       - Drop last %s track(s) (includes ID %s) -> est. total at %.1fx: %.2fs\n", $2, $3, '"$MAX_SPEED"', $4
    }'
  } >&2
  exit 1
fi

TEMPO=$(echo "$EVAL_OUT" | awk -F= '/^TEMPO=/{print $2}')
EST_TOTAL=$(echo "$EVAL_OUT" | awk -F= '/^EST_TOTAL=/{print $2}')
RANGES=$(echo "$EVAL_OUT" | awk -F= '/^RANGES=/{sub(/^RANGES=/,""); print}')

ATEMPO_CHAIN=$(awk -v t="$TEMPO" 'BEGIN {
  val = t + 0.0;
  if (val <= 2.0) {
    printf "atempo=%.2f", val;
  } else {
    rem = val / 2.0;
    printf "atempo=2.0,atempo=%.6f", rem;
  }
}')

SpeedMult="${TEMPO}x"
JOINED_IDS="${IDS[*]}"
OUT="抖音A Comb - ${JOINED_IDS} ${RANGES} Speed=${SpeedMult} Duration=29m50s.mp3"

# Step 3: Encode once with normalized stream formats
INPUT_ARGS=()
FILTER_PARTS=()
CONCAT_INPUTS=""
INPUT_IDX=0

for i in $(seq 0 $(( COUNT - 1 ))); do
  INPUT_ARGS+=(-i "${RAW_FILES[$i]}")
  FILTER_PARTS+=("[${INPUT_IDX}:a]${ATEMPO_CHAIN},aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]")
  CONCAT_INPUTS+="[a${i}]"
  INPUT_IDX=$(( INPUT_IDX + 1 ))

  if [ "$i" -lt "$GAPS" ]; then
    INPUT_ARGS+=(-f lavfi -t "$SILENCE_SEC" -i anullsrc=r=44100:cl=stereo)
    FILTER_PARTS+=("[${INPUT_IDX}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[s${i}]")
    CONCAT_INPUTS+="[s${i}]"
    INPUT_IDX=$(( INPUT_IDX + 1 ))
  fi
done

CONCAT_STREAMS=$(( COUNT + GAPS ))
FILTER_COMPLEX=$(IFS=';'; echo "${FILTER_PARTS[*]}")";${CONCAT_INPUTS}concat=n=${CONCAT_STREAMS}:v=0:a=1[out]"

echo "Output: $OUT"
echo "Tracks: ${COUNT} | Ranges: ${RANGES} | SpeedMult: ${SpeedMult} | Est. total: ${EST_TOTAL}s"

ffmpeg -v error -y \
  "${INPUT_ARGS[@]}" \
  -filter_complex "$FILTER_COMPLEX" \
  -map "[out]" -c:a libmp3lame -q:a 2 "$OUT"

echo "Done -> $OUT"