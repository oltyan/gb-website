# Handoff: Mark's greeting audio and swing animation on `/bevinbday`

Written 2026-12-17 for a session started on the host that serves the site
(mycelium). The previous session ran on a different machine and could not
reach the two source files, which exist only on the host. Delete this file
once the work is merged.

Read first: `docs/specs/2026-12-16-bevinbday-page-design.md` (design, with
post-launch amendments at the end) and `docs/runbook-bevinbday.md` (media and
deploy steps).

## Where things stand

- The page is live at `/bevinbday` on the canonical host. Media is served by
  the site itself from `/data/bevinbday` inside the `gb-website-app`
  container (volume `gb_data`), at `/bevinbday/media/`.
- Branch `claude/bevinbday-mark-greeting` is pull request 27, **open, not
  merged**. It holds two finished changes:
  1. Mark's roster entry now has `"greeting": "MarkNote.mp3"`
     (`app/bevinbday.py`).
  2. The hornpipe loop plays at 80% (`MUSIC = 0.8` in
     `app/static/bevinbday/audio.js`); under a greeting it drops to a tenth of
     that.
- Checks on that branch: `pytest` 161 passed, `make test-js` 60 passed,
  `ruff check app tests scripts` clean. Nothing audible was listened to.
- **`MarkNote.mp3` is not in the media folder yet.** Merging before it is
  would leave Mark's tile clickable and silent.

## Task 1: put Mark's greeting in the media folder

The operator has the source recording as an `.m4a` on the host and will give
its path. The other greetings were made by `scripts/bevinbday-media.sh` with
these settings, so use the same ones so Mark is as loud as the rest:

```bash
ffmpeg -y -i "<path to MarkNote.m4a>" -vn -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -ac 1 -c:a libmp3lame -b:a 128k ~/bevinbday-media/members/MarkNote.mp3
docker cp ~/bevinbday-media/members/MarkNote.mp3 gb-website-app:/data/bevinbday/members/MarkNote.mp3
```

`ffmpeg` was not installed on the host when this was written (`command not
found`); the operator was about to try `brew install ffmpeg`. Check before
assuming either way. `~/bevinbday-media/members/` already exists there from
the launch upload.

Done when `/bevinbday/media/members/MarkNote.mp3` returns 200 with an audio
content type from the live host. Do not request that URL before the file is
in place: the CDN in front caches a 404 for a while.

## Task 2: swing animation with Mark's greeting

The operator's request, verbatim:

> another thing to do with that Mark playback, lets add this animation
> `linkSwing.gif` from frame 8-end, and crop it tighter so it's only the
> character visible. Audio should play at frame 12ish

Nobody has opened the GIF yet. Nothing for this task is designed or built.

### Settle with the operator before building

This is a bounded change: present a short design in chat and get a yes.
Open points, each with a starting recommendation:

- **Where it shows.** (recommended) Over Mark's portrait tile, sized to the
  tile, for the length of the animation, then the portrait returns. It keeps
  the effect tied to the face that was clicked and needs no new layout.
  Alternative: a larger overlay in the middle of the page.
- **Once or looping.** (recommended) Play once per click. A greeting is a few
  seconds; a loop would outlast it.
- **Frame numbering.** Confirm whether "frame 8" and "frame 12" count from 1.
  Counting from 1, the trimmed clip starts at original frame 8 and the audio
  starts on its fifth frame.
- **Other members.** Assume Mark only unless told otherwise, but make the
  roster field generic (see below).

### Technical notes

- **Do not ship the GIF as a GIF.** A browser gives no reliable way to restart
  a GIF or to know which frame is showing, so the audio could not be tied to
  "frame 12". (recommended) Convert the trimmed, cropped frames to a single
  horizontal sprite strip (PNG or WebP, transparency kept) and step it from
  JavaScript using the GIF's own per-frame delays. Then "start the voice on
  frame N" is exact and testable.
- **Crop.** Compute one bounding box of the non-transparent (or
  non-background) pixels across frames 8 to the end and crop every frame to
  it, so the character does not jitter. Look at the frames before choosing:
  if the GIF has a solid background rather than transparency, it needs keying
  out or the box found by difference from the background colour.
- **Read per-frame delays** from the GIF (`ffprobe -show_frames` or
  ImageMagick `identify -format "%T\n"`); do not assume a constant rate.
- **Roster.** Add an optional field to the member entry in
  `app/bevinbday.py`, for example
  `"animation": {"file": "MarkSwing.png", "frames": N, "delays_ms": [...], "voice_frame": 4}`,
  validated in `load_members` like `photo` and `greeting` (bare file name,
  under `members/`). Render it into the tile as `data-` attributes in
  `app/templates/public/bevinbday.html`.
- **Playback.** `main.js` owns tile clicks and calls `audio.speak(url)`,
  which resolves `"ended"` or `"interrupted"` and ducks the hornpipe while a
  voice plays. Start the animation on click, call `speak` when the stepper
  reaches `voice_frame`, and stop the animation if another tile is clicked.
  Call `audio.preload` for the greeting so the voice is ready by that frame.
  Put the frame-stepping logic in its own small module with a pure,
  time-driven function, in the style of `bounce.js` and `balloons.js`, so
  `node --test` can cover it.
- **Reduced motion.** The page already respects
  `prefers-reduced-motion` for other effects (check how in the CSS and
  `main.js`); under it, skip the animation and play the voice at once.
- **Media is never committed.** The repository is public. The sprite goes in
  the media folder (`~/bevinbday-media/members/` then `docker cp` into
  `/data/bevinbday/members/`), like the photos and greetings. If the
  conversion is worth keeping, add it to `scripts/bevinbday-media.sh` or a
  sibling script, with a test in the style of `tests/test_bevinbday_media.py`
  that uses a generated GIF.

### Tests to add

- Roster: the animation field loads, bad values are rejected, members without
  one are unchanged.
- Page: Mark's tile carries the animation attributes; other tiles do not.
- Stepper (JS): frame for a given elapsed time follows the delays; the voice
  fires once, on the right frame; finishing and interrupting both restore the
  portrait.

## Working rules carried over

- Lead any options with `(recommended)` and the reason.
- Short design, operator approval, then build test-first. Add an amendment
  line to the spec for each behaviour change, as the earlier ones did.
- Commit to `claude/bevinbday-mark-greeting` so it all lands in pull request
  27, or open a second pull request on top; the operator merges, not the
  session. No attribution lines in commits or pull request text.
- Run `pytest`, `make test-js` and `ruff check app tests scripts` before
  claiming anything passes. Whether the host's checkout has a Python
  environment and Node set up for that is unknown: check, do not assume.
- Local preview: runbook step 4.
- Deploy after merge: merging to `main` triggers the pipeline; if it does not
  arrive, the runbook's manual rebuild applies. Stylesheets and scripts can be
  held by browsers and the CDN for up to four hours; hard-refresh to check.
- Order for going live: media into the container first, verify it is served,
  then merge and deploy.

## Not verified by anyone yet

- How the hornpipe sounds at 80%, and every other audible behaviour.
- Safari and iPhone behaviour; tapping a balloon on a real phone.
- The composer credit against the game's own credits screen.
- The runbook says media is cached for five minutes; the CDN was observed
  sending a four-hour browser cache header.
