# `/bevinbday` — unlisted birthday page and film

**Date:** 2026-12-16 (revised 2026-12-17: look and film designed with Chris from rendered previews)
**Status:** draft, awaiting review

## Purpose

A birthday present for Bevin from the band, opened from a link at
`https://www.grogblossoms.com/bevinbday`. It has three parts, in order:

1. **Dedication.** "To Bevin, From the Grog Blossoms" and a play button.
2. **Music video.** A 70.9 s film rendered to MP4, frame-locked to
   `MetalVocalsF.mp3`: a manuscript book for the verse, then Bevin's framed
   photo and shouted words over the drums.
3. **Happy Birthday.** An interactive illuminated-manuscript page: bouncing
   "Happy Birthday" letters, rising balloons, small fireworks,
   `SailorHornpipeF.mp3` (42.0 s) looping underneath, and medallion photos of
   band members that each play a spoken birthday greeting when clicked.

Traffic will be a handful of plays.

This spec covers **the page and the film**. It is done when the whole flow
runs in production with the finished film and every member who has a
recording, and when adding a later recording needs no code change beyond a
data entry.

## Decisions (made with Chris)

| Question | Decision |
|---|---|
| Audience | Unlisted: reachable by direct link only. |
| Where media lives | In the site's own data volume on mycelium, served by the site (amended 2026-12-17; the CDN bucket refuses direct copies). |
| Page look | Standalone page, no site nav or footer. Dedication and film are dark; the birthday scene is an illuminated manuscript page on parchment. |
| Font | **Almendra** bold (Google Fonts) everywhere: dedication, film lyrics, nameplate, birthday title. Chosen from a four-font comparison for readability. |
| Dedication | "To Bevin, From the Grog Blossoms" in the film's font, play button under it. |
| Film | Rendered MP4 with `MetalVocalsF.mp3` as its soundtrack, designed below. Timings confirmed by Chris against preview 5. |
| After the film | Lands on the Happy Birthday scene (not back on the dedication). |
| Birthday music | `SailorHornpipeF.mp3`, looping continuously. |
| Birthday scene | Balloons and fireworks together. A small gap at the hornpipe's loop point is acceptable. |
| Band members | In page order: Jeslyn, Mark, Keith, Chris, Melissa, Amanda, Curtis. Chris sits in the centre; the rest of the order is not significant. Bevin appears in the film, not on this page. |
| Chris's photo | Clicking it plays the film again instead of a greeting. It carries a circular-arrow replay badge. |
| Play badges | Every member with a greeting has a small play badge. Clicking the photo or the badge plays it. |
| Ducking | While a greeting plays the hornpipe drops by 90% (to 10% volume). |
| Photos | Warm-tinted so they sit on the parchment like painted miniatures. |
| Instruction line | "Click a face to hear their greeting · Click Chris to play the music video again" |
| Member files | Photo `<Name>.jpg` or `.png`; greeting `<Name>Note.mp3`, `.wav` or `.m4a`. Clicking a photo plays the greeting. |

All source files are in `D:\Pictures\Metal Birthday` on the Windows desktop (WSL)
(`/mnt/d/Pictures/Metal Birthday` from WSL), a copy Chris made of the Drive
folder. As of 2026-12-17 it holds all eight photos (seven members plus
Bevin), the seven scene paintings, both music tracks, and three greetings:
`JeslynNote.mp3`, `CurtisNote.m4a`, `amandaNote.mp3`. Greeting file names are
matched without regard to capitalisation.

## Why the birthday scene is HTML, not part of the film

The film is a rendered MP4, and a video cannot have clickable band members or
music that loops forever. So the film ends, and the page itself draws the
birthday scene. Nothing renders video at runtime; the site stays a Flask app
serving one template, one script and one stylesheet.

## Behaviour

### 1. Dedication

Full-window dark page inside a thin gold border. Centred: "To Bevin," then
"From the Grog Blossoms" on two lines in Almendra, cream and gold. Under it,
one round red play button with a gold rim. Nothing else.

### 2. Film

Clicking Play (or Enter/Space on it) hides the dedication, shows the video
letterboxed to the window and starts it with sound. Browsers block autoplay
with sound, so this click is what permits audio for the rest of the visit,
including the birthday music later. The video has native controls and
`playsinline`. While it plays, the page fetches the birthday audio in the
background so part 3 starts without a pause.

### 3. Happy Birthday

When the film ends, the video fades out and the birthday scene fades in. It
is one illuminated manuscript page: parchment ground, a blue and gold ruled
border with gold corner bosses, and a green vine with red berries down each
side.

- **Title.** "Happy Birthday" in dark ink with the H as a gold initial on a
  blue square, and "Bevin!" in red on a second line. Each letter hops
  slightly on its own spring with random timing, as in an earlier presentation but
  gentler (peak hop 8 px) so the words stay easy to read. Sized so it never
  touches the side vines or balloons.
- **Balloons.** Animated. At most five on screen, rising slowly (8–12 s to
  cross) with a gentle sway, drawn flat with an ink outline in the
  manuscript's red, blue, gold and green. They start from shuffled slots
  across the width so two never rise side by side in a row. They drift
  behind the photos and never block a click.
- **Fireworks.** Small starbursts (eight ink strokes around a point, in gold,
  red, blue or green) at random points in the upper part of the page, one
  every second or so, each growing and fading within about a second. No
  glow. Balloons and fireworks share one `<canvas>` behind the content.
- **Music.** The hornpipe starts with the scene and loops without stopping.
- **Band members.** One row of round medallion photos with a gold ring and
  the name beneath in small capitals (wraps to more rows on a phone). Photos
  are warm-tinted with a CSS filter. Every member with a greeting has a small
  red play badge on the medallion; clicking the photo or the badge plays the
  greeting. While a greeting plays, the hornpipe drops to 10% volume and
  comes back when it ends. Clicking another member cuts the current greeting
  and starts the new one; clicking the one that is speaking restarts it. The
  speaking member's medallion glows gold.
- **Chris.** Chris's medallion is in the centre, larger, and carries a
  circular-arrow replay badge instead of a play badge. Clicking it stops the
  music and any greeting and plays the film again from the start.
- **Instruction line.** Bottom left, small italic: "Click a face to hear
  their greeting · Click Chris to play the music video again".
- **Controls.** One small "Mute music" / "Unmute music" link, bottom right.
  There is no separate "Watch again" control; Chris's medallion is it.

### Edge cases

- **Not configured.** If `BEVINBDAY_ASSETS_URL` is empty the route returns
  404, so it can ship dark.
- **Film fails to load.** Return to the dedication with one line under the
  button: "Couldn't load the film. Try again." plus a "Skip to the party"
  link that goes straight to part 3.
- **A greeting or the hornpipe fails to load.** The scene still shows; that
  photo is simply silent (dimmed, no pointer). No error text.
- **Reduced motion** (`prefers-reduced-motion`). Letters do not hop, and
  balloons and fireworks are not drawn; a static title and the photos remain. Audio is
  unaffected.
- **Tab hidden.** All animation pauses; music continues.
- **Member without a greeting yet.** The photo shows, faded, with no badge
  and not clickable. This is the normal state until that member's file is uploaded
  and their entry gets a `greeting`.
- **Member list empty.** The scene shows title, balloons, fireworks and music
  only.

## The film

70.87 s, 1920×1080, 30 fps, H.264 yuv420p + AAC with `-movflags +faststart`.
Audio is `MetalVocalsF.mp3` untouched. Every time below was measured from the
track and confirmed by Chris against a rendered preview.

**Beat grid.** Drums enter with a fill at 40.15 s. Beats fall every 0.4075 s
(147 BPM) from 40.28 s; a bar is four beats (1.63 s). The last hit is before
66.95 s; the track is silent from 68.1 s.

### Verse: the book (0 – 34.5 s)

An open manuscript book on black fades in from 0.8 s to 9.3 s. Each page has
a blue and gold ruled border. `skyDarkness.png` (the woodcut suns) is printed
faintly across the book's pages, once, fixed in place, and nowhere else in
the film.

Each line appears centred on the right-hand page in dark ink, fading in and
out over half a second. Its picture pops onto the left-hand page as the line
appears (a quick overshoot, 0.14 s) and is gone when the line ends. A picture
is never visible before its line.

| Starts | Ends | Line | Picture |
|---|---|---|---|
| 11.0 | 16.6 | In ages past a great darkness rose in the land | `Darkness.png` |
| 17.4 | 21.2 | The peasants look up at the sky in fear | `DarknessSky.png` |
| 21.9 | 26.5 | Their tears flowed and their knees weakened | `Crying.png` |
| 26.9 | 31.5 | Because they knew a horror was coming | none |
| 31.9 | 33.9 | and they were peasants | none |

From 26.9 s the whole frame fades slowly to black, complete by 33.5 s. The
two lines over the fade stay readable: dark ink while the page is still
light, switching to cream once it is mostly dark, never grey on grey.

### "That horror was you" (34.5 – 40.15 s)

Black. "That horror was you" appears alone from 34.9 s. Bevin's photo, in an
ornate gold frame with a "Bevin" nameplate, appears for the first time on the
hit at 36.31 s with a white flash, front and centre. It grows on the hits at
37.64 s ("You") and 38.98 s ("YOU"), each with a red flash and a small shake.
"You" and "YOU" are set below the nameplate, not over it.

### Chorus (40.15 – 66.95 s)

Bevin's framed photo stays in the centre on a plain dark background for the
rest of the film.

On every beat: a red tint flashes over the whole frame and the picture
shakes a few pixels, both decaying within about a tenth of a second. The
first beat of each bar hits at full strength, the others at about half.

One shouted word at a time slams in along the bottom (scales down from 135%
in under a tenth of a second), tilted a couple of degrees, alternating left
and right. A word with a picture pops that picture in against Bevin's frame,
overlapping its edge, alternating sides; it goes when the word ends.

| Starts | Length | Word | Picture |
|---|---|---|---|
| 40.28 | 1 bar | HAPPY! | none |
| 41.91 | 1 bar | BIRTHDAY! | none |
| 43.54 | 1 bar | DARKNESS! | `Darkness.png` |
| 45.17 | 1 bar | BIRTHDAY! | none |
| 46.80 | 1 bar | MURDER! | `Murder.png` |
| 48.43 | 1 bar | BIRTHDAY! | none |
| 50.06 | 1 bar | PEASANTS! | `Peasants.png` |
| 51.69 | 1 bar | BIRTHDAY! | none |
| 53.32 | 2 bars | BIRTHDAY!!!!! | none |
| 56.58 | 2 bars | BIRTHDAY!!!!! | none |
| 59.84 | 2 bars | CABBAGES! | `cabbages.jpg` |
| 63.10 | 2 bars | BIRTHDAY! | none |

On a word with no picture, Bevin's frame pulses slightly with the beat. The
frame fades to black from 67.0 s to 68.2 s.

### Art preparation

Several paintings are screenshots with a small magnifier icon in the top-left
corner. The render step crops or paints these out. `Bevin.png` and the
paintings are read from the source folder at render time and are not
committed to this (public) repository.

### How the film is rendered

A single HTML page draws any moment of the film from a time value
(`setT(seconds)`), with the tables above as data. A script steps a headless
browser through every frame, screenshots each, and ffmpeg joins the frames
with the track. This is the method that produced the approved previews, so
the result is what Chris signed off, at full resolution.

It replaces the earlier plan to render in Morgana. Morgana's engine has no
per-deck font option, so it cannot set Almendra today, and the per-beat
flash and shake were not checked for there; using it would mean engine work
before any of this design could be reproduced. The cost of not using it: the
film is not editable as a Morgana deck.

Files, under `tools/bevinbday-film/`:

- `film.html` — the page, with the timing tables as data at the top.
- `render.mjs` — steps frames with Playwright and calls ffmpeg.
- `package.json` — Playwright as the only dependency, local to this folder.
- `README.md` — the one command to render, where the source folder is read
  from, and where `film.mp4` is written.

The site's Docker image and deploy gate do not include or run any of this.

## Page design

### Route

`GET /bevinbday` in `app/blueprints/public/views.py`. `abort(404)` when
`BEVINBDAY_ASSETS_URL` is empty; otherwise renders `public/bevinbday.html`
with the asset base URL and the member list. The response sets
`X-Robots-Tag: noindex, nofollow`.

### Config

One value in `app/config.py` and `.env.example`, default empty:

- `BEVINBDAY_ASSETS_URL` — base URL of the media folder. In production,
  `/bevinbday/media/`, set in `secrets.env`
  on mycelium (hand-maintained; not a secret, just where this app's
  production env lives). Empty means the page is off.
- `BEVINBDAY_MEDIA_DIR` — folder the `/bevinbday/media/` route serves,
  default `/data/bevinbday`.

### Member list

`app/bevinbday.py` holds the list as plain data plus a small loader:

```python
MEMBERS = [
    {"name": "Jeslyn", "photo": "Jeslyn.jpg", "greeting": "JeslynNote.mp3"},
    {"name": "Mark", "photo": "Mark.jpg", "greeting": None},
    # Keith, Chris, Melissa, Amanda, Curtis ...
]
```

File names follow the source folder's convention and are relative to
`members/` under `BEVINBDAY_ASSETS_URL`. Order in the list is order on the
page. With seven members Chris is fourth, the middle of the row. On a
narrow screen (below 64rem) the row becomes a three-column grid with
Chris on a row of his own: three members, Chris centred, three members.
An entry may carry `"action": "replay"` instead of a greeting (Chris's
does): that tile replays the film. An entry with both an action and a
greeting, or an unknown action, is rejected.
`greeting` is `None` until that member's file exists. Jeslyn, Curtis and
Amanda have theirs at launch. Adding a greeting is:
upload the file, fill in one value, deploy. The loader rejects entries with a
missing `name` or `photo`, and any file name containing `/` or `..`, so a
typo fails a test rather than rendering a broken tile.

### Hosting

*Amended 2026-12-17.* The first design copied the media into the tenant
bucket `gb-design-assets` with the AWS CLI. That cannot work: the bucket
policy (`mm-sporekles/infra/modules/tenant/s3.tf`) denies every write except
from the mm-sporekles sidecar's own IAM user, and the sidecar accepts images,
fonts and CSS only, capped at 25 MB. The site serves the media itself instead.

Files live in the site's data volume on mycelium, in `/data/bevinbday`
(`BEVINBDAY_MEDIA_DIR`), copied in with `docker cp`:

```
film.mp4                video/mp4
hornpipe.mp3            audio/mpeg
members/<Name>.jpg
members/<Name>Note.mp3
```

A second route, `GET /bevinbday/media/<path>`, serves them. It returns 404
whenever the page is off, answers range requests (206), sends
`Cache-Control: public, max-age=300` and `X-Robots-Tag: noindex, nofollow`,
and cannot reach outside its folder. Production sets
`BEVINBDAY_ASSETS_URL=/bevinbday/media/`. The media is same-origin, so no
CORS header is needed to decode audio.

Greetings arrive as MP3, WAV or M4A (phone voice memos). The runbook
converts every greeting to MP3 with ffmpeg before copying, and levels its
loudness in the same pass, so the page only ever loads `<Name>Note.mp3` and
a quiet phone recording is not drowned by a loud one. The source files are
not modified.

Member photos are resized on upload, not served as shot: the sources run up
to 2.2 MB each, so the runbook converts every photo to a JPEG about 800 px on
its long side (roughly 100 KB) with ffmpeg before copying. File names are
case-sensitive, so the names in `MEMBERS` must match the uploaded files
exactly.

Filenames are fixed. Replacing a file is: copy over the same name in the
volume. No config change, no deploy. The film render is
already web-ready (H.264 yuv420p + AAC, `-movflags +faststart`) and is
uploaded as rendered.

`docs/runbook-bevinbday.md` holds the exact copy commands, each
labelled with the machine it runs on. The upload script finds each
member's greeting whatever its capitalisation or extension.

### Template and static files

- `app/templates/public/bevinbday.html` — a complete document that does
  **not** extend `base.html`. Holds the three parts as sibling sections, the
  robots meta tag, and the member tiles rendered server-side as real
  `<button>` elements (name as accessible label, photo as `<img alt="">`).
  Passes the asset base URL to the script through `data-` attributes.
- `app/static/bevinbday/bevinbday.css` — layout, the dark dedication, the
  parchment page with its border and vines, medallions, badges, focus rings.
- `app/static/bevinbday/bevinbday.js` — one ES module, no dependencies, no
  build step, split into small parts with one job each:

  | Part | Job | Depends on |
  |---|---|---|
  | `stage` | Which of the three parts is showing; the transitions between them. | DOM |
  | `audio` | One `AudioContext`. Decodes the hornpipe and greetings, loops the hornpipe, plays one greeting at a time, ducks and restores the music, mute. | Web Audio |
  | `bounce` | Per-letter spring hops for the title. Pure function of time. | nothing |
  | `balloons` | Picks spawn slots and moves balloons. Pure update step plus a draw. | canvas |
  | `fireworks` | Spawns and draws bursts on the canvas. Pure update step plus a draw. | canvas |

### Audio details

- The hornpipe is played through Web Audio (`AudioBufferSourceNode` with
  `loop = true`) so its volume can be ducked under a greeting on the same
  audio graph. A few milliseconds of MP3 padding at the loop point is
  accepted; no gapless work is in scope.
- The `AudioContext` is created and resumed inside the Play click, which is
  what lets the music start unprompted when the film ends. The "Skip to the
  party" link is also a click, so it works the same way.
- Greetings are fetched and decoded on first click, then cached for the visit.

### Bounce

Ported from the bounce in an earlier presentation: each letter gets random upward kicks answered a
moment later by an equal downward kick, each run through a damped spring
(stiffness 260, damping 9, peak hop 8 px here against 13 px in that presentation, half-speed clock). It is rewritten
as plain JS inside this repo; nothing is imported from elsewhere.

### Font

**Almendra** weight 700 from Google Fonts, for the dedication, the birthday
title and everything in the film. It is set in one place per surface: a
`--bday-font` CSS custom property plus the one `<link>` that loads it at the
top of the page template, and the same in `film.html`. Member names use the
same family in small capitals.

### Unlisted

- Not in the nav in `base.html`; not in `feeds.py::sitemap`.
- `noindex` in both the meta tag and the response header.
- No `Disallow` line in `robots.txt`: that would publish the path.

Unlisted is not private. Anyone with the URL can watch, and the media URLs are
public. Band members' photos and voices are therefore reachable
by anyone who has the link. No password or expiring link is in scope.

## Testing

Pytest, `tests/test_bevinbday.py`:

- 404 when `BEVINBDAY_ASSETS_URL` is empty.
- 200 when set; body has the dedication text, a play button, a `<video>`
  pointing at `film.mp4` under the base URL, and the birthday section.
- One tile per member, in list order, with name, photo URL and greeting URL.
- A member with `greeting: None` renders a disabled tile with no greeting URL.
- Bevin is not in the member list.
- Chris is the middle entry of the member list, and Chris's tile is an
  enabled button marked to replay the film, with no greeting URL.
- The instruction line reads "Click a face to hear their greeting · Click
  Chris to play the music video again".
- There is no "Watch again" control.
- Empty member list renders without tiles and without error.
- The member loader rejects a missing `name` or `photo`, and file names
  containing `/` or `..`.
- Response has `X-Robots-Tag: noindex, nofollow`; body has the robots meta.
- Body does not contain the site nav.
- `/sitemap.xml` does not contain `bevinbday`.

JavaScript: the two pure parts get unit tests run with Node's built-in test
runner (`node --test`, no new dependencies) behind a new `make test-js`
target. The Jenkins deploy gate runs `pytest` in a Python-only image with no
Node, so these run locally and are not part of that gate:

- `bounce`: letters start at rest; a kick returns to rest within the spring's
  settle time; values stay bounded over a long run.
- `balloons`: never more than five live; a slot is not reused until all
  slots have been used, and consecutive spawns are not in adjacent slots.
- `fireworks`: a burst's sparks all expire; the live spark count never exceeds
  the cap.

Manual, after first upload and deploy, on desktop Chrome, desktop Safari and
an iPhone:

- `curl -I` on `film.mp4` returns `200` / `video/mp4`; a `Range` request
  returns `206`.
- Play → film with sound → birthday scene appears on its own with music.
- Hornpipe keeps looping across at least two repeats.
- Each member's greeting plays, ducks the music, and can be interrupted.
- Mute and Skip to the party both work.
- The hornpipe is barely audible under a greeting and returns after it.
- Each member with a greeting shows a play badge; Chris shows the replay
  badge; members without a greeting show neither.
- Clicking Chris replays the film.
- With reduced motion turned on in the OS, nothing animates.

Film: `film.html` exposes its timing tables, and a Node test checks them
against this spec: twelve chorus words starting on the bar grid from 40.28 s,
the first eight one bar long and the last four two bars; no picture is
scheduled outside its own line or word; Bevin is not visible before 36.31 s.
The rendered MP4 is checked with ffprobe (duration 70.87 s ± 0.1, 1920×1080,
H.264 + AAC) and then watched once in full by Chris before upload.

## Risk

- **Serving from mycelium.** The film streams from the site's two gunicorn
  workers through the Cloudflare tunnel. Fine for a handful of visitors; real
  traffic would need a proper media host.

## Out of scope

- Any Morgana change.
- Any mm-sporekles change.
- Re-timing or re-mixing either music track.
- Password protection, expiring links, view analytics.
- An admin UI for the member list or media.

## Amendments, 2026-12-17 (after launch)

- **Credits.** Two small lines follow the instruction line at the bottom left:
  the hornpipe credit (“Tricky’s Song (The Sailor’s Hornpipe)” by Dan Paladin,
  from Castle Crashers © The Behemoth) and the death-metal credit.
- **Portraits** sit centred in the space between the title and the foot of the
  page, not against the foot.
- **Balloons can be clicked.** A click or tap on a balloon blows that one
  balloon off the nearer side of the screen. Clicks on faces and the mute link
  are unaffected.
- **Short screens scroll.** A screen too short for the whole birthday page
  scrolls rather than cutting off its foot.
- **Hornpipe level.** The looping hornpipe plays at 80% rather than full
  volume. Under a greeting it still drops by 90%, to a tenth of that level.
- **Mark's swing.** Clicking Mark's portrait plays a 1.6-second sword-swing
  clip inside his medallion (frames 8–23 of `linkSwing.gif`, cropped to a
  192 px square around the character), once, then the portrait returns. His
  greeting starts 0.4 seconds in, on the GIF's frame 12. Clicking another
  face, or Chris, stops the clip and restores the portrait; if that happens
  before the greeting has started, it does not start. The clip is a sprite
  strip (`members/MarkSwing.jpg`) stepped by `sprite.js`, not a GIF, so the
  voice is tied to an exact frame. Under reduced motion there is no clip and
  the greeting plays at once. If the strip fails to load, the portrait stays
  and the greeting still plays. Any member can be given a clip through the
  `animation` field in `app/bevinbday.py`.
- **Jeslyn's speech bubble.** A speech bubble reading “Be sure to like and
  subscribe to my OnlyFlams!” appears above Jeslyn's portrait at a random
  moment 20 to 60 seconds after the party page opens, stays 5 seconds, and
  comes back 20 to 60 seconds after it last closed. Clicking the bubble
  closes it at once. It stops when the film is replayed and starts again
  with the party. It is shown under reduced motion too (it does not move).
  Any member can be given one through the `bubble` field.
- **Greeting address revision.** Mark's greeting is requested as
  `MarkNote.mp3?v=3`. His tile went live before the file was uploaded, and
  the CDN told browsers to keep that "not found" answer for four hours; the
  new address makes every browser fetch it afresh. `greeting_rev` in
  `app/bevinbday.py` does the same for any greeting that is replaced.
- **Hornpipe level, again.** 80% was still a bit loud: the looping hornpipe
  now plays at 70%, and under a greeting at a tenth of that.
- **Mark's recording trimmed.** The recording had 1.2 seconds of silence
  before his voice and 1.2 after. It is cut to the 0.66 seconds around the
  voice (hence `?v=3`), so the voice is heard as the clip reaches its frame,
  0.4 seconds after the click.
- **Jeslyn's bubble, more often.** The gap before each appearance is 10 to
  20 seconds, down from 20 to 60, and it stays 7 seconds rather than 5.
