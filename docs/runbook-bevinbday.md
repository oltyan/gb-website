# `/bevinbday` — film and media runbook

The page is off (404) until `BEVINBDAY_ASSETS_URL` is set. Its media is served by
the site itself from `/data/bevinbday` in its data volume on mycelium (step 5). Spec:
`docs/specs/2026-12-16-bevinbday-page-design.md`.

Source files: `/mnt/d/Pictures/Metal Birthday` (Windows
`D:\Pictures\Metal Birthday`) on the Windows desktop (WSL). WSL reads it in place; nothing
is copied and nothing in it is modified. Naming: photo `<Name>.jpg|png`,
greeting `<Name>Note.mp3|wav|m4a` (capitalisation does not matter:
`amandaNote.mp3` is fine), tracks `MetalVocalsF.mp3` and `SailorHornpipeF.mp3`,
paintings and `Bevin.png` for the film.

## 1. Render the film

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
cd ~/projects/gb-website/tools/bevinbday-film && npm install && npx playwright install chromium && node render.mjs --check && node render.mjs
```

This needs network access to Google Fonts (Almendra) and takes about ten
minutes. It writes `tools/bevinbday-film/out/film.mp4` and verifies it with
ffprobe (70.87 s ± 0.1, 1920×1080, H.264 + AAC, faststart). Details:
`tools/bevinbday-film/README.md`.

## 2. Watch it once in full (sign-off)

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
explorer.exe "$(wslpath -w ~/projects/gb-website/tools/bevinbday-film/out)"
```

Chris watches `film.mp4` once, start to finish, with sound. Do not upload
until he has. To change anything, edit `tools/bevinbday-film/film.html`
(timing tables at the top) and repeat step 1.

## 3. Build the upload folder

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
cd ~/projects/gb-website && scripts/bevinbday-media.sh "/mnt/d/Pictures/Metal Birthday" app/static/bevinbday-dev
```

Read the `greeting:` / `no greeting yet:` lines. Every member listed under
`greeting:` must have `"greeting": "<Name>Note.mp3"` in `MEMBERS` in
`app/bevinbday.py` (currently: Jeslyn, Mark, Amanda, Curtis); the rest stay `None`.
Chris's tile replays the film and takes no greeting. Changing `MEMBERS` is a
code change: commit, merge, let Jenkins deploy.

The script does not clean the output folder between runs, so a greeting removed
or renamed in the source leaves a stale file behind that step 5 would upload:
delete `app/static/bevinbday-dev` before re-running.

## 4. Check it locally

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
cd ~/projects/gb-website && FLASK_ENV=development BEVINBDAY_ASSETS_URL=/static/bevinbday-dev/ .venv/bin/flask --app app run --port 5000
```

Open `http://localhost:5000/bevinbday`. (Run `FLASK_ENV=development .venv/bin/flask --app app db upgrade` once first if `grogblossoms.db` does not exist. `make dev` also works but runs `sync-design`, which needs the mm-sporekles checkout.)

## 5. Copy the media to mycelium

The site serves the media itself, from the folder `/data/bevinbday` in its
data volume (`gb_data`), at `/bevinbday/media/`. The CDN bucket is not used:
its policy refuses every writer except the mm-sporekles uploader's own
account, and that uploader takes images only, 25 MB max.

Get the staging folder from step 3 (`app/static/bevinbday-dev/`: `film.mp4`,
`hornpipe.mp3` and `members/`) onto mycelium as `~/bevinbday-media`, for
example:

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
scp -r ~/projects/gb-website/app/static/bevinbday-dev mycelium:bevinbday-media
```

Then copy it into the volume and list it:

**RUN ON: MYCELIUM**

```bash
docker cp ~/bevinbday-media/. gb-website-app:/data/bevinbday && docker exec gb-website-app ls -lR /data/bevinbday
```

Expect `film.mp4` (about 28 MB), `hornpipe.mp3` and `members/` with seven
photos, one `<Name>Note.mp3` per recorded greeting and `MelissaSound.mp3`. The volume survives
deploys and container recreation. `docker cp` never deletes: to remove a stale
file, `docker exec gb-website-app rm /data/bevinbday/<file>`.

## 6. Switch the page on (once)

**RUN ON: MYCELIUM**

```bash
vim /opt/gb-website/secrets.env
```

Add the line `BEVINBDAY_ASSETS_URL=/bevinbday/media/`, then:

**RUN ON: MYCELIUM**

```bash
cd /Users/chris/Projects/gb-website && docker compose up -d --force-recreate
```

Check it:

**RUN ON: any host**

```bash
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" -H "Range: bytes=0-99" https://www.grogblossoms.com/bevinbday/media/film.mp4
```

Expect `206 video/mp4`. To switch the page off again, remove the line and
recreate the container: the page and its media both return 404.

Then run the manual checks from the spec's Testing section on
`https://www.grogblossoms.com/bevinbday`, on desktop Chrome, desktop Safari
and an iPhone.

## Replacing the film, or adding a greeting

1. Film: edit `tools/bevinbday-film/film.html`, repeat steps 1–3 and 5. No site deploy is needed. Visitors may get the old film for up to five minutes (the media is cached that long).
2. Greeting: put `<Name>Note.mp3|wav|m4a` in the source folder, repeat steps 3 and 5, and set that member's `greeting` to `"<Name>Note.mp3"` in `app/bevinbday.py` and merge. When replacing a recording that is already live, or if the change went live before the file was in the container, also raise that member's `greeting_rev` (start at 2): browsers keep the old answer for up to four hours otherwise. The media script levels loudness but does not cut silence: a recording with a long pause before the voice needs trimming by hand (add `atrim=start=<s>:end=<s>,asetpts=PTS-STARTPTS` after `loudnorm` in the script's `ffmpeg` filter; `ffmpeg -i <file> -af silencedetect=noise=-40dB:d=0.05 -f null -` shows where the voice starts and ends).

3. Medallion clip (Mark's sword swing): the clip is a strip of square frames in one JPEG, made from a GIF. It needs `ffmpeg`.

   **RUN ON: MYCELIUM**

   ```bash
   cd /Users/chris/Projects/gb-website && scripts/bevinbday-sprite.sh ~/bevinbday-media/source/linkSwing.gif ~/bevinbday-media/members/MarkSwing.jpg 8 192 305 238
   ```

   The arguments are the first frame to keep (counted from 1), the square's size in pixels, and its top-left corner. The script prints `frames` and `delays_ms`: put them, the file name and the frame the voice starts on (counted from 0 within the strip) in that member's `animation` entry in `app/bevinbday.py`. Then copy the strip into the volume before merging:

   **RUN ON: MYCELIUM**

   ```bash
   docker cp ~/bevinbday-media/members/MarkSwing.jpg gb-website-app:/data/bevinbday/members/MarkSwing.jpg
   ```

4. Speech bubble: set or remove that member's `bubble` text in `app/bevinbday.py` and merge. No media is involved.

5. Written message (Melissa's speech-bubble badge): the lines and the sound's file name are that member's `says` entry in `app/bevinbday.py`. The sound is optional. Put it in the source folder as `<Name>Sound.mp3|wav|m4a` and repeat steps 3 and 5: the media script cuts the silence from both ends, levels it and writes `members/<Name>Sound.mp3`. Timing (each line stays 7 seconds, the next appears 2.5 seconds after the one before) is `SAY_STAY` and `SAY_GAP` in `app/static/bevinbday/says.js`.

Put new media in the container before merging the change that uses it, and do not request a media URL before its file is in place: the CDN in front keeps a "not found" answer for a few minutes.

## Notes

- The media folder can be moved with `BEVINBDAY_MEDIA_DIR` (default
  `/data/bevinbday`). `BEVINBDAY_ASSETS_URL` may still be any other base URL
  that serves the same file names; the `/bevinbday/media/` route is only used
  when the setting points at it.
- The film is served by the site's two gunicorn workers through the Cloudflare
  tunnel. That suits a handful of visitors, not real traffic.
- Unlisted is not private. Anyone with a URL can fetch these files.
