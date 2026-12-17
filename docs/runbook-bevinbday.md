# `/bevinbday` — film and media runbook

The page is off (404) until `BEVINBDAY_ASSETS_URL` is set. Its media lives in
the CDN bucket under `bevinbday/`, outside the mm-sporekles uploader (which
takes images only, 25 MB max). Spec:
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
`app/bevinbday.py` (at launch: Jeslyn, Amanda, Curtis); the rest stay `None`.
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

## 5. Upload

Needs an AWS profile that can write to `gb-design-assets` and invalidate
distribution `E1KERTUPUSBD9U`. Confirm first:

**RUN ON: any host with mm-cli-admin SSO**

```bash
aws s3 ls s3://gb-design-assets/ --profile mm-cli-admin
```

If that lists `assets/` and `manifest.json`, upload and invalidate:

**RUN ON: YOUR WINDOWS DESKTOP (WSL), the machine that built the staging folder in step 3, with mm-cli-admin SSO**

```bash
aws s3 sync ~/projects/gb-website/app/static/bevinbday-dev/ s3://gb-design-assets/bevinbday/ --profile mm-cli-admin --cache-control "public, max-age=300"
```

**RUN ON: any host with mm-cli-admin SSO**

```bash
aws cloudfront create-invalidation --distribution-id E1KERTUPUSBD9U --paths "/bevinbday/*" --profile mm-cli-admin
```

`sync` never deletes: a file removed locally stays in the bucket. Check:

**RUN ON: any host**

```bash
curl -sI https://design-assets.grogblossoms.com/bevinbday/film.mp4 | head -5
```

**RUN ON: any host**

```bash
curl -s -o /dev/null -w "%{http_code}\n" -H "Range: bytes=0-99" https://design-assets.grogblossoms.com/bevinbday/film.mp4
```

Expect `200` with `content-type: video/mp4`, then `206`.

## 6. Switch the page on (once)

**RUN ON: MYCELIUM**

```bash
vim /opt/gb-website/secrets.env
```

Add the line `BEVINBDAY_ASSETS_URL=https://design-assets.grogblossoms.com/bevinbday/`, then:

**RUN ON: MYCELIUM**

```bash
cd /Users/chris/Projects/gb-website && docker compose up -d --force-recreate
```

To switch it off again, remove the line and recreate the container.

Then run the manual checks from the spec's Testing section on the live URL, on
desktop Chrome, desktop Safari and an iPhone.

## Replacing the film, or adding a greeting

1. Film: edit `tools/bevinbday-film/film.html`, repeat steps 1–3 and 5. No site deploy is needed.
2. Greeting: put `<Name>Note.mp3|wav|m4a` in the source folder, repeat steps 3 and 5, and set that member's `greeting` to `"<Name>Note.mp3"` in `app/bevinbday.py` and merge.

## Notes

- The mm-sporekles uploader ignores the `bevinbday/` prefix: it does not list
  it in `manifest.json` and only deletes keys it is asked to delete.
- Unlisted is not private. Anyone with a URL can fetch these files.
