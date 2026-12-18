#!/usr/bin/env bash
# Turns the Metal Birthday source folder and the rendered film into an
# upload-ready folder for the /bevinbday page. Never modifies the source.
# See docs/runbook-bevinbday.md.
#
#   scripts/bevinbday-media.sh <source-dir> <out-dir> [film.mp4]
#
# <out-dir> mirrors the served media folder: film.mp4, hornpipe.mp3,
# members/<Name>.jpg, members/<Name>Note.mp3, members/<Name>Sound.mp3. The film defaults to the render
# in tools/bevinbday-film/out/ (see that folder's README).
set -euo pipefail

# Keep in step with MEMBERS in app/bevinbday.py (tests/test_bevinbday_media.py checks).
MEMBERS=(Jeslyn Mark Keith Chris Melissa Amanda Curtis)
# This member's tile replays the film, so no greeting is looked for.
REPLAY=Chris

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
{ [ $# -ge 2 ] && [ $# -le 3 ]; } || { echo "usage: $0 <source-dir> <out-dir> [film.mp4]" >&2; exit 2; }
SRC=$1
OUT=$2
FILM=${3:-$ROOT/tools/bevinbday-film/out/film.mp4}
command -v ffmpeg >/dev/null || { echo "ffmpeg is required" >&2; exit 2; }
[ -d "$SRC" ] || { echo "source folder not found: $SRC" >&2; exit 1; }

# Cuts leading silence (below -40 dB); applied to the reversed audio too for the tail.
TRIM="silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0"

ff() { ffmpeg -y -loglevel error -nostdin "$@"; }

# First existing file named <stem>.<ext> for the given extensions, matched
# without regard to capitalisation (amandaNote.mp3, KEITH.JPG).
find_one() {
  local stem=$1; shift
  local ext found
  for ext in "$@"; do
    found=$(find "$SRC" -maxdepth 1 -type f -iname "$stem.$ext" | sort | head -n 1)
    if [ -n "$found" ]; then printf '%s\n' "$found"; return 0; fi
  done
  return 1
}

[ -f "$FILM" ] || {
  echo "missing film: $FILM (render it first: tools/bevinbday-film/README.md)" >&2
  exit 1
}
HORNPIPE=$(find_one SailorHornpipeF mp3) || {
  echo "missing in source folder: SailorHornpipeF.mp3" >&2
  exit 1
}
for name in "${MEMBERS[@]}"; do
  find_one "$name" jpg jpeg png >/dev/null \
    || { echo "missing photo for $name (expected $name.jpg or $name.png)" >&2; exit 1; }
done

mkdir -p "$OUT/members"

cp "$FILM" "$OUT/film.mp4"
cp "$HORNPIPE" "$OUT/hornpipe.mp3"

for name in "${MEMBERS[@]}"; do
  photo=$(find_one "$name" jpg jpeg png)
  # Longest side 800 px, JPEG. Transparent PNG areas come out black.
  ff -i "$photo" -vf "scale=800:800:force_original_aspect_ratio=decrease" \
     -frames:v 1 -q:v 4 "$OUT/members/$name.jpg"
  if [ "$name" = "$REPLAY" ]; then
    echo "replays the film: $name"
  elif note=$(find_one "${name}Note" mp3 wav m4a); then
    # Mono MP3 named exactly <Name>Note.mp3, loudness levelled so quiet phone
    # recordings are not drowned by loud ones.
    ff -i "$note" -vn -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -ac 1 \
       -c:a libmp3lame -b:a 128k "$OUT/members/${name}Note.mp3"
    echo "greeting: $name"
  else
    echo "no greeting yet: $name"
  fi
  if sound=$(find_one "${name}Sound" mp3 wav m4a); then
    # A short sound effect for a written message ("says" in app/bevinbday.py):
    # silence cut from both ends, then levelled like the greetings.
    ff -i "$sound" -vn -af "$TRIM,areverse,$TRIM,areverse,loudnorm=I=-16:TP=-1.5:LRA=11" \
       -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k "$OUT/members/${name}Sound.mp3"
    echo "sound: $name"
  fi
done

echo "done: $OUT"
