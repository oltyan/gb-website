# `/bevinbday` film

Renders the 70.87 s music video that plays on <https://www.grogblossoms.com/bevinbday>.
`film.html` draws any moment of the film from `setT(seconds)`, with the timing
tables as JSON at the top; `render.mjs` steps headless Chromium through every
frame (1920×1080, 30 fps) and ffmpeg joins the frames with `MetalVocalsF.mp3`.
This tool is not part of the site: the Docker image and the deploy gate never
touch it. Spec: `docs/specs/2026-12-16-bevinbday-page-design.md`.

## Render

Needs Node 24, ffmpeg and ffprobe, and network access to Google Fonts (Almendra
is loaded from there; the render stops with an error if it did not load).

```bash
cd tools/bevinbday-film
npm install
npx playwright install chromium
node render.mjs --check      # layout and timing checks across the whole film
node render.mjs              # about ten minutes; writes out/film.mp4 and verifies it
```

Source files are read from `/mnt/d/Pictures/Metal Birthday` (Windows
`D:\Pictures\Metal Birthday`): `MetalVocalsF.mp3`, `Bevin.png`, the paintings
`Darkness.png`, `DarknessSky.png`, `Crying.png`, `Murder.png`, `Peasants.png`,
`skyDarkness.png`, `cabbages.jpg`. Use `--src DIR` or `BEVINBDAY_SRC` for another
folder. Nothing is modified there. The render copies the paintings to `art/`
(two of them have a magnifier icon painted out) and writes `out/`; both folders,
and `node_modules/`, are git-ignored, so no source media is ever committed.

## Other commands

```bash
node render.mjs --stills 12,30.5,39.9   # PNGs of single moments in out/, for a look
node render.mjs --verify out/film.mp4   # ffprobe check: 70.87 s ± 0.1, 1920x1080, H.264 + AAC, faststart
node render.mjs --art-only              # only prepare art/
```

The output is `tools/bevinbday-film/out/film.mp4`. `scripts/bevinbday-media.sh`
picks it up from there. Upload and the final watch-through are in
`docs/runbook-bevinbday.md`.
