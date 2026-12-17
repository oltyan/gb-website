#!/usr/bin/env bash
# Turns part of a GIF into a sprite strip for a /bevinbday medallion animation:
# the frames from <first> to the end, each cropped to the same square, side by
# side in one JPEG. Prints the frame count and per-frame delays to copy into
# that member's "animation" entry in app/bevinbday.py. Never modifies the GIF.
# See docs/runbook-bevinbday.md.
#
#   scripts/bevinbday-sprite.sh <in.gif> <out.jpg> <first> <size> <x> <y>
#
# <first> counts frames from 1. The crop is <size> px square with its top-left
# corner at <x>,<y>. Mark's swing:
#   scripts/bevinbday-sprite.sh linkSwing.gif members/MarkSwing.jpg 8 192 305 238
set -euo pipefail

[ $# -eq 6 ] || { echo "usage: $0 <in.gif> <out.jpg> <first> <size> <x> <y>" >&2; exit 2; }
GIF=$1 OUT=$2 FIRST=$3 SIZE=$4 X=$5 Y=$6
for tool in ffmpeg ffprobe; do
  command -v "$tool" >/dev/null || { echo "$tool is required" >&2; exit 2; }
done
[ -f "$GIF" ] || { echo "GIF not found: $GIF" >&2; exit 1; }
for n in "$FIRST" "$SIZE" "$X" "$Y"; do
  [[ $n =~ ^[0-9]+$ ]] || { echo "not a whole number: $n" >&2; exit 2; }
done
[ "$FIRST" -ge 1 ] && [ "$SIZE" -ge 1 ] || { echo "<first> and <size> start at 1" >&2; exit 2; }

# One delay per frame, in milliseconds, in order.
DELAYS=()
while IFS= read -r line; do DELAYS+=("$line"); done < <(
  ffprobe -v error -select_streams v:0 -show_entries packet=duration_time -of csv=p=0 "$GIF" \
    | awk '{ printf "%d\n", $1 * 1000 + 0.5 }'
)
TOTAL=${#DELAYS[@]}
[ "$FIRST" -le "$TOTAL" ] || { echo "the GIF has only $TOTAL frames" >&2; exit 1; }
KEPT=("${DELAYS[@]:FIRST-1}")
COUNT=${#KEPT[@]}

mkdir -p "$(dirname "$OUT")"
ffmpeg -y -loglevel error -nostdin -i "$GIF" \
  -vf "select='gte(n,$((FIRST - 1)))',crop=$SIZE:$SIZE:$X:$Y,tile=${COUNT}x1" \
  -fps_mode passthrough -frames:v 1 -q:v 3 "$OUT"

echo "frames: $COUNT"
echo "delays_ms: [$(IFS=,; echo "${KEPT[*]}" | sed 's/,/, /g')]"
echo "done: $OUT"
