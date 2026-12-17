# `/bevinbday` Page and Film Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An unlisted page at `/bevinbday` that shows a dedication, plays a rendered film, then lands on an interactive illuminated-manuscript Happy Birthday page with looping music, balloons, fireworks and clickable band-member medallions; plus the tooling that renders that film.

**Architecture:** One Flask route renders one standalone template. The roster is plain data in `app/bevinbday.py`. The browser side is five small dependency-free ES modules under `app/static/bevinbday/` (three pure, unit-tested with Node's test runner; one Web Audio wrapper tested against a fake context; one DOM wiring file). The film is a separate tool under `tools/bevinbday-film/`: one HTML page that draws any moment from a time value, and a Node script that steps headless Chromium (Playwright) through every frame and joins them with the track using ffmpeg. All media is served from the CDN bucket under `bevinbday/`, prepared by one shell script and uploaded with the AWS CLI.

**Tech Stack:** Python 3.12+, Flask 3, Jinja2, pytest; vanilla ES modules, Canvas 2D, Web Audio; `node --test` (Node 24); Playwright (film tool only, local to `tools/bevinbday-film/`); ffmpeg; AWS CLI.

**Spec:** `docs/specs/2026-12-16-bevinbday-page-design.md`

## Global Constraints

- Dedication copy is exactly `To Bevin,` and `From the Grog Blossoms` on two lines. Birthday title is exactly `Happy Birthday` and `Bevin!` (the H is a gold initial on a blue square; `Bevin!` is red, on its own line).
- Instruction line, exact text: `Click a face to hear their greeting · Click Chris to play the music video again`. There is no "Watch again" control anywhere; the only control link is `Mute music` / `Unmute music`. `Skip to the party` (shown only when the film fails to load) stays.
- Roster, in page order: Jeslyn, Mark, Keith, Chris, Melissa, Amanda, Curtis. Chris is the middle entry and is drawn larger. Bevin is never in the roster.
- Greetings at launch: Jeslyn `JeslynNote.mp3`, Amanda `AmandaNote.mp3`, Curtis `CurtisNote.mp3`. Every member with a greeting has a small red play badge; clicking the photo or the badge plays it. Chris has no greeting: his medallion carries a circular-arrow replay badge and replays the film (roster entry `"action": "replay"`).
- While a greeting plays the hornpipe ducks to 10% volume (`DUCK = 0.1`).
- Config key is exactly `BEVINBDAY_ASSETS_URL`. Empty means the route returns 404.
- Bucket layout under the assets URL: `film.mp4`, `hornpipe.mp3`, `members/<Name>.jpg`, `members/<Name>Note.mp3`. Names are case-sensitive. The *source* files are matched case-insensitively and with any of `.mp3/.wav/.m4a` (greetings) or `.jpg/.jpeg/.png` (photos): `amandaNote.mp3` and `CurtisNote.m4a` are real inputs.
- Source folder: `/mnt/d/Pictures/Metal Birthday` (Windows `D:\Pictures\Metal Birthday` on the Windows desktop (WSL)). It is read in place; never modified, never committed. There is no H: drive in any step.
- Bucket `gb-design-assets`, distribution `E1KERTUPUSBD9U`, hostname `design-assets.grogblossoms.com`. Production assets URL: `https://design-assets.grogblossoms.com/bevinbday/`.
- The template does not extend `base.html`. The page is not added to the nav, `sitemap.xml`, or `robots.txt`.
- Response header `X-Robots-Tag: noindex, nofollow` and the matching robots meta tag are both required.
- Font: Almendra 700 from Google Fonts, via `--bday-font`, declared once at the top of the template (and once at the top of `film.html`). Not Londrina Solid.
- Look: parchment ground, blue/gold/red ruled border, gold corner bosses, green side vines with red berries, round gold-ringed medallion photos warm-tinted by a CSS filter, names in small capitals. Palette: parchment `#e9dcbe`, ink `#2a1c10`, blue `#1d3a78`, red `#8f2a1a`, gold `#c8a02a` / `#f0d77a`, green `#2f6b3a`.
- No npm packages for the site, no build step, no new Python dependencies. The only npm dependency in the repo is Playwright in `tools/bevinbday-film/package.json`, local to that folder; the site's Docker image copies only `app/` and the deploy gate never touches `tools/`.
- Bounce constants: spring stiffness 260, damping 9, peak hop **8 px**, clock rate 0.5. Balloons: at most 5 live, 8 slots, 8–12 s rise, flat fill with ink outline. Fireworks: eight-stroke starbursts, about one a second, ~1 s grow-and-fade each, no glow.
- Lint and format. Jenkins runs only `ruff check app tests scripts` and `pytest -v` in a Python-only image (no Node, no ffmpeg). It does **not** run black. Local `black` would reformat three pre-existing files, so the rule is: **black-format only files this branch created** (`app/bevinbday.py`, `tests/test_bevinbday.py`, `tests/test_bevinbday_media.py`), by naming them explicitly (`.venv/bin/black <files>`); never run `black app tests scripts` and never reformat a pre-existing file (for example `app/blueprints/public/views.py`: wrap new lines by hand to the 100-column limit, which `ruff` enforces). Line length is 100 (`pyproject.toml`).
- JS tests (`make test-js`) and the film's checks are local only.
- No source media (photos, audio, paintings, art prepared from them, renders) is committed. `app/static/bevinbday-dev/`, `tools/bevinbday-film/art/`, `tools/bevinbday-film/out/` and `tools/bevinbday-film/node_modules/` are git-ignored.
- No agent runs `aws s3`, `aws cloudfront`, or anything on mycelium, and no agent changes the production env. Those, and Chris's sign-off that he has watched the finished film once in full, are operator steps in the runbook (Task 14).
- Work on branch `claude/bevinbday-page` in `~/projects/gb-website`. Set up once: `uv venv && uv pip install -e ".[dev]"`. Run Python tools as `.venv/bin/pytest`, `.venv/bin/ruff`, `.venv/bin/black`.

## Review Focus

1. **`BEVINBDAY_ASSETS_URL` set without a trailing slash** → URLs must still be `…/bevinbday/film.mp4`, not `…/bevinbdayfilm.mp4`. Pinned in Task 3.
2. **A member name with a space or apostrophe** → the URL is percent-encoded and the HTML is escaped, not broken. Pinned in Task 1 and Task 3.
3. **A visitor double-clicks a member, or clicks a second member mid-greeting** → exactly one voice plays, and the music returns from 10% to full volume only when the last voice ends. Pinned in Task 7.
4. **A greeting file is missing on the CDN** → that medallion goes silent (dimmed); the music does not stay ducked and other medallions still work. Pinned in Task 7.
5. **The tab is left open for an hour** → balloon and spark counts stay capped and letter offsets stay bounded. Pinned in Tasks 4, 5 and 6.
6. **Greeting source names that vary in case or extension** (`amandaNote.mp3`, `CurtisNote.m4a`) → the media script finds them and writes `<Name>Note.mp3`. Pinned in Task 13.
7. **Film legibility** → "You"/"YOU" sit below the nameplate, and the verse lines that straddle the fade-to-black never render grey on grey. Pinned by `node render.mjs --check` (Task 11), run in Task 12.
8. **Film picture and Bevin timing** → no picture is visible outside its own line or word and Bevin is invisible before 36.31 s, checked on every frame (Task 11); the timing tables match the spec (Task 10).
9. **Source media leaking into git** → art prepared from the paintings, Bevin's photo, renders and `node_modules` are all ignored (Tasks 11 and 13).

## File Structure

| File | Responsibility |
|---|---|
| `app/config.py` (modify) | Adds `BEVINBDAY_ASSETS_URL`. |
| `app/bevinbday.py` (create) | Roster data and `load_members`. No Flask imports. |
| `app/blueprints/public/views.py` (modify) | `GET /bevinbday`. |
| `app/templates/public/bevinbday.html` (create) | Standalone document: three sections, manuscript page, member medallions. |
| `app/static/bevinbday/bevinbday.css` (create) | All styling. |
| `app/static/bevinbday/bounce.js` (create) | Pure per-letter spring hops. |
| `app/static/bevinbday/balloons.js` (create) | Pure balloon state plus a flat canvas draw. |
| `app/static/bevinbday/fireworks.js` (create) | Pure starburst state plus a canvas draw. |
| `app/static/bevinbday/audio.js` (create) | Web Audio: looped music, one voice at a time, ducking, mute. |
| `app/static/bevinbday/main.js` (create) | DOM wiring: stages, animation loop, buttons. |
| `tools/bevinbday-film/film.html` (create) | The film as a page: `setT(seconds)` draws any frame; timing tables are JSON at the top. |
| `tools/bevinbday-film/render.mjs` (create) | Prepares art, steps Playwright through every frame, calls ffmpeg; also `--check` and `--stills`. |
| `tools/bevinbday-film/package.json`, `package-lock.json`, `README.md` (create) | Playwright only; how to render. |
| `tests/test_bevinbday.py` (create) | Roster, route, template, unlisted checks. |
| `tests/test_bevinbday_media.py` (create) | Runs the media script on synthetic input (skipped without ffmpeg). |
| `tests/js/*.test.mjs` (create) | Node tests: bounce, balloons, fireworks, audio, film timing tables, film render helpers (art preparation, verification). |
| `scripts/bevinbday-media.sh` (create) | Source folder + rendered film → upload-ready folder. |
| `docs/runbook-bevinbday.md` (create) | Render, prepare, upload, switch on, replace. |
| `Makefile`, `.gitignore`, `.env.example` (modify) | `test-js` target, ignore rules, config example. |

---

### Task 1: Roster and config

**Files:**
- Create: `app/bevinbday.py`
- Modify: `app/config.py`, `.env.example`
- Test: `tests/test_bevinbday.py`

**Interfaces:**
- Produces: `app.bevinbday.MEMBERS: list[dict]`; `app.bevinbday.Member(name: str, photo_url: str, greeting_url: str | None, replays_film: bool)`; `app.bevinbday.load_members(base_url: str, raw: list[dict] | None = None) -> list[Member]` (reads the module-level `MEMBERS` at call time when `raw` is `None`; raises `ValueError` on a bad entry); `app.bevinbday.asset_url(base_url: str, path: str) -> str`; config key `BEVINBDAY_ASSETS_URL: str`.

- [x] **Step 1: Write the failing tests**

Create `tests/test_bevinbday.py`:

```python
import pytest

from app import bevinbday

BASE = "https://cdn.example.test/bevinbday/"


def test_roster_is_the_seven_members_with_chris_in_the_middle():
    names = [m["name"] for m in bevinbday.MEMBERS]
    assert names == ["Jeslyn", "Mark", "Keith", "Chris", "Melissa", "Amanda", "Curtis"]
    assert names[len(names) // 2] == "Chris"
    assert "Bevin" not in names


def test_real_roster_loads():
    members = bevinbday.load_members(BASE)
    assert len(members) == 7
    assert members[0].photo_url == BASE + "members/Jeslyn.jpg"


def test_only_chris_replays_the_film():
    members = bevinbday.load_members(BASE)
    assert [m.name for m in members if m.replays_film] == ["Chris"]
    chris = members[3]
    assert chris.greeting_url is None


def test_load_members_reads_the_replay_action():
    (m,) = bevinbday.load_members(BASE, [{"name": "A", "photo": "A.jpg", "action": "replay"}])
    assert m.replays_film is True
    (n,) = bevinbday.load_members(BASE, [{"name": "A", "photo": "A.jpg"}])
    assert n.replays_film is False


def test_load_members_builds_urls_under_members():
    raw = [{"name": "Jeslyn", "photo": "Jeslyn.jpg", "greeting": "JeslynNote.mp3"}]
    (m,) = bevinbday.load_members(BASE, raw)
    assert m.name == "Jeslyn"
    assert m.photo_url == BASE + "members/Jeslyn.jpg"
    assert m.greeting_url == BASE + "members/JeslynNote.mp3"


def test_load_members_allows_a_missing_greeting():
    (m,) = bevinbday.load_members(BASE, [{"name": "Mark", "photo": "Mark.jpg", "greeting": None}])
    assert m.greeting_url is None
    (m2,) = bevinbday.load_members(BASE, [{"name": "Mark", "photo": "Mark.jpg"}])
    assert m2.greeting_url is None


def test_load_members_adds_the_trailing_slash():
    (m,) = bevinbday.load_members(BASE.rstrip("/"), [{"name": "A", "photo": "A.jpg"}])
    assert m.photo_url == BASE + "members/A.jpg"


def test_load_members_percent_encodes_file_names():
    (m,) = bevinbday.load_members(BASE, [{"name": "Mary Ann", "photo": "Mary Ann.jpg"}])
    assert m.photo_url == BASE + "members/Mary%20Ann.jpg"


@pytest.mark.parametrize(
    "entry",
    [
        {"photo": "A.jpg"},
        {"name": "", "photo": "A.jpg"},
        {"name": "A"},
        {"name": "A", "photo": ""},
        {"name": "A", "photo": "../A.jpg"},
        {"name": "A", "photo": "x/A.jpg"},
        {"name": "A", "photo": "x\\A.jpg"},
        {"name": "A", "photo": "A.jpg", "greeting": "../A.mp3"},
        {"name": "A", "photo": "A.jpg", "greeting": "https://evil.test/a.mp3"},
        {"name": "A", "photo": "A.jpg", "greeting": ""},
        {"name": "A", "photo": "A.jpg", "action": "explode"},
        {"name": "A", "photo": "A.jpg", "action": "replay", "greeting": "ANote.mp3"},
    ],
)
def test_load_members_rejects_bad_entries(entry):
    with pytest.raises(ValueError):
        bevinbday.load_members(BASE, [entry])


def test_asset_url():
    assert bevinbday.asset_url(BASE, "film.mp4") == BASE + "film.mp4"
    assert bevinbday.asset_url(BASE.rstrip("/"), "film.mp4") == BASE + "film.mp4"


def test_config_defaults_to_off(app):
    assert app.config["BEVINBDAY_ASSETS_URL"] == ""
```

- [x] **Step 2: Run to verify failure**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q`
Expected: collection error, `cannot import name 'bevinbday' from 'app'`.

- [x] **Step 3: Implement**

Create `app/bevinbday.py`:

```python
"""Roster for the unlisted /bevinbday page.

Plain data plus a loader. File names follow the source folder's convention
(`<Name>.jpg`, `<Name>Note.mp3`) and live under `members/` in the assets
folder. Bucket keys are case-sensitive: names here must match the uploaded
files exactly. `greeting` is None until that member's recording is uploaded.
An entry with `"action": "replay"` has no greeting: its tile replays the film.
"""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import quote

MEMBERS: list[dict] = [
    {"name": "Jeslyn", "photo": "Jeslyn.jpg", "greeting": "JeslynNote.mp3"},
    {"name": "Mark", "photo": "Mark.jpg", "greeting": None},
    {"name": "Keith", "photo": "Keith.jpg", "greeting": None},
    {"name": "Chris", "photo": "Chris.jpg", "action": "replay"},
    {"name": "Melissa", "photo": "Melissa.jpg", "greeting": None},
    {"name": "Amanda", "photo": "Amanda.jpg", "greeting": None},
    {"name": "Curtis", "photo": "Curtis.jpg", "greeting": None},
]


@dataclass(frozen=True)
class Member:
    name: str
    photo_url: str
    greeting_url: str | None
    replays_film: bool = False


def _base(base_url: str) -> str:
    return base_url if base_url.endswith("/") else base_url + "/"


def asset_url(base_url: str, path: str) -> str:
    """URL of a file directly under the assets folder."""
    return _base(base_url) + quote(path)


def _file_name(entry: dict, field: str) -> str:
    value = entry.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"bevinbday member {entry.get('name')!r}: {field} is required")
    if "/" in value or "\\" in value or ".." in value:
        raise ValueError(f"bevinbday member {entry.get('name')!r}: {field} must be a bare file name")
    return value


def load_members(base_url: str, raw: list[dict] | None = None) -> list[Member]:
    entries = MEMBERS if raw is None else raw
    out: list[Member] = []
    for entry in entries:
        name = entry.get("name")
        if not isinstance(name, str) or not name.strip():
            raise ValueError("bevinbday member: name is required")
        photo = _file_name(entry, "photo")
        greeting = None if entry.get("greeting") is None else _file_name(entry, "greeting")
        action = entry.get("action")
        if action not in (None, "replay"):
            raise ValueError(f"bevinbday member {name!r}: unknown action {action!r}")
        if action and greeting:
            raise ValueError(f"bevinbday member {name!r}: an action and a greeting cannot be combined")
        out.append(
            Member(
                name=name,
                photo_url=asset_url(base_url, f"members/{photo}"),
                greeting_url=asset_url(base_url, f"members/{greeting}") if greeting else None,
                replays_film=action == "replay",
            )
        )
    return out
```

In `app/config.py`, add a field to the `Config` dataclass after `SPOREKLES_TENANT: str`:

```python
    BEVINBDAY_ASSETS_URL: str
```

and in `load_config(...)` after the `SPOREKLES_TENANT=` line:

```python
        BEVINBDAY_ASSETS_URL=_env("BEVINBDAY_ASSETS_URL", ""),
```

Append to `.env.example`:

```
# Unlisted /bevinbday page. Base URL of its media folder; empty = page is off (404).
# Production: https://design-assets.grogblossoms.com/bevinbday/
# Local dev:  /static/bevinbday-dev/   (see docs/runbook-bevinbday.md)
BEVINBDAY_ASSETS_URL=
```

- [x] **Step 4: Run to verify pass**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q && .venv/bin/ruff check app tests && .venv/bin/black --check app tests`
Expected: all pass, no lint or format errors.

- [x] **Step 5: Commit**

```bash
git add app/bevinbday.py app/config.py .env.example tests/test_bevinbday.py
git commit -m "feat(bevinbday): roster data, loader and assets config"
```



---

### Task 2: Launch greetings (Curtis and Amanda)

Task 1 shipped `MEMBERS` with a greeting only for Jeslyn. The spec has three members with greetings at launch.

**Files:**
- Modify: `app/bevinbday.py`
- Test: `tests/test_bevinbday.py` (modify one test, append one)

**Interfaces:**
- Produces: `MEMBERS` entries for Amanda and Curtis with `"greeting": "AmandaNote.mp3"` and `"greeting": "CurtisNote.mp3"` (always `.mp3`: the media script converts every source to that name). Nothing else changes.

- [ ] **Step 1: Update and add the tests**

In `tests/test_bevinbday.py`, replace `test_real_roster_loads` with:

```python
def test_real_roster_loads():
    members = bevinbday.load_members(BASE)
    assert len(members) == 7
    assert members[0].photo_url == BASE + "members/Jeslyn.jpg"
    with_greeting = {m.name: m.greeting_url for m in members if m.greeting_url}
    assert with_greeting == {
        "Jeslyn": BASE + "members/JeslynNote.mp3",
        "Amanda": BASE + "members/AmandaNote.mp3",
        "Curtis": BASE + "members/CurtisNote.mp3",
    }
```

and append:

```python
def test_greetings_at_launch_are_jeslyn_amanda_and_curtis():
    greetings = {m["name"]: m.get("greeting") for m in bevinbday.MEMBERS}
    assert greetings == {
        "Jeslyn": "JeslynNote.mp3",
        "Mark": None,
        "Keith": None,
        "Chris": None,
        "Melissa": None,
        "Amanda": "AmandaNote.mp3",
        "Curtis": "CurtisNote.mp3",
    }
```

- [ ] **Step 2: Run to verify failure**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q`
Expected: the two tests above fail (Amanda and Curtis have `None`); everything else passes.

- [ ] **Step 3: Implement**

In `app/bevinbday.py`, change the Amanda and Curtis lines of `MEMBERS` to:

```python
    {"name": "Amanda", "photo": "Amanda.jpg", "greeting": "AmandaNote.mp3"},
    {"name": "Curtis", "photo": "Curtis.jpg", "greeting": "CurtisNote.mp3"},
```

- [ ] **Step 4: Run to verify pass**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q && .venv/bin/ruff check app tests scripts && .venv/bin/black --check app/bevinbday.py tests/test_bevinbday.py`
Expected: all pass. (If `black --check` reports one of those two files, run `.venv/bin/black app/bevinbday.py tests/test_bevinbday.py`; both are files this branch created.)

- [ ] **Step 5: Commit**

```bash
git add app/bevinbday.py tests/test_bevinbday.py
git commit -m "feat(bevinbday): Amanda and Curtis greetings at launch"
```

---

### Task 3: Route and template

**Files:**
- Modify: `app/blueprints/public/views.py`
- Create: `app/templates/public/bevinbday.html`
- Test: `tests/test_bevinbday.py` (append)

**Interfaces:**
- Consumes: `load_members`, `asset_url`, `BEVINBDAY_ASSETS_URL` from Task 1; the launch roster from Task 2.
- Produces: `GET /bevinbday`. The DOM contract that Task 8 (`main.js`) and Task 9 (CSS) rely on:
  - `<main id="bday" data-stage="dedication" data-hornpipe="<url>">`; `data-stage` is one of `dedication`, `film`, `party`.
  - `#bday-play` (button), `#bday-error` (paragraph, `hidden`), `#bday-skip` (button inside `#bday-error`).
  - `#bday-video` (`<video>` with `src` set to the film URL).
  - Party: `.bday-page` wrapper containing `.bday-frame` (with four `.bday-boss`), two `.bday-vine` SVGs, `#bday-sky` (`<canvas>`), `#bday-title` (`<h1>`), `.bday-members`, `#bday-hint`, `.bday-controls`.
  - `#bday-title` contains `.bday-initial` (the H), `.bday-title__rest` and `.bday-title__line--2`; each of those three carries `data-bounce` (the text `main.js` splits into hopping letters).
  - `.bday-member` buttons, each containing `.bday-member__medal` (holding `.bday-member__photo` and, when applicable, one badge) and `.bday-member__name`. One with a greeting carries `data-greeting="<url>"` and a `.bday-badge--play`; one without is `disabled`, has no `data-greeting` and no badge; the replay one carries `data-action="replay"` and class `bday-member--replay`, is enabled, has no `data-greeting`, and a `.bday-badge--replay`.
  - `#bday-mute` (button, `aria-pressed="false"`). There is no `#bday-again`.
  - Sections: `#bday-dedication`, `#bday-film`, `#bday-party`.

- [ ] **Step 1: Write the failing tests**

Add `import re` as the first line of `tests/test_bevinbday.py` (above `import pytest`; ruff rejects an import in the middle of a file), then append:

```python
HINT = "Click a face to hear their greeting · Click Chris to play the music video again"


def _tiles(body):
    """Each member tile as (opening tag, full button markup)."""
    full = re.findall(r"<button[^>]*bday-member[^>]*>.*?</button>", body, re.S)
    return [(re.match(r"<button[^>]*>", t).group(0), t) for t in full]


@pytest.fixture
def on(app):
    app.config["BEVINBDAY_ASSETS_URL"] = BASE
    return app


def test_page_is_404_when_not_configured(client):
    assert client.get("/bevinbday").status_code == 404


def test_page_is_404_when_configured_blank(client, app):
    app.config["BEVINBDAY_ASSETS_URL"] = "   "
    assert client.get("/bevinbday").status_code == 404


def test_page_renders_the_three_parts(client, on):
    r = client.get("/bevinbday")
    assert r.status_code == 200
    body = r.data.decode()
    assert "To Bevin," in body
    assert "From the Grog Blossoms" in body
    assert 'id="bday-play"' in body
    assert f'src="{BASE}film.mp4"' in body
    assert f'data-hornpipe="{BASE}hornpipe.mp3"' in body
    assert 'aria-label="Happy Birthday Bevin!"' in body
    assert '<span class="bday-initial" data-bounce>H</span>' in body
    assert '<span class="bday-title__rest" data-bounce>appy Birthday</span>' in body
    assert ">Bevin!</span>" in body
    assert 'data-stage="dedication"' in body


def test_page_uses_almendra_and_not_the_old_font(client, on):
    body = client.get("/bevinbday").data.decode()
    assert "family=Almendra" in body
    assert "--bday-font" in body
    assert "Londrina" not in body


def test_page_handles_a_base_url_without_trailing_slash(client, app):
    app.config["BEVINBDAY_ASSETS_URL"] = BASE.rstrip("/")
    body = client.get("/bevinbday").data.decode()
    assert f'src="{BASE}film.mp4"' in body
    assert f'data-hornpipe="{BASE}hornpipe.mp3"' in body


def test_page_is_unlisted(client, on):
    r = client.get("/bevinbday")
    assert r.headers["X-Robots-Tag"] == "noindex, nofollow"
    body = r.data.decode()
    assert '<meta name="robots" content="noindex, nofollow">' in body
    assert "Ship's Log" not in body  # the site nav: this page must not extend base.html
    assert "bevinbday" not in client.get("/sitemap.xml").data.decode()
    assert "bevinbday" not in client.get("/robots.txt").data.decode()
    assert "bevinbday" not in client.get("/").data.decode()


def test_one_tile_per_member_in_order(client, on):
    body = client.get("/bevinbday").data.decode()
    names = re.findall(r'<span class="bday-member__name">([^<]+)</span>', body)
    assert names == ["Jeslyn", "Mark", "Keith", "Chris", "Melissa", "Amanda", "Curtis"]
    assert f'src="{BASE}members/Chris.jpg"' in body
    assert "Bevin.jpg" not in body


def test_chris_is_the_middle_tile_and_replays_the_film(client, on):
    body = client.get("/bevinbday").data.decode()
    tiles = _tiles(body)
    opening, full = tiles[3]
    assert 'data-action="replay"' in opening
    assert "bday-member--replay" in opening
    assert "disabled" not in opening
    assert "data-greeting" not in opening
    assert "bday-badge--replay" in full
    assert "bday-badge--play" not in full
    assert sum('data-action="replay"' in o for o, _ in tiles) == 1


def test_launch_roster_shows_three_play_badges_and_one_replay_badge(client, on):
    tiles = _tiles(client.get("/bevinbday").data.decode())
    by_name = {re.search(r"bday-member__name\">([^<]+)<", f).group(1): (o, f) for o, f in tiles}
    badged = sorted(n for n, (_, f) in by_name.items() if "bday-badge--play" in f)
    assert badged == ["Amanda", "Curtis", "Jeslyn"]
    for name in badged:
        assert f'data-greeting="{BASE}members/{name}Note.mp3"' in by_name[name][0]
    for name in ("Mark", "Keith", "Melissa"):
        opening, full = by_name[name]
        assert "disabled" in opening
        assert "bday-badge" not in full


def test_member_without_greeting_is_disabled_and_has_no_badge(client, on, monkeypatch):
    monkeypatch.setattr(
        bevinbday,
        "MEMBERS",
        [
            {"name": "Jeslyn", "photo": "Jeslyn.jpg", "greeting": "JeslynNote.mp3"},
            {"name": "Mark", "photo": "Mark.jpg", "greeting": None},
        ],
    )
    tiles = _tiles(client.get("/bevinbday").data.decode())
    assert len(tiles) == 2
    assert f'data-greeting="{BASE}members/JeslynNote.mp3"' in tiles[0][0]
    assert "disabled" not in tiles[0][0]
    assert "bday-badge--play" in tiles[0][1]
    assert "data-greeting" not in tiles[1][0]
    assert "disabled" in tiles[1][0]
    assert "bday-badge" not in tiles[1][1]


def test_instruction_line_and_controls(client, on):
    body = client.get("/bevinbday").data.decode()
    assert f'<p id="bday-hint" class="bday-hint">{HINT}</p>' in body
    assert 'id="bday-mute"' in body
    assert ">Mute music<" in body
    assert "Watch again" not in body
    assert 'id="bday-again"' not in body


def test_party_has_the_manuscript_furniture(client, on):
    body = client.get("/bevinbday").data.decode()
    assert body.count('class="bday-boss') == 4
    assert body.count("bday-vine ") >= 2
    assert 'id="bday-sky"' in body


def test_empty_roster_renders_without_tiles(client, on, monkeypatch):
    monkeypatch.setattr(bevinbday, "MEMBERS", [])
    r = client.get("/bevinbday")
    assert r.status_code == 200
    assert "bday-member__name" not in r.data.decode()


def test_member_name_is_html_escaped(client, on, monkeypatch):
    entry = {"name": 'O\'Malley "<b>"', "photo": "O'Malley.jpg", "greeting": None}
    monkeypatch.setattr(bevinbday, "MEMBERS", [entry])
    body = client.get("/bevinbday").data.decode()
    assert "<b>" not in body
    assert "O%27Malley.jpg" in body
```

- [ ] **Step 2: Run to verify failure**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q`
Expected: the new tests fail (`test_page_is_404_when_not_configured` passes by accident, since the route does not exist; the rest fail with 404).

- [ ] **Step 3: Implement the route**

In `app/blueprints/public/views.py`, change the Flask import line to:

```python
from flask import Blueprint, abort, current_app, make_response, render_template, request
```

add above the existing `from app.extensions import db` line (so ruff's import sorting is satisfied; `app` sorts before `app.extensions`):

```python
from app import bevinbday as bevinbday_data
```

and append at the end of the file (wrap by hand; do not run black on this pre-existing file):

```python
@bp.get("/bevinbday")
def bevinbday():
    """Unlisted birthday page. Off (404) until its assets URL is configured."""
    base = (current_app.config.get("BEVINBDAY_ASSETS_URL") or "").strip()
    if not base:
        abort(404)
    resp = make_response(
        render_template(
            "public/bevinbday.html",
            film_url=bevinbday_data.asset_url(base, "film.mp4"),
            hornpipe_url=bevinbday_data.asset_url(base, "hornpipe.mp3"),
            members=bevinbday_data.load_members(base),
        )
    )
    resp.headers["X-Robots-Tag"] = "noindex, nofollow"
    return resp
```

- [ ] **Step 4: Implement the template**

Create `app/templates/public/bevinbday.html`:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>For Bevin</title>
  {# THE FONT. This page must match the film (tools/bevinbday-film/film.html).
     To change it, change the <link> below and --bday-font in the <style> under
     it. Nothing else. #}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Almendra:ital,wght@0,700;1,700&display=swap" rel="stylesheet">
  <style>:root { --bday-font: "Almendra", Georgia, serif; }</style>
  <link rel="stylesheet" href="{{ url_for('static', filename='bevinbday/bevinbday.css') }}">
</head>
<body>
{# A vine with red berries for one side of the manuscript page. #}
{% macro vine(side) %}
<svg class="bday-vine bday-vine--{{ side }}" viewBox="0 0 100 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <path d="M30 800 C72 700 8 620 42 520 C76 430 8 360 40 250 C62 190 30 150 46 100" fill="none" stroke="#2f6b3a" stroke-width="5" stroke-linecap="round"/>
  <g fill="#2f6b3a">
    <ellipse cx="62" cy="640" rx="20" ry="8" transform="rotate(-35 62 640)"/>
    <ellipse cx="20" cy="470" rx="20" ry="8" transform="rotate(30 20 470)"/>
    <ellipse cx="66" cy="330" rx="20" ry="8" transform="rotate(-40 66 330)"/>
    <ellipse cx="22" cy="190" rx="20" ry="8" transform="rotate(35 22 190)"/>
  </g>
  <g fill="#8f2a1a" stroke="#2a1c10" stroke-width="1.5">
    <circle cx="42" cy="520" r="9"/><circle cx="40" cy="250" r="9"/>
    <circle cx="24" cy="700" r="7"/><circle cx="46" cy="100" r="8"/>
  </g>
</svg>
{% endmacro %}
<main id="bday" data-stage="dedication" data-hornpipe="{{ hornpipe_url }}">

  <section id="bday-dedication" class="bday-section">
    <div class="bday-ded-frame" aria-hidden="true"></div>
    <p class="bday-dedication__text">To Bevin,<br><small>From the Grog Blossoms</small></p>
    <button id="bday-play" class="bday-play" type="button" aria-label="Play">
      <svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true"><path d="M6 3v18l15-9z" fill="#f0d77a"/></svg>
    </button>
    <p id="bday-error" class="bday-error" hidden>
      Couldn't load the film. Try again.
      <button id="bday-skip" class="bday-link" type="button">Skip to the party</button>
    </p>
  </section>

  <section id="bday-film" class="bday-section">
    <video id="bday-video" src="{{ film_url }}" controls playsinline preload="metadata"></video>
  </section>

  <section id="bday-party" class="bday-section">
    <div class="bday-page">
      <div class="bday-frame" aria-hidden="true">
        <i class="bday-boss bday-boss--tl"></i><i class="bday-boss bday-boss--tr"></i>
        <i class="bday-boss bday-boss--bl"></i><i class="bday-boss bday-boss--br"></i>
      </div>
      {{ vine("left") }}
      {{ vine("right") }}
      <canvas id="bday-sky" aria-hidden="true"></canvas>
      <h1 id="bday-title" class="bday-title" aria-label="Happy Birthday Bevin!">
        <span class="bday-title__line bday-title__line--1" aria-hidden="true"><span class="bday-initial" data-bounce>H</span><span class="bday-title__rest" data-bounce>appy Birthday</span></span>
        <span class="bday-title__line bday-title__line--2" aria-hidden="true" data-bounce>Bevin!</span>
      </h1>
      <div class="bday-members">
        {% for m in members %}
        <button class="bday-member{% if m.replays_film %} bday-member--replay{% endif %}" type="button"
                {% if m.replays_film %}data-action="replay" aria-label="{{ m.name }}: play the music video again"{% elif m.greeting_url %}data-greeting="{{ m.greeting_url }}" aria-label="Play {{ m.name }}'s birthday message"{% else %}disabled aria-label="{{ m.name }}"{% endif %}>
          <span class="bday-member__medal">
            <img class="bday-member__photo" src="{{ m.photo_url }}" alt="" width="160" height="160">
            {% if m.replays_film %}
            <span class="bday-badge bday-badge--replay" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 3.5v5h-5"/></svg></span>
            {% elif m.greeting_url %}
            <span class="bday-badge bday-badge--play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3v18l15-9z"/></svg></span>
            {% endif %}
          </span>
          <span class="bday-member__name">{{ m.name }}</span>
        </button>
        {% endfor %}
      </div>
      <p id="bday-hint" class="bday-hint">Click a face to hear their greeting · Click Chris to play the music video again</p>
      <div class="bday-controls">
        <button id="bday-mute" class="bday-link" type="button" aria-pressed="false">Mute music</button>
      </div>
    </div>
  </section>

</main>
<script type="module" src="{{ url_for('static', filename='bevinbday/main.js') }}"></script>
</body>
</html>
```

- [ ] **Step 5: Run to verify pass**

Run: `.venv/bin/pytest -q && .venv/bin/ruff check app tests scripts && .venv/bin/black --check app/bevinbday.py tests/test_bevinbday.py`
Expected: the whole suite passes; no lint or format errors.

- [ ] **Step 6: Commit**

```bash
git add app/blueprints/public/views.py app/templates/public/bevinbday.html tests/test_bevinbday.py
git commit -m "feat(bevinbday): unlisted route and standalone manuscript template"
```


---

### Task 4: Letter bounce (pure JS) and the JS test target

**Files:**
- Create: `app/static/bevinbday/bounce.js`, `tests/js/bounce.test.mjs`, `tests/js/rng.mjs`
- Modify: `Makefile`

**Interfaces:**
- Produces: `spring(t, k, d) -> number`; `settleTime(s, eps = 1e-3) -> number`; `BOUNCE_SPRING = { k: 260, d: 9 }`; `HOP = 8`; `BOUNCE_RATE = 0.5`; `createBounce(letters: number, rand = Math.random) -> { at(wallSeconds: number): number[], stop(): void, pending(): number }` (vertical offset in px per letter; negative is up). Test helper `mulberry32(seed) -> () => number` in `tests/js/rng.mjs`, reused by Tasks 5 and 6.

- [ ] **Step 1: Add the test target and the failing test**

In `Makefile`, add `test-js` to the `.PHONY` line and add after the `test:` target (the explicit `*.test.mjs` glob keeps the `rng.mjs` helper from being run as a test):

```make
test-js:
	node --test tests/js/*.test.mjs
```

Create `tests/js/rng.mjs`:

```js
// Small seeded PRNG so animation tests are repeatable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

Create `tests/js/bounce.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spring, settleTime, createBounce, BOUNCE_SPRING, HOP } from "../../app/static/bevinbday/bounce.js";
import { mulberry32 } from "./rng.mjs";

test("the peak hop is 8 px, gentler than the deck's 13", () => {
  assert.equal(HOP, 8);
});

test("spring starts at 0 and settles at 1", () => {
  assert.equal(spring(0, 260, 9), 0);
  assert.equal(spring(-1, 260, 9), 0);
  const T = settleTime(BOUNCE_SPRING);
  assert.ok(T > 0 && T < 5, `settle time ${T}`);
  assert.ok(Math.abs(1 - spring(T + 0.01, 260, 9)) < 1e-3);
});

test("letters start at rest", () => {
  const b = createBounce(14, mulberry32(1));
  assert.deepEqual(b.at(0), new Array(14).fill(0));
});

test("letters do hop, and independently", () => {
  const b = createBounce(6, mulberry32(2));
  let moved = new Array(6).fill(false);
  let differed = false;
  for (let t = 0; t < 20; t += 1 / 60) {
    const v = b.at(t);
    v.forEach((y, i) => { if (Math.abs(y) > 1) moved[i] = true; });
    if (Math.abs(v[0] - v[1]) > 1) differed = true;
  }
  assert.ok(moved.every(Boolean), "every letter moved");
  assert.ok(differed, "letters are not in lockstep");
});

test("offsets stay bounded and the kick list stays small over an hour", () => {
  const b = createBounce(14, mulberry32(3));
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    for (const y of b.at(t)) peak = Math.max(peak, Math.abs(y));
  }
  assert.ok(peak < HOP * 4, `peak ${peak}`);
  assert.ok(b.pending() < 14 * 12, `pending kicks ${b.pending()}`);
});

test("a hop returns to rest once kicks stop", () => {
  const b = createBounce(3, mulberry32(4));
  for (let t = 0; t < 5; t += 1 / 60) b.at(t);
  b.stop();
  const later = b.at(5 + 2 * settleTime(BOUNCE_SPRING) / 0.5 + 1);
  for (const y of later) assert.ok(Math.abs(y) < 0.05, `offset ${y}`);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `Cannot find module …/app/static/bevinbday/bounce.js`.

- [ ] **Step 3: Implement**

Create `app/static/bevinbday/bounce.js`:

```js
// Per-letter spring hops for the "Happy Birthday" title. Pure: no DOM.

export const BOUNCE_SPRING = { k: 260, d: 9 };
export const HOP = 8; // px, peak kick: gentle, so the words stay readable
export const BOUNCE_RATE = 0.5; // the bounce runs on its own half-speed clock

// Damped spring from 0 to 1 as a function of time (seconds).
export function spring(t, k, d) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(k);
  const z = d / (2 * w0);
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

// Seconds after which |1 - spring| stays below eps.
export function settleTime(s, eps = 1e-3) {
  const dt = 1 / 480;
  let last = 0;
  for (let t = 0; t <= 20; t += dt) if (Math.abs(1 - spring(t, s.k, s.d)) >= eps) last = t;
  return last + dt;
}

// Each letter gets random kicks: up, then an equal kick back down 0.16 s later.
// A settled up/down pair sums to zero and is dropped, so a long run stays bounded.
export function createBounce(letters, rand = Math.random, s = BOUNCE_SPRING) {
  const T = settleTime(s);
  const kicks = Array.from({ length: letters }, () => []);
  const nextAt = Array.from({ length: letters }, () => 0.2 + rand() * 1.2);
  let stopped = false;
  return {
    at(wall) {
      const t = wall * BOUNCE_RATE;
      return kicks.map((list, i) => {
        while (!stopped && t >= nextAt[i]) {
          const amp = HOP * (0.6 + rand() * 0.6);
          list.push({ t: nextAt[i], delta: -amp }, { t: nextAt[i] + 0.16, delta: amp });
          nextAt[i] += 0.6 + rand() * 0.8;
        }
        while (list.length >= 2 && t - list[1].t > T) list.splice(0, 2);
        return list.reduce((v, k) => v + k.delta * spring(t - k.t, s.k, s.d), 0);
      });
    },
    // No new hops; hops under way finish and settle.
    stop() { stopped = true; },
    // Kicks still being summed (for tests: must not grow without bound).
    pending() { return kicks.reduce((n, l) => n + l.length, 0); },
  };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add Makefile app/static/bevinbday/bounce.js tests/js/rng.mjs tests/js/bounce.test.mjs
git commit -m "feat(bevinbday): letter bounce and a node test target"
```

---

### Task 5: Balloons (pure JS, flat manuscript style)

**Files:**
- Create: `app/static/bevinbday/balloons.js`, `tests/js/balloons.test.mjs`

**Interfaces:**
- Consumes: `mulberry32` from `tests/js/rng.mjs` (tests only).
- Produces: `SLOTS = 8`; `MAX_VISIBLE = 5`; `INK = "#2a1c10"`; `BALLOON_COLORS = ["#8f2a1a", "#1d3a78", "#c8a02a", "#2f6b3a"]` (manuscript red, blue, gold, green); `createSlotPicker(n, rand) -> () => number`; `createBalloons({ rand = Math.random, maxVisible = MAX_VISIBLE, colors = BALLOON_COLORS } = {}) -> { update(t: number): void, live(t: number): Array<{ x: number, p: number, sway: number, color: string }>, count(): number }` where `x` is 0–1 across the width, `p` is 0–1 rise progress, `sway` is −1..1; `drawBalloons(ctx, w, h, balloons): void` (flat fill, ink outline, no gradients or highlights).

- [ ] **Step 1: Write the failing test**

Create `tests/js/balloons.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SLOTS, MAX_VISIBLE, INK, BALLOON_COLORS, createSlotPicker, createBalloons, drawBalloons,
} from "../../app/static/bevinbday/balloons.js";
import { mulberry32 } from "./rng.mjs";

test("every slot is used once before any repeats", () => {
  const pick = createSlotPicker(SLOTS, mulberry32(1));
  for (let bag = 0; bag < 50; bag++) {
    const seen = new Set();
    for (let i = 0; i < SLOTS; i++) seen.add(pick());
    assert.equal(seen.size, SLOTS, `bag ${bag}`);
  }
});

test("consecutive balloons never start in the same or an adjacent slot", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const pick = createSlotPicker(SLOTS, mulberry32(seed));
    let prev = pick();
    for (let i = 0; i < 400; i++) {
      const s = pick();
      assert.ok(Math.abs(s - prev) > 1, `seed ${seed}: ${prev} then ${s}`);
      prev = s;
    }
  }
});

test("never more than five live, over an hour", () => {
  const b = createBalloons({ rand: mulberry32(7) });
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    b.update(t);
    peak = Math.max(peak, b.count());
  }
  assert.equal(peak, MAX_VISIBLE);
});

test("balloons rise from 0 to 1 and are removed at the top", () => {
  const b = createBalloons({ rand: mulberry32(9) });
  b.update(0);
  const first = b.live(0);
  assert.equal(first.length, 1);
  assert.equal(first[0].p, 0);
  assert.ok(first[0].x > 0 && first[0].x < 1);
  b.update(13); // longer than the slowest rise (12 s)
  for (const x of b.live(13)) assert.ok(x.p >= 0 && x.p < 1);
});

test("balloons move: progress and sway change from frame to frame", () => {
  const b = createBalloons({ rand: mulberry32(5) });
  b.update(0);
  const a = b.live(0)[0];
  const later = b.live(2)[0];
  assert.ok(later.p > a.p, "rises");
  assert.notEqual(later.sway, a.sway, "sways");
});

test("a long gap between updates does not spawn a burst", () => {
  const b = createBalloons({ rand: mulberry32(11) });
  b.update(0);
  b.update(600);
  assert.ok(b.count() <= 1, `count ${b.count()}`);
});

test("colours are the manuscript's red, blue, gold and green", () => {
  assert.deepEqual(BALLOON_COLORS, ["#8f2a1a", "#1d3a78", "#c8a02a", "#2f6b3a"]);
  const b = createBalloons({ rand: mulberry32(13) });
  const seen = new Set();
  for (let t = 0; t < 60; t += 1 / 30) {
    b.update(t);
    for (const x of b.live(t)) seen.add(x.color);
  }
  assert.deepEqual([...seen].sort(), [...BALLOON_COLORS].sort());
});

test("drawing is flat: ink outline, plain fill, no gradients or shadows", () => {
  const fills = [];
  let strokes = 0;
  const ctx = new Proxy(
    { fillStyle: "", strokeStyle: "", lineWidth: 0, shadowBlur: 0 },
    {
      get(target, prop) {
        if (prop === "fill") return () => fills.push(target.fillStyle);
        if (prop === "stroke") return () => { if (target.strokeStyle === INK) strokes++; };
        if (prop === "createRadialGradient" || prop === "createLinearGradient") {
          throw new Error("gradients are not flat");
        }
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        if (prop === "shadowBlur" && value) throw new Error("no glow");
        target[prop] = value;
        return true;
      },
    },
  );
  drawBalloons(ctx, 800, 600, [{ x: 0.5, p: 0.4, sway: 0.2, color: "#8f2a1a" }]);
  assert.ok(fills.includes("#8f2a1a"), "body filled in its colour");
  assert.ok(fills.every((f) => f === "#8f2a1a"), `only the body colour: ${fills}`);
  assert.ok(strokes >= 2, "outline and string are drawn in ink");
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `Cannot find module …/balloons.js`.

- [ ] **Step 3: Implement**

Create `app/static/bevinbday/balloons.js`:

```js
// Slow rising balloons: state is pure (no DOM); drawBalloons paints it on a canvas.
// Flat manuscript style: a plain fill and an ink outline, no shading.

export const SLOTS = 8;
export const MAX_VISIBLE = 5;
const RISE_MIN = 8, RISE_MAX = 12; // seconds, bottom to top
export const INK = "#2a1c10";
export const BALLOON_COLORS = ["#8f2a1a", "#1d3a78", "#c8a02a", "#2f6b3a"];

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Uses every slot once per bag, and never returns a slot equal or adjacent to
// the previous one. Each bag is the even slots then the odd slots (or the
// reverse): slots of one parity are never adjacent to each other, so only the
// first of each half can touch the previous pick, and it is swapped for one
// that does not (at most two of a half's slots are adjacent to any given slot).
export function createSlotPicker(n, rand) {
  let queue = [];
  let prev = -99;
  let evensFirst = true;
  const half = (parity) => {
    const h = [];
    for (let i = parity; i < n; i += 2) h.push(i);
    return shuffle(h, rand);
  };
  const lead = (h, before) => {
    const ok = h.findIndex((s) => Math.abs(s - before) > 1);
    if (ok > 0) [h[0], h[ok]] = [h[ok], h[0]];
    return h;
  };
  return () => {
    if (queue.length === 0) {
      const a = lead(half(evensFirst ? 0 : 1), prev);
      const b = lead(half(evensFirst ? 1 : 0), a[a.length - 1]);
      queue = a.concat(b);
      evensFirst = rand() < 0.5;
    }
    prev = queue.shift();
    return prev;
  };
}

export function createBalloons({ rand = Math.random, maxVisible = MAX_VISIBLE, colors = BALLOON_COLORS } = {}) {
  const pick = createSlotPicker(SLOTS, rand);
  let list = [];
  let nextSpawn = 0;
  let n = 0;
  return {
    // Call once per frame with the scene clock (seconds). At most one balloon
    // spawns per call, so a long gap between calls cannot release a burst.
    update(t) {
      list = list.filter((b) => t - b.born < b.rise);
      if (t >= nextSpawn) {
        if (list.length < maxVisible) {
          list.push({
            x: (pick() + 0.5) / SLOTS,
            born: t,
            rise: RISE_MIN + rand() * (RISE_MAX - RISE_MIN),
            swayHz: 0.15 + rand() * 0.15,
            phase: rand() * Math.PI * 2,
            color: colors[n++ % colors.length],
          });
        }
        nextSpawn = t + 1.6 + rand() * 1.4;
      }
    },
    live(t) {
      return list.map((b) => {
        const age = t - b.born;
        return {
          x: b.x,
          p: Math.min(1, Math.max(0, age / b.rise)),
          sway: Math.sin(age * b.swayHz * Math.PI * 2 + b.phase),
          color: b.color,
        };
      });
    },
    count() { return list.length; },
  };
}

// Balloon body is about 6% of the shorter side wide; it starts fully below the
// bottom edge and ends fully above the top.
export function drawBalloons(ctx, w, h, balloons) {
  const r = Math.max(14, Math.min(w, h) * 0.03);
  const tall = r * 4.2; // body + knot + string
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const b of balloons) {
    const cx = b.x * w + b.sway * r * 0.6;
    const cy = h + r * 1.2 - b.p * (h + tall + r * 1.2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(b.sway * 0.07);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, r * 0.12);
    // string
    ctx.beginPath();
    ctx.moveTo(0, r * 1.3);
    ctx.bezierCurveTo(-r * 0.25, r * 1.9, r * 0.25, r * 2.4, 0, r * 3.0);
    ctx.stroke();
    // body and knot: one flat colour, ink outline
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 1.3);
    ctx.lineTo(r * 0.16, r * 1.3);
    ctx.lineTo(0, r * 1.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: all bounce and balloon tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/static/bevinbday/balloons.js tests/js/balloons.test.mjs
git commit -m "feat(bevinbday): flat manuscript balloons with slot-shuffled spawns"
```

---

### Task 6: Fireworks (pure JS, eight-stroke starbursts)

**Files:**
- Create: `app/static/bevinbday/fireworks.js`, `tests/js/fireworks.test.mjs`

**Interfaces:**
- Consumes: `mulberry32` (tests only).
- Produces: `STROKES = 8`; `MAX_SPARKS = 48` (six bursts of eight strokes); `FIREWORK_COLORS = ["#c8a02a", "#8f2a1a", "#1d3a78", "#2f6b3a"]`; `createFireworks({ rand = Math.random, maxSparks = MAX_SPARKS } = {}) -> { update(t: number): void, sparks(t: number): Array<{ x: number, y: number, angle: number, inner: number, outer: number, alpha: number, color: string }>, count(): number, stop(): void }`. A "spark" is one ink stroke of a burst. `x`,`y` are the burst centre as 0–1 fractions of width and height; `inner` and `outer` are the stroke's start and end distance from the centre in units of the canvas's shorter side; `angle` is in radians. `drawFireworks(ctx, w, h, sparks): void` (round-capped strokes and a small centre dot per burst; no glow).

- [ ] **Step 1: Write the failing test**

Create `tests/js/fireworks.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STROKES, MAX_SPARKS, FIREWORK_COLORS, createFireworks, drawFireworks,
} from "../../app/static/bevinbday/fireworks.js";
import { mulberry32 } from "./rng.mjs";

test("bursts are eight strokes, in the manuscript colours, in the upper part of the page", () => {
  assert.equal(STROKES, 8);
  const f = createFireworks({ rand: mulberry32(1) });
  let seen = 0;
  for (let t = 0; t < 30; t += 1 / 60) {
    f.update(t);
    const sparks = f.sparks(t);
    assert.equal(sparks.length % STROKES, 0, "whole bursts only");
    for (const s of sparks) {
      seen++;
      assert.ok(s.x >= 0.08 && s.x <= 0.92, `x ${s.x}`);
      assert.ok(s.y >= 0.06 && s.y <= 0.4, `y ${s.y}`);
      assert.ok(s.alpha >= 0 && s.alpha <= 1, `alpha ${s.alpha}`);
      assert.ok(s.outer >= s.inner && s.inner >= 0, `${s.inner}..${s.outer}`);
      assert.ok(FIREWORK_COLORS.includes(s.color), s.color);
    }
  }
  assert.ok(seen > 0, "no sparks in 30 s");
});

test("one burst about every second", () => {
  const f = createFireworks({ rand: mulberry32(6) });
  let bursts = 0;
  let prev = 0;
  for (let t = 0; t < 60; t += 1 / 60) {
    f.update(t);
    // a new burst shows up as the live count rising
    if (f.count() > prev) bursts++;
    prev = f.count();
  }
  assert.ok(bursts >= 35 && bursts <= 80, `${bursts} bursts in a minute`);
});

test("a burst grows and fades within about a second", () => {
  const f = createFireworks({ rand: mulberry32(2) });
  let t0 = null;
  for (let t = 0; t < 5 && t0 === null; t += 1 / 120) {
    f.update(t);
    if (f.count() > 0) t0 = t;
  }
  assert.notEqual(t0, null);
  const early = f.sparks(t0 + 0.1)[0];
  const late = f.sparks(t0 + 0.7)[0];
  assert.ok(late.outer > early.outer, "grows");
  assert.ok(late.alpha < early.alpha, "fades");
  f.update(t0 + 1.3);
  const left = f.sparks(t0 + 1.3).filter((s) => s.alpha > 0);
  assert.ok(left.length <= STROKES, "the first burst is gone by 1.3 s");
});

test("the spark count never exceeds the cap, over an hour", () => {
  const f = createFireworks({ rand: mulberry32(3) });
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    f.update(t);
    peak = Math.max(peak, f.count());
  }
  assert.ok(peak > 0 && peak <= MAX_SPARKS, `peak ${peak}`);
});

test("every spark expires once bursts stop", () => {
  const f = createFireworks({ rand: mulberry32(4) });
  for (let t = 0; t < 10; t += 1 / 60) f.update(t);
  f.stop();
  f.update(12);
  assert.equal(f.count(), 0);
  assert.deepEqual(f.sparks(12), []);
});

test("a long gap between updates does not spawn a pile of bursts", () => {
  const f = createFireworks({ rand: mulberry32(5) });
  f.update(0);
  f.update(900);
  assert.ok(f.count() <= STROKES * 2, `count ${f.count()}`);
});

test("drawing has no glow", () => {
  let strokes = 0;
  const ctx = new Proxy(
    { globalAlpha: 1 },
    {
      get(target, prop) {
        if (prop === "stroke") return () => strokes++;
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        if (prop === "shadowBlur" && value) throw new Error("no glow");
        if (prop === "globalCompositeOperation" && value === "lighter") throw new Error("no glow");
        target[prop] = value;
        return true;
      },
    },
  );
  const sparks = Array.from({ length: STROKES }, (_, i) => ({
    x: 0.5, y: 0.2, angle: (i / STROKES) * Math.PI * 2, inner: 0.01, outer: 0.04, alpha: 0.8, color: "#c8a02a",
  }));
  drawFireworks(ctx, 800, 600, sparks);
  assert.equal(strokes, STROKES);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `Cannot find module …/fireworks.js`.

- [ ] **Step 3: Implement**

Create `app/static/bevinbday/fireworks.js`:

```js
// Small starbursts: eight ink strokes around a point that grow and fade in
// about a second. State is pure (no DOM); drawFireworks paints it. No glow.

export const STROKES = 8;
export const MAX_SPARKS = 48; // six bursts
export const FIREWORK_COLORS = ["#c8a02a", "#8f2a1a", "#1d3a78", "#2f6b3a"];

export function createFireworks({ rand = Math.random, maxSparks = MAX_SPARKS } = {}) {
  let list = [];
  let nextBurst = 0.6;
  let stopped = false;
  return {
    // Call once per frame with the scene clock (seconds). At most one burst
    // per call, so a long gap between calls cannot release a pile of them.
    update(t) {
      list = list.filter((s) => t - s.born < s.life);
      if (!stopped && t >= nextBurst) {
        if (list.length + STROKES <= maxSparks) {
          const x = 0.08 + rand() * 0.84;
          const y = 0.06 + rand() * 0.34;
          const color = FIREWORK_COLORS[Math.floor(rand() * FIREWORK_COLORS.length)];
          const reach = 0.035 + rand() * 0.02; // shorter-side units
          const life = 0.9 + rand() * 0.2;
          const turn = rand() * (Math.PI / STROKES);
          for (let i = 0; i < STROKES; i++) {
            list.push({ x, y, angle: turn + (i / STROKES) * Math.PI * 2, reach, born: t, life, color });
          }
        }
        nextBurst = t + 0.8 + rand() * 0.5;
      }
    },
    sparks(t) {
      return list.map((s) => {
        const k = Math.min(1, Math.max(0, (t - s.born) / s.life));
        const outer = s.reach * (1 - (1 - k) * (1 - k)); // grows fast, then eases
        return {
          x: s.x,
          y: s.y,
          angle: s.angle,
          inner: outer * 0.4,
          outer,
          alpha: 1 - k,
          color: s.color,
        };
      });
    },
    count() { return list.length; },
    stop() { stopped = true; },
  };
}

export function drawFireworks(ctx, w, h, sparks) {
  const unit = Math.min(w, h);
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, unit * 0.006);
  let lastCentre = null;
  for (const s of sparks) {
    const cx = s.x * w, cy = s.y * h;
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
    ctx.globalAlpha = s.alpha;
    ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(cx + ca * s.inner * unit, cy + sa * s.inner * unit);
    ctx.lineTo(cx + ca * s.outer * unit, cy + sa * s.outer * unit);
    ctx.stroke();
    // One small dot at the centre of each burst (first stroke of the burst).
    if (lastCentre !== `${s.x},${s.y}`) {
      lastCentre = `${s.x},${s.y}`;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx, cy, ctx.lineWidth * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: all tests pass. (If the "about a second" burst-rate test fails on its 35–80 bound, the interval constants in `update` are wrong, not the test.)

- [ ] **Step 5: Commit**

```bash
git add app/static/bevinbday/fireworks.js tests/js/fireworks.test.mjs
git commit -m "feat(bevinbday): small eight-stroke starbursts"
```

---

### Task 7: Audio (music loop, one voice, ducking to 10%, mute)

**Files:**
- Create: `app/static/bevinbday/audio.js`, `tests/js/audio.test.mjs`

**Interfaces:**
- Produces: `DUCK = 0.1`; `createAudio(ctx, load?) -> { resume(): void, preload(url): void, startMusic(url): Promise<void>, stopMusic(): void, speak(url): Promise<"ended" | "interrupted">, stopSpeaking(): void, setMuted(b: boolean): void, isMuted(): boolean }`. `ctx` is an `AudioContext`. `load(url) -> Promise<AudioBuffer>` defaults to fetch + `decodeAudioData`. `speak` rejects if the file cannot be loaded; `startMusic` rejects likewise.

- [ ] **Step 1: Write the failing test**

Create `tests/js/audio.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { DUCK, createAudio } from "../../app/static/bevinbday/audio.js";

// Minimal stand-in for AudioContext: records what the code asks of it.
function fakeCtx() {
  const sources = [];
  const gains = [];
  return {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resumed: 0,
    resume() { this.resumed++; this.state = "running"; return Promise.resolve(); },
    createGain() {
      const g = { gain: { value: 1, target: 1, setTargetAtTime(v) { this.target = v; } }, connect() {} };
      gains.push(g);
      return g;
    },
    createBufferSource() {
      const s = {
        buffer: null, loop: false, started: false, stopped: false, onended: null,
        connect() {}, start() { this.started = true; },
        stop() { this.stopped = true; },
        finish() { if (this.onended) this.onended(); },
      };
      sources.push(s);
      return s;
    },
    sources, gains,
  };
}
const okLoad = async (url) => ({ url });
const tick = () => new Promise((r) => setImmediate(r));

test("a greeting drops the music to 10%", () => {
  assert.equal(DUCK, 0.1);
});

test("music loops and plays at full volume", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  assert.equal(ctx.sources.length, 1);
  assert.equal(ctx.sources[0].loop, true);
  assert.equal(ctx.sources[0].started, true);
  assert.equal(ctx.gains[0].gain.target, 1);
});

test("starting music twice does not layer two copies", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await Promise.all([a.startMusic("h.mp3"), a.startMusic("h.mp3")]);
  await a.startMusic("h.mp3");
  assert.equal(ctx.sources.length, 1);
});

test("a greeting ducks the music and restores it when it ends", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const done = a.speak("j.mp3");
  await tick();
  assert.equal(ctx.gains[0].gain.target, DUCK);
  ctx.sources[1].finish();
  assert.equal(await done, "ended");
  assert.equal(ctx.gains[0].gain.target, 1);
});

test("a second greeting cuts the first, and the music stays ducked until the last ends", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const first = a.speak("j.mp3");
  await tick();
  const second = a.speak("m.mp3");
  await tick();
  assert.equal(await first, "interrupted");
  assert.equal(ctx.sources[1].stopped, true);
  ctx.sources[1].finish(); // the browser fires ended on the stopped source
  assert.equal(ctx.gains[0].gain.target, DUCK, "still ducked: the second voice is speaking");
  ctx.sources[2].finish();
  assert.equal(await second, "ended");
  assert.equal(ctx.gains[0].gain.target, 1);
});

test("two quick clicks on the same member leave exactly one voice", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  const p1 = a.speak("j.mp3");
  const p2 = a.speak("j.mp3");
  await tick();
  assert.equal(await p1, "interrupted");
  const playing = ctx.sources.filter((s) => s.started && !s.stopped);
  assert.equal(playing.length, 1);
  playing[0].finish();
  assert.equal(await p2, "ended");
});

test("a greeting that fails to load rejects and leaves the music at full volume", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, async (url) => {
    if (url === "bad.mp3") throw new Error("404");
    return { url };
  });
  await a.startMusic("h.mp3");
  await assert.rejects(a.speak("bad.mp3"));
  assert.equal(ctx.gains[0].gain.target, 1);
  const ok = a.speak("j.mp3"); // other tiles still work
  await tick();
  assert.equal(ctx.gains[0].gain.target, DUCK);
  ctx.sources.at(-1).finish();
  assert.equal(await ok, "ended");
});

test("a failed load is retried on the next call, a good one is cached", async () => {
  const ctx = fakeCtx();
  let calls = 0;
  let fail = true;
  const a = createAudio(ctx, async (url) => {
    calls++;
    if (fail) throw new Error("offline");
    return { url };
  });
  await assert.rejects(a.startMusic("h.mp3"));
  fail = false;
  await a.startMusic("h.mp3");
  a.stopMusic();
  await a.startMusic("h.mp3");
  assert.equal(calls, 2);
});

test("mute silences the music through a greeting and unmute restores it", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  a.setMuted(true);
  assert.equal(a.isMuted(), true);
  assert.equal(ctx.gains[0].gain.target, 0);
  const p = a.speak("j.mp3");
  await tick();
  assert.equal(ctx.gains[0].gain.target, 0);
  ctx.sources[1].finish();
  await p;
  assert.equal(ctx.gains[0].gain.target, 0);
  a.setMuted(false);
  assert.equal(ctx.gains[0].gain.target, 1);
});

test("stopMusic stops the loop and stopSpeaking stops the voice", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const p = a.speak("j.mp3");
  await tick();
  a.stopSpeaking();
  assert.equal(await p, "interrupted");
  a.stopMusic();
  assert.equal(ctx.sources[0].stopped, true);
  assert.equal(ctx.gains[0].gain.target, 1);
});

test("resume resumes the context", () => {
  const ctx = fakeCtx();
  createAudio(ctx, okLoad).resume();
  assert.equal(ctx.resumed, 1);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `Cannot find module …/audio.js`.

- [ ] **Step 3: Implement**

Create `app/static/bevinbday/audio.js`:

```js
// Web Audio for the party scene: one looping music track, one voice at a
// time, music ducked to 10% under a voice. The context must be created and
// resumed inside a user gesture (the Play click); main.js does that.

export const DUCK = 0.1;

function fetchLoader(ctx) {
  return async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return await ctx.decodeAudioData(await res.arrayBuffer());
  };
}

export function createAudio(ctx, load = fetchLoader(ctx)) {
  const music = ctx.createGain(); // must stay the first gain: tests read it
  music.connect(ctx.destination);
  const voice = ctx.createGain();
  voice.connect(ctx.destination);

  const cache = new Map(); // url -> Promise<AudioBuffer>
  let musicSrc = null;
  let musicWanted = false;
  let muted = false;
  let current = null; // { src, settle } for the voice now speaking
  let speakSeq = 0;

  const buffer = (url) => {
    if (!cache.has(url)) {
      const p = load(url);
      cache.set(url, p);
      p.catch(() => cache.delete(url)); // let a later call retry
    }
    return cache.get(url);
  };
  const level = () => (muted ? 0 : current ? DUCK : 1);
  const apply = () => music.gain.setTargetAtTime(level(), ctx.currentTime, 0.08);

  function endVoice(result) {
    if (!current) return;
    const { src, settle } = current;
    current = null;
    src.onended = null;
    try { src.stop(); } catch { /* already stopped */ }
    apply();
    settle(result);
  }

  return {
    resume() { if (ctx.state !== "running") ctx.resume(); },
    preload(url) { buffer(url).catch(() => {}); },

    async startMusic(url) {
      musicWanted = true;
      const buf = await buffer(url);
      if (!musicWanted || musicSrc) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(music);
      src.start();
      musicSrc = src;
      apply();
    },
    stopMusic() {
      musicWanted = false;
      if (musicSrc) {
        try { musicSrc.stop(); } catch { /* already stopped */ }
        musicSrc = null;
      }
    },

    // Resolves "ended" when the voice finishes, "interrupted" if another
    // speak/stopSpeaking cut it. Rejects if the file cannot be loaded.
    speak(url) {
      const seq = ++speakSeq;
      endVoice("interrupted");
      return buffer(url).then((buf) => {
        if (seq !== speakSeq) return "interrupted"; // a newer click won
        return new Promise((settle) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(voice);
          current = { src, settle };
          src.onended = () => { if (current && current.src === src) endVoice("ended"); };
          src.start();
          apply();
        });
      });
    },
    stopSpeaking() { speakSeq++; endVoice("interrupted"); },

    setMuted(b) { muted = !!b; apply(); },
    isMuted() { return muted; },
  };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/static/bevinbday/audio.js tests/js/audio.test.mjs
git commit -m "feat(bevinbday): music loop, single voice, ducking to 10% and mute"
```


---

### Task 8: Page wiring (`main.js`)

**Files:**
- Create: `app/static/bevinbday/main.js`
- Test: `tests/test_bevinbday.py` (append)

**Interfaces:**
- Consumes: the DOM contract from Task 3; `createBounce` (Task 4); `createBalloons`, `drawBalloons` (Task 5); `createFireworks`, `drawFireworks` (Task 6); `createAudio` (Task 7).
- Produces: sets `data-stage` on `#bday`; toggles classes `is-speaking` and `is-silent` on `.bday-member`; wraps each letter of every `[data-bounce]` element in `<span class="bday-letter">`. Task 9's CSS styles these.

There is no DOM test harness in this repo and none is added for one file. The logic that can break silently lives in the tested modules; this file is verified in a real browser in Task 14. One server-side test guards the module graph.

- [ ] **Step 1: Write the failing test**

Append to `tests/test_bevinbday.py`:

```python
@pytest.mark.parametrize(
    "name", ["main.js", "bounce.js", "balloons.js", "fireworks.js", "audio.js", "bevinbday.css"]
)
def test_static_files_are_served(client, name):
    r = client.get(f"/static/bevinbday/{name}")
    assert r.status_code == 200
    expected = "text/css" if name.endswith(".css") else "javascript"
    assert expected in r.headers["Content-Type"]


def test_main_imports_only_its_sibling_modules(client):
    src = client.get("/static/bevinbday/main.js").data.decode()
    imports = re.findall(r'from\s+"([^"]+)"', src)
    assert sorted(imports) == ["./audio.js", "./balloons.js", "./bounce.js", "./fireworks.js"]


def test_main_has_no_watch_again_control(client):
    src = client.get("/static/bevinbday/main.js").data.decode()
    assert "bday-again" not in src
```

- [ ] **Step 2: Run to verify failure**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q`
Expected: `main.js` and `bevinbday.css` cases fail with 404 (the CSS case keeps failing until Task 9).

- [ ] **Step 3: Implement**

Create `app/static/bevinbday/main.js`:

```js
// Wires the three stages of /bevinbday: dedication -> film -> party.
import { createAudio } from "./audio.js";
import { createBalloons, drawBalloons } from "./balloons.js";
import { createBounce } from "./bounce.js";
import { createFireworks, drawFireworks } from "./fireworks.js";

const root = document.getElementById("bday");
const video = document.getElementById("bday-video");
const playBtn = document.getElementById("bday-play");
const errorLine = document.getElementById("bday-error");
const skipBtn = document.getElementById("bday-skip");
const canvas = document.getElementById("bday-sky");
const muteBtn = document.getElementById("bday-mute");
const tiles = Array.from(document.querySelectorAll(".bday-member"));
const hornpipeUrl = root.dataset.hornpipe;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const show = (stage) => { root.dataset.stage = stage; };

// ---- audio: created inside the first click so the browser allows sound ----
let audio = null;
function ensureAudio() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio = createAudio(new AC());
  }
  audio.resume();
  return audio;
}

// ---- film ----
function startFilm() {
  ensureAudio().preload(hornpipeUrl);
  errorLine.hidden = true;
  show("film");
  video.currentTime = 0;
  const p = video.play();
  if (p) p.catch(filmFailed);
}
function filmFailed() {
  if (root.dataset.stage !== "film") return;
  video.pause();
  show("dedication");
  errorLine.hidden = false;
}
video.addEventListener("ended", startParty);
video.addEventListener("error", filmFailed);
playBtn.addEventListener("click", startFilm);
skipBtn.addEventListener("click", startParty);

// ---- party ----
function startParty() {
  const a = ensureAudio();
  video.pause();
  show("party");
  a.startMusic(hornpipeUrl).catch(() => {}); // no music is not an error state
  startScene();
}
// Chris's medallion: stop everything and play the film again from the start.
function replayFilm() {
  const a = ensureAudio();
  stopScene();
  clearSpeaking();
  a.stopSpeaking();
  a.stopMusic();
  startFilm();
}
muteBtn.addEventListener("click", () => {
  const a = ensureAudio();
  const muted = !a.isMuted();
  a.setMuted(muted);
  muteBtn.setAttribute("aria-pressed", String(muted));
  muteBtn.textContent = muted ? "Unmute music" : "Mute music";
});

// ---- band members: the photo or its badge (both inside the button) plays ----
let speaking = null;
function clearSpeaking() {
  if (speaking) speaking.classList.remove("is-speaking");
  speaking = null;
}
for (const tile of tiles) {
  tile.addEventListener("click", () => {
    if (tile.dataset.action === "replay") { replayFilm(); return; }
    const url = tile.dataset.greeting;
    if (!url) return;
    clearSpeaking();
    speaking = tile;
    tile.classList.add("is-speaking");
    ensureAudio().speak(url).then(
      (result) => { if (result === "ended" && speaking === tile) clearSpeaking(); },
      () => {
        // File missing or undecodable: this medallion goes quiet for the visit.
        if (speaking === tile) clearSpeaking();
        tile.disabled = true;
        tile.classList.add("is-silent");
      },
    );
  });
}

// ---- scene animation: letters, balloons, fireworks ----
// Reduced motion: the title stays as plain text and nothing is drawn.
const letters = [];
if (!reduceMotion) {
  for (const host of document.querySelectorAll("[data-bounce]")) {
    const text = host.textContent;
    host.textContent = "";
    for (const ch of text) {
      if (ch === " ") { host.appendChild(document.createTextNode(" ")); continue; }
      const span = document.createElement("span");
      span.className = "bday-letter";
      span.textContent = ch;
      host.appendChild(span);
      letters.push(span);
    }
  }
}

let raf = 0;
let last = 0;
let clock = 0; // seconds of visible scene time; frozen while the tab is hidden
let bounce, balloons, fireworks;
const g = canvas.getContext("2d");

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function frame(now) {
  // rAF does not fire in a hidden tab, so all animation pauses there (the
  // music keeps playing); the clamp keeps the scene from jumping ahead when
  // the tab comes back.
  clock += Math.min(0.1, (now - last) / 1000);
  last = now;
  fitCanvas();
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  fireworks.update(clock);
  drawFireworks(g, w, h, fireworks.sparks(clock));
  balloons.update(clock);
  drawBalloons(g, w, h, balloons.live(clock));
  const offsets = bounce.at(clock);
  for (let i = 0; i < letters.length; i++) letters[i].style.transform = `translateY(${offsets[i].toFixed(2)}px)`;
  raf = requestAnimationFrame(frame);
}

function startScene() {
  if (reduceMotion || raf) return;
  clock = 0;
  bounce = createBounce(letters.length);
  balloons = createBalloons();
  fireworks = createFireworks();
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function stopScene() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  for (const el of letters) el.style.transform = "";
}
```

- [ ] **Step 4: Run to verify pass**

Run: `.venv/bin/pytest tests/test_bevinbday.py -q -k "static_files or main_imports or watch_again"`
Expected: all pass except the `bevinbday.css` case. That one case stays red until Task 9 creates the stylesheet; it is the only test allowed to fail at this commit.

Run: `node --check app/static/bevinbday/main.js`
Expected: no output (the file parses).

- [ ] **Step 5: Commit**

```bash
git add app/static/bevinbday/main.js tests/test_bevinbday.py
git commit -m "feat(bevinbday): stage wiring, scene loop and member clicks"
```

---

### Task 9: Styling (the manuscript page)

**Files:**
- Create: `app/static/bevinbday/bevinbday.css`

**Interfaces:**
- Consumes: ids and classes from Task 3; `data-stage` values; `is-speaking`, `is-silent`, `bday-letter` from Task 8; `--bday-font` from the template.

The look reproduces the approved preview (`.superpowers/sdd/2026-12-17-bevinbday-page/design-previews/preview.html`, views `dedication` and `party-a`), made responsive: sizes are `clamp()`/`vw` based instead of the preview's fixed 1600×900.

- [ ] **Step 1: Implement**

Create `app/static/bevinbday/bevinbday.css`:

```css
/* /bevinbday: standalone page. --bday-font is declared in the template. */
:root {
  --parch: #e9dcbe;
  --ink: #2a1c10;
  --blue: #1d3a78;
  --red: #8f2a1a;
  --gold: #c8a02a;
  --gold2: #f0d77a;
  --green: #2f6b3a;
  --bday-bg: #0b0806;
  --bday-cream: #e9d9a8;
  --bday-dim: #a79f8d;
}
*, *::before, *::after { box-sizing: border-box; }
html, body { height: 100%; margin: 0; }
body {
  background: var(--bday-bg);
  color: var(--bday-cream);
  font-family: var(--bday-font);
  font-weight: 700;
  -webkit-font-smoothing: antialiased;
}

#bday { position: relative; min-height: 100vh; min-height: 100dvh; }

/* One section visible at a time, chosen by data-stage. */
.bday-section {
  position: absolute; inset: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  opacity: 0; visibility: hidden; pointer-events: none;
  transition: opacity 600ms ease, visibility 0s linear 600ms;
}
#bday[data-stage="dedication"] #bday-dedication,
#bday[data-stage="film"] #bday-film,
#bday[data-stage="party"] #bday-party {
  opacity: 1; visibility: visible; pointer-events: auto;
  transition: opacity 600ms ease, visibility 0s;
}

/* ---------- Dedication: dark, thin gold border ---------- */
#bday-dedication { background: radial-gradient(ellipse at 50% 45%, #231a12 0, var(--bday-bg) 70%); }
.bday-ded-frame {
  position: absolute; inset: clamp(10px, 2.2vmin, 26px);
  border: 2px solid var(--gold);
  box-shadow: inset 0 0 0 6px #0f0b08, inset 0 0 0 7px #6f560f;
  pointer-events: none;
}
.bday-dedication__text {
  margin: 0 1.5rem clamp(1.5rem, 5vh, 3rem); text-align: center; line-height: 1.12;
  font-size: clamp(2.2rem, 7vw, 6.5rem); color: #e9d9a8; text-wrap: balance;
  text-shadow: 0 0 28px rgba(200, 160, 42, 0.35);
}
.bday-dedication__text small { display: block; font-size: 0.82em; color: var(--gold); }
.bday-play {
  width: clamp(5.5rem, 10vw, 9.5rem); aspect-ratio: 1; border-radius: 50%;
  display: grid; place-items: center; cursor: pointer; padding: 0;
  border: 5px solid var(--gold);
  background: radial-gradient(circle at 35% 30%, #a8301c, #6a1a0e);
  box-shadow: 0 0 0 4px #0f0b08, 0 0 0 7px #6f560f, 0 0 40px rgba(200, 160, 42, 0.35);
  transition: transform 150ms ease;
}
.bday-play:hover { transform: scale(1.06); }
.bday-play svg { margin-left: 8%; width: 42%; height: 42%; }
.bday-error {
  margin: 1.5rem 1.5rem 0; text-align: center; color: var(--bday-dim);
  font-family: system-ui, sans-serif; font-weight: 400; font-size: 1rem;
}

/* ---------- Film ---------- */
#bday-film { background: #000; }
#bday-video { width: 100%; height: 100%; object-fit: contain; background: #000; }

/* ---------- Party: an illuminated manuscript page ---------- */
#bday-party {
  justify-content: flex-start; align-items: stretch; overflow: hidden auto;
  color: var(--ink);
  background:
    radial-gradient(ellipse at 50% 40%, rgba(255, 248, 225, 0.75), rgba(255, 248, 225, 0) 60%),
    radial-gradient(ellipse at 50% 50%, rgba(0, 0, 0, 0) 55%, rgba(90, 60, 20, 0.38) 100%),
    repeating-linear-gradient(7deg, rgba(120, 90, 40, 0.035) 0 3px, rgba(0, 0, 0, 0) 3px 9px),
    var(--parch);
}
.bday-page {
  position: relative; flex: 1 0 auto; width: 100%; min-height: 100%;
  display: flex; flex-direction: column; align-items: center;
  padding: clamp(2.5rem, 7vh, 5rem) clamp(2.5rem, 12vw, 11rem) clamp(5rem, 13vh, 7.5rem);
}

/* Ruled border: blue band, gold rules, red hairline; gold bosses in the corners. */
.bday-frame {
  position: absolute; inset: clamp(10px, 2.2vmin, 26px); z-index: 1; pointer-events: none;
  border: clamp(8px, 1.3vmin, 16px) solid var(--blue);
  outline: 3px solid var(--gold); outline-offset: -12px;
  box-shadow: 0 0 0 3px var(--gold), inset 0 0 0 7px var(--parch), inset 0 0 0 9px var(--red);
}
.bday-boss {
  position: absolute; width: clamp(34px, 4.4vmin, 64px); aspect-ratio: 1; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, var(--gold2), var(--gold) 55%, #8a6a12);
  border: 3px solid var(--red); box-shadow: 0 0 0 2px var(--gold);
}
.bday-boss::after {
  content: ""; position: absolute; inset: 24%; border-radius: 50%;
  background: var(--blue); border: 2px solid var(--gold2);
}
.bday-boss--tl { left: -22px; top: -22px; }
.bday-boss--tr { right: -22px; top: -22px; }
.bday-boss--bl { left: -22px; bottom: -22px; }
.bday-boss--br { right: -22px; bottom: -22px; }

/* Vines down each side. */
.bday-vine {
  position: absolute; top: clamp(2rem, 6vh, 4rem); bottom: clamp(2rem, 6vh, 4rem);
  width: clamp(2.5rem, 7vw, 6.5rem); z-index: 0; pointer-events: none;
}
.bday-vine--left { left: clamp(1.8rem, 4.5vw, 4.5rem); }
.bday-vine--right { right: clamp(1.8rem, 4.5vw, 4.5rem); transform: scaleX(-1); }

/* Balloons and fireworks: behind everything, never in the way of a click. */
#bday-sky { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; }

/* Title: dark ink, gold H on a blue square, red "Bevin!". */
.bday-title {
  position: relative; z-index: 2; margin: 0 0 clamp(1.5rem, 5vh, 3.5rem);
  text-align: center; line-height: 1; font-weight: 700; color: var(--ink);
}
.bday-title__line { display: block; font-size: clamp(2rem, 7.4vw, 6.6rem); white-space: nowrap; }
.bday-title__line--1 { display: flex; justify-content: center; align-items: center; gap: 0.07em; }
.bday-initial {
  display: inline-grid; place-items: center; width: 1.2em; height: 1.2em; margin-right: 0.05em;
  background: radial-gradient(circle at 20% 20%, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0) 40%), var(--blue);
  border: 0.05em solid var(--gold);
  box-shadow: 0 0 0 0.02em var(--red), inset 0 0 0 0.02em var(--gold2);
  color: var(--gold2); text-shadow: 0 0.03em 0 #6f560f;
}
.bday-title__line--2 { color: var(--red); margin-top: -0.02em; }
.bday-letter { display: inline-block; will-change: transform; }

/* Medallions. */
.bday-members {
  position: relative; z-index: 2; margin-top: auto;
  display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-end;
  gap: clamp(0.9rem, 2.2vw, 2.1rem); max-width: 80rem;
}
.bday-member {
  --medal: clamp(4.6rem, 10vw, 9.4rem);
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.45rem;
  padding: 0; border: 0; background: none; cursor: pointer; color: var(--ink);
  font-family: var(--bday-font); font-weight: 700; font-size: clamp(1rem, 1.9vw, 1.7rem);
  font-variant-caps: small-caps; letter-spacing: 0.04em;
}
.bday-member--replay { --medal: clamp(6rem, 13vw, 12.2rem); }
.bday-member__medal {
  position: relative; display: block; width: var(--medal); height: var(--medal);
  padding: 6px; border-radius: 50%;
  background: conic-gradient(from 20deg, var(--gold2), var(--gold), #8a6a12, var(--gold2), var(--gold), #8a6a12, var(--gold2));
  box-shadow: 0 0 0 3px var(--blue), 0 0 0 6px var(--parch), 0 0 0 8px var(--red), 0 8px 14px rgba(60, 35, 10, 0.45);
  transition: transform 150ms ease, box-shadow 150ms ease;
}
.bday-member--replay .bday-member__medal {
  box-shadow: 0 0 0 4px var(--red), 0 0 0 8px var(--parch), 0 0 0 11px var(--blue), 0 10px 18px rgba(60, 35, 10, 0.5);
}
.bday-member__photo {
  display: block; width: 100%; height: 100%; border-radius: 50%;
  object-fit: cover; object-position: 50% 20%; border: 2px solid var(--ink);
  filter: sepia(0.38) saturate(1.15) contrast(1.06); /* warm tint: painted miniature */
}
.bday-member:hover:not(:disabled) .bday-member__medal { transform: scale(1.05); }

/* Badges: red with a gold rim; play triangle, or circular arrow for Chris. */
.bday-badge {
  position: absolute; right: -4%; bottom: 4%; width: max(28%, 1.7rem); aspect-ratio: 1;
  border-radius: 50%; display: grid; place-items: center;
  background: var(--red); border: 3px solid var(--gold2); box-shadow: 0 3px 6px rgba(0, 0, 0, 0.4);
}
.bday-badge svg { width: 52%; height: 52%; fill: var(--gold2); margin-left: 8%; }
.bday-badge--replay svg {
  width: 64%; height: 64%; margin: 0; fill: none; stroke: var(--gold2);
  stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round;
}

/* Speaking member glows gold. */
.bday-member.is-speaking .bday-member__medal {
  box-shadow: 0 0 0 4px var(--gold2), 0 0 0 9px var(--red), 0 0 34px 10px rgba(240, 200, 80, 0.85),
    0 8px 14px rgba(60, 35, 10, 0.45);
}
/* No greeting yet, or one that failed to load: faded, no pointer. */
.bday-member:disabled { cursor: default; color: #7c6a4e; }
.bday-member:disabled .bday-member__medal { filter: grayscale(0.2) opacity(0.55); }

/* Instruction line (bottom left) and the one control (bottom right). */
.bday-hint {
  position: absolute; z-index: 2; left: clamp(3.2rem, 8vw, 7rem); bottom: clamp(1.4rem, 4.2vh, 3.2rem);
  max-width: 62%; margin: 0; font-style: italic; font-weight: 700;
  font-size: clamp(0.85rem, 1.45vw, 1.3rem); color: #6a573b;
}
.bday-controls {
  position: absolute; z-index: 2; right: clamp(3.2rem, 8vw, 7rem); bottom: clamp(1.4rem, 4.2vh, 3.2rem);
}
.bday-link {
  padding: 0.25rem 0; border: 0; background: none; cursor: pointer;
  color: var(--bday-dim); font-family: var(--bday-font); font-style: italic; font-weight: 700;
  font-size: clamp(0.9rem, 1.45vw, 1.3rem); text-decoration: underline; text-underline-offset: 3px;
}
.bday-link:hover { color: var(--bday-cream); }
#bday-mute { color: #6a573b; }
#bday-mute:hover { color: var(--ink); }

/* Keyboard focus is always visible. */
.bday-play:focus-visible, .bday-link:focus-visible, .bday-member:focus-visible {
  outline: 3px solid var(--blue); outline-offset: 5px; border-radius: 8px;
}
.bday-play:focus-visible { outline-color: var(--gold2); border-radius: 50%; }
.bday-member:focus-visible .bday-member__medal { box-shadow: 0 0 0 4px var(--gold2), 0 0 0 8px var(--blue); }

@media (max-width: 40rem) {
  .bday-page { padding-left: 2.6rem; padding-right: 2.6rem; }
  .bday-hint { max-width: 90%; left: 2.4rem; bottom: 3.6rem; }
  .bday-controls { right: 2.4rem; bottom: 1.2rem; }
}

@media (prefers-reduced-motion: reduce) {
  .bday-section, .bday-play, .bday-member__medal { transition: none; }
  #bday-sky { display: none; }
}
```

- [ ] **Step 2: Run the suites**

Run: `.venv/bin/pytest -q && make test-js && .venv/bin/ruff check app tests scripts && .venv/bin/black --check app/bevinbday.py tests/test_bevinbday.py`
Expected: everything passes (the `bevinbday.css` served-file case is now green).

- [ ] **Step 3: Commit**

```bash
git add app/static/bevinbday/bevinbday.css
git commit -m "feat(bevinbday): manuscript page styling"
```


---

### Task 10: The film page and its timing tables

The film is one HTML page that draws any moment from a time value, with the timing tables as data at the top. It is a port of the approved preview (`.superpowers/sdd/2026-12-17-bevinbday-page/design-previews/video.html`, the page that `vrender.cjs` stepped to make `bevin-video-preview-7.mp4`) with these changes: Almendra only, via `--bday-font`; art read from `art/<name>.png` (prepared in Task 11); timing as JSON; the single `skyDarkness` print on the book only (the preview's unused full-frame `#bg` copy is gone); **"You" and "YOU" set below the nameplate**; **verse lines over the fade switch from dark ink to cream with a halo, never blending through grey**; chorus pictures alternate sides as the spec says.

**Files:**
- Create: `tools/bevinbday-film/film.html`, `tests/js/film-timing.test.mjs`

**Interfaces:**
- Produces: `window.setT(seconds)` draws the frame at that time (1600×900 CSS pixels; the renderer scales by 1.2 to 1920×1080). `window.FILM` is the parsed timing data below. `window.FILM_READY` becomes `true` once every image has decoded (`window.FILM_ERROR` is set instead if one fails). DOM that Task 11's checks read: `#bevin`, `#bevin .plate`, `#lyr`, `#dark`, `.card[data-card="<key>"]`. Card keys are the art names without extension: `Darkness`, `DarknessSky`, `Crying`, `Murder`, `Peasants`, `cabbages`; the page loads `art/<key>.png`, plus `art/Bevin.png` and `art/skyDarkness.png`.
- The timing data is a `<script type="application/json" id="film-data">` block. Fields: `fps`, `duration`, `beat`, `beatsPerBar`, `firstBeat`, `chorusEnd`, `fadeIn`, `fadeOut`, `fadeToBlack`, `book: { in, end }`, `bevinAppears`, `bevinY`, `hits`, `horrorLift`, `inkSwitchAt`, `ink`, `pageRgb`, `verse[]`, `horror[]`, `chorus[]`, `cards{}`.

- [ ] **Step 1: Write the failing test**

Create `tests/js/film-timing.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// film.html carries its timing tables as JSON; the tests read them from the file.
const html = readFileSync(new URL("../../tools/bevinbday-film/film.html", import.meta.url), "utf8");
const block = html.match(/<script type="application\/json" id="film-data">([\s\S]*?)<\/script>/);
assert.ok(block, "film.html has a #film-data JSON block");
const F = JSON.parse(block[1]);
const BAR = F.beat * F.beatsPerBar;
const near = (a, b, eps = 0.006) => Math.abs(a - b) < eps;

test("the film is 70.87 s at 30 fps and the beat grid is 0.4075 s (about 147 BPM)", () => {
  assert.equal(F.fps, 30);
  assert.equal(F.duration, 70.87);
  assert.equal(F.beat, 0.4075);
  assert.equal(F.beatsPerBar, 4);
  assert.equal(F.firstBeat, 40.28);
  assert.ok(near(BAR, 1.63, 0.001));
});

test("twelve chorus words start on the bar grid from 40.28 s", () => {
  assert.equal(F.chorus.length, 12);
  let bars = 0;
  F.chorus.forEach((w, i) => {
    assert.ok(near(w.start, F.firstBeat + bars * BAR), `word ${i} starts ${w.start}`);
    bars += w.bars;
  });
});

test("the first eight words are one bar long and the last four are two", () => {
  assert.deepEqual(F.chorus.map((w) => w.bars), [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
});

test("the chorus words and their pictures match the spec", () => {
  assert.deepEqual(
    F.chorus.map((w) => [w.word, w.pic]),
    [
      ["HAPPY!", null], ["BIRTHDAY!", null], ["DARKNESS!", "Darkness"], ["BIRTHDAY!", null],
      ["MURDER!", "Murder"], ["BIRTHDAY!", null], ["PEASANTS!", "Peasants"], ["BIRTHDAY!", null],
      ["BIRTHDAY!!!!!", null], ["BIRTHDAY!!!!!", null], ["CABBAGES!", "cabbages"], ["BIRTHDAY!", null],
    ],
  );
});

test("the verse lines and their pictures match the spec", () => {
  assert.deepEqual(
    F.verse.map((v) => [v.start, v.end, v.text, v.pic]),
    [
      [11.0, 16.6, "In ages past a great darkness rose in the land", "Darkness"],
      [17.4, 21.2, "The peasants look up at the sky in fear", "DarknessSky"],
      [21.9, 26.5, "Their tears flowed and their knees weakened", "Crying"],
      [26.9, 31.5, "Because they knew a horror was coming", null],
      [31.9, 33.9, "and they were peasants", null],
    ],
  );
  assert.deepEqual(F.book, { in: [0.8, 9.3], end: 34.5 });
  assert.deepEqual(F.fadeToBlack, [26.9, 33.5]);
});

test("the horror section: Bevin first appears on the hit at 36.31 s, 'You' and 'YOU' sit below the nameplate", () => {
  assert.equal(F.bevinAppears, 36.31);
  assert.deepEqual(F.hits, [36.31, 37.64, 38.98, 40.15]);
  assert.equal(F.hits[0], F.bevinAppears);
  assert.deepEqual(F.horror.map((h) => [h.start, h.end, h.text]), [
    [34.9, 36.9, "That horror was you"], [37.5, 38.6, "You"], [38.9, 40.15, "YOU"],
  ]);
  assert.deepEqual(F.horror.map((h) => Boolean(h.below)), [false, true, true]);
  for (const h of F.horror.filter((x) => x.below)) assert.ok(h.y > 0, "below lines carry their own y");
  // Bevin is lifted as he grows so the lines below the plate fit on screen.
  assert.ok(F.horrorLift.length === 2 && F.horrorLift.every(([, px]) => px > 0));
});

test("the chorus ends on 66.95 s and the frame fades to black from 67.0 to 68.2 s", () => {
  const last = F.chorus.at(-1);
  assert.ok(F.chorusEnd > last.start + last.bars * BAR - 0.001);
  assert.equal(F.chorusEnd, 66.95);
  assert.deepEqual(F.fadeOut, [67.0, 68.2]);
});

test("the verse fade switches ink once, while the page is still mid-tone", () => {
  assert.ok(F.inkSwitchAt > F.fadeToBlack[0] && F.inkSwitchAt < F.fadeToBlack[1]);
  assert.deepEqual(F.ink, { dark: [42, 28, 16], cream: [234, 219, 176] });
  assert.equal(F.pageRgb.length, 3);
});

// ---- pictures are only ever on screen with their own line or word ----
// Windows are rebuilt here from the tables, independently of the page.
function windows() {
  const out = [];
  for (const v of F.verse) if (v.pic) out.push({ pic: v.pic, a: v.start - 0.1, b: v.end + 0.3 + 0.18, own: [v.start - 0.1, v.end + 0.5] });
  F.chorus.forEach((w, i) => {
    if (!w.pic) return;
    const end = F.chorus[i + 1] ? F.chorus[i + 1].start : F.chorusEnd;
    out.push({ pic: w.pic, a: w.start, b: end - 0.1 + 0.18, own: [w.start, end + 0.2] });
  });
  return out;
}

test("no picture is scheduled outside its own line or word", () => {
  const w = windows();
  assert.equal(w.length, 7);
  for (const x of w) assert.ok(x.a >= x.own[0] - 1e-9 && x.b <= x.own[1] + 1e-9, JSON.stringify(x));
});

test("only one picture is up at a time", () => {
  const w = windows().sort((p, q) => p.a - q.a);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].a >= w[i - 1].b - 1e-9, `${w[i - 1].pic} overlaps ${w[i].pic}`);
});

test("every picture named in the tables is a card, and every card is used", () => {
  const named = new Set([...F.verse, ...F.chorus].map((x) => x.pic).filter(Boolean));
  assert.deepEqual([...named].sort(), Object.keys(F.cards).sort());
  for (const [k, c] of Object.entries(F.cards)) assert.ok(c.h > 0, k);
});

test("the font is Almendra 700, set in one place", () => {
  assert.match(html, /family=Almendra:wght@700/);
  assert.match(html, /--bday-font:\s*"Almendra"/);
  assert.doesNotMatch(html, /Londrina|Grenze|Pirata|Unifraktur/i);
});

test("skyDarkness is printed once, on the book, and nowhere else", () => {
  assert.equal(html.match(/skyDarkness/g).length, 2, "one CSS use and one preload");
  assert.match(html, /#book b\{[^}]*art\/skyDarkness\.png/);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `ENOENT … tools/bevinbday-film/film.html` (the film-timing file errors on load).

- [ ] **Step 3: Implement the page**

Create `tools/bevinbday-film/film.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Bevin film</title>
<!-- THE FONT. This film must match the page (app/templates/public/bevinbday.html).
     To change it, change the <link> below and --bday-font under it. Nothing else. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Almendra:wght@700&display=block" rel="stylesheet">
<style>
:root{--bday-font:"Almendra",Georgia,serif}
html,body{margin:0;width:1600px;height:900px;overflow:hidden;background:#060403}
#stage{position:absolute;inset:0;will-change:transform}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 30%,rgba(0,0,0,.9) 100%)}
.card{position:absolute;border:5px solid #c8a02a;box-shadow:0 0 0 2px #5a1a10,0 10px 26px rgba(0,0,0,.8);opacity:0;background:#111}
.card img{display:block;height:100%}
#bevin{position:absolute;left:800px;top:370px;width:360px;height:500px;transform:translate(-50%,-50%);padding:16px;opacity:0;
 background:linear-gradient(135deg,#f0d77a,#c8a02a 30%,#7a5c10 50%,#c8a02a 70%,#f0d77a);
 box-shadow:0 0 0 5px #3a2608,0 0 0 11px #c8a02a,0 0 0 14px #5a1a10,0 0 0 22px #a8841e,0 0 0 25px #2a1a06,0 18px 50px rgba(0,0,0,.9)}
#bevin .in{width:100%;height:100%;box-shadow:inset 0 0 0 3px #2a1a06;overflow:hidden;position:relative}
#bevin img{width:100%;height:100%;object-fit:cover;object-position:50% 25%;display:block}
#bevin .plate{position:absolute;left:50%;bottom:-58px;transform:translateX(-50%);background:linear-gradient(#e4c765,#a8841e);border:2px solid #3a2608;padding:2px 26px 4px;font:700 34px var(--bday-font);color:#2a1a06;white-space:nowrap}
#book{position:absolute;left:130px;top:60px;width:1340px;height:760px;z-index:3;opacity:0;border-radius:10px;box-shadow:0 0 0 10px #3a2410,0 0 0 14px #1c1108,0 30px 80px #000;
 background:linear-gradient(90deg,rgba(60,35,10,.35) 0,rgba(0,0,0,0) 5%,rgba(0,0,0,0) 44%,rgba(60,35,10,.55) 49.6%,rgba(20,10,0,.8) 50%,rgba(60,35,10,.55) 50.4%,rgba(0,0,0,0) 56%,rgba(0,0,0,0) 95%,rgba(60,35,10,.35) 100%),radial-gradient(ellipse at 50% 50%,#f1e6c8,#dcc99c 85%,#c5ad78)}
#book i{position:absolute;top:34px;bottom:34px;width:574px;border:10px solid #1d3a78;outline:4px solid #c8a02a;outline-offset:-16px;box-shadow:0 0 0 4px #c8a02a,inset 0 0 0 10px #8f2a1a}
#book b{position:absolute;inset:0;border-radius:10px;background:url(art/skyDarkness.png) -170px -450px/1680px 1680px no-repeat;filter:grayscale(1) contrast(1.3);mix-blend-mode:multiply;opacity:.34}
#book i.l{left:40px}#book i.r{right:40px}
#bflash{position:absolute;inset:0;background:#fff;opacity:0;mix-blend-mode:screen}
#lyr{position:absolute;left:60px;right:60px;top:716px;height:180px;z-index:10;display:flex;align-items:center;justify-content:center;text-align:center;font:700 60px/1.1 var(--bday-font);color:#eadbb0;text-shadow:0 0 26px rgba(200,60,30,.6),0 3px 0 #000,0 0 5px #000}
#red{position:absolute;inset:0;background:#b00a00;opacity:0;mix-blend-mode:screen;pointer-events:none}
#red2{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(200,0,0,0) 35%,rgba(200,0,0,.9) 100%);opacity:0}
#black{position:absolute;inset:0;background:#000;opacity:1}
</style>
</head>
<body>
<div id="stage">
  <div id="vig"></div>
  <div id="book"><b></b><i class="l"></i><i class="r"></i></div>
  <div id="cards" style="position:absolute;inset:0;z-index:6"></div>
  <div id="bevin"><div class="in"><img src="art/Bevin.png" alt=""><div id="bflash"></div></div><div class="plate">Bevin</div></div>
  <div id="dark" style="position:absolute;inset:-60px;background:#000;opacity:0;z-index:8"></div>
  <div id="lyr"></div>
</div>
<div id="red"></div><div id="red2"></div><div id="black"></div>

<!-- THE TIMING TABLES. Every time is seconds from the start of MetalVocalsF.mp3,
     measured from the track and confirmed by Chris against a rendered preview.
     tests/js/film-timing.test.mjs checks this block against the spec. -->
<script type="application/json" id="film-data">
{
  "fps": 30,
  "duration": 70.87,
  "beat": 0.4075,
  "beatsPerBar": 4,
  "firstBeat": 40.28,
  "chorusEnd": 66.95,
  "fadeIn": [0.3, 3.0],
  "fadeOut": [67.0, 68.2],
  "fadeToBlack": [26.9, 33.5],
  "book": { "in": [0.8, 9.3], "end": 34.5 },
  "bevinAppears": 36.31,
  "bevinY": 370,
  "hits": [36.31, 37.64, 38.98, 40.15],
  "horrorLift": [[37.64, 30], [38.98, 60]],
  "inkSwitchAt": 29.6,
  "ink": { "dark": [42, 28, 16], "cream": [234, 219, 176] },
  "pageRgb": [214, 196, 154],
  "verse": [
    { "start": 11.0, "end": 16.6, "text": "In ages past a great darkness rose in the land", "pic": "Darkness" },
    { "start": 17.4, "end": 21.2, "text": "The peasants look up at the sky in fear", "pic": "DarknessSky" },
    { "start": 21.9, "end": 26.5, "text": "Their tears flowed and their knees weakened", "pic": "Crying" },
    { "start": 26.9, "end": 31.5, "text": "Because they knew a horror was coming", "pic": null },
    { "start": 31.9, "end": 33.9, "text": "and they were peasants", "pic": null }
  ],
  "horror": [
    { "start": 34.9, "end": 36.9, "text": "That horror was you", "size": 84 },
    { "start": 37.5, "end": 38.6, "text": "You", "size": 100, "below": true, "y": 705 },
    { "start": 38.9, "end": 40.15, "text": "YOU", "size": 140, "below": true, "y": 712 }
  ],
  "chorus": [
    { "start": 40.28, "bars": 1, "word": "HAPPY!", "pic": null },
    { "start": 41.91, "bars": 1, "word": "BIRTHDAY!", "pic": null },
    { "start": 43.54, "bars": 1, "word": "DARKNESS!", "pic": "Darkness" },
    { "start": 45.17, "bars": 1, "word": "BIRTHDAY!", "pic": null },
    { "start": 46.80, "bars": 1, "word": "MURDER!", "pic": "Murder" },
    { "start": 48.43, "bars": 1, "word": "BIRTHDAY!", "pic": null },
    { "start": 50.06, "bars": 1, "word": "PEASANTS!", "pic": "Peasants" },
    { "start": 51.69, "bars": 1, "word": "BIRTHDAY!", "pic": null },
    { "start": 53.32, "bars": 2, "word": "BIRTHDAY!!!!!", "pic": null },
    { "start": 56.58, "bars": 2, "word": "BIRTHDAY!!!!!", "pic": null },
    { "start": 59.84, "bars": 2, "word": "CABBAGES!", "pic": "cabbages" },
    { "start": 63.10, "bars": 2, "word": "BIRTHDAY!", "pic": null }
  ],
  "cards": {
    "Darkness": { "h": 300 },
    "DarknessSky": { "h": 320 },
    "Crying": { "h": 250 },
    "Murder": { "h": 280 },
    "Peasants": { "h": 270 },
    "cabbages": { "h": 280 }
  }
}
</script>

<script>
const F = JSON.parse(document.getElementById("film-data").textContent);
window.FILM = F;
const $ = (id) => document.getElementById(id);
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Deterministic jitter so the same frame always renders the same.
const rnd = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const rgb = (c) => `rgb(${c.join(",")})`;
const B0 = F.firstBeat, PER = F.beat;

// Chorus words with their end times (a word lasts until the next one starts).
const words = F.chorus.map((w, n) => ({ ...w, end: n + 1 < F.chorus.length ? F.chorus[n + 1].start : F.chorusEnd }));
// Verse and horror lines share one list; only verse lines are on the book.
const lines = [...F.verse.map((v) => ({ ...v, book: true })), ...F.horror.map((v) => ({ ...v, book: false }))];

// When each picture is up, and where. A picture is shown only with its own
// line (on the book's left page) or its own word (against Bevin's frame, on
// alternating sides).
const WIN = Object.fromEntries(Object.keys(F.cards).map((k) => [k, []]));
for (const v of F.verse) if (v.pic) WIN[v.pic].push({ a: v.start - 0.1, b: v.end + 0.3, side: "book" });
let n = 0;
for (const w of words) if (w.pic) WIN[w.pic].push({ a: w.start, b: w.end - 0.1, side: n++ % 2 ? "R" : "L" });

const el = {};
for (const k of Object.keys(F.cards)) {
  const d = document.createElement("div");
  d.className = "card";
  d.dataset.card = k;
  d.innerHTML = `<img src="art/${k}.png" alt="">`;
  $("cards").appendChild(d);
  el[k] = d;
}

window.setT = (t) => {
  // ---- the beat: a red flash and a few pixels of shake, decaying in ~0.1 s ----
  let pulse = 0, seed = 0;
  if (t >= B0 && t < F.chorusEnd) {
    const i = Math.floor((t - B0) / PER), ph = (t - B0) - i * PER;
    pulse = Math.exp(-ph / 0.085) * (i % 4 === 0 ? 1 : 0.55); // first beat of a bar at full strength
    seed = i + 1;
  }
  F.hits.forEach((h, j) => {
    if (t >= h && t < h + 0.5) {
      const p = Math.exp(-(t - h) / 0.1) * (j === 3 ? 1 : 0.8);
      if (p > pulse) { pulse = p; seed = 100 + j; }
    }
  });
  $("red").style.opacity = 0.42 * pulse;
  $("red2").style.opacity = 0.55 * pulse;
  const fr = Math.floor(t * 30);
  $("stage").style.transform =
    `translate(${(rnd(seed * 7 + fr) * 13 * pulse).toFixed(1)}px,${(rnd(seed * 11 + fr + 5) * 10 * pulse).toFixed(1)}px) ` +
    `rotate(${(rnd(seed * 3 + fr) * 0.5 * pulse).toFixed(2)}deg) scale(${(1 + 0.012 * pulse).toFixed(4)})`;

  const chorus = t >= B0;
  const wi = chorus ? words.filter((w) => w.start <= t).length - 1 : -1;
  const horror = t >= F.bevinAppears && t < B0;
  const book = t < F.book.end;

  // ---- text: one line or one shouted word at a time ----
  let active = null, text = "", style = "";
  for (const v of lines) {
    if (t >= v.start - 0.1 && t < v.end + 0.5) {
      const o = cl((t - v.start + 0.1) / 0.5) * cl((v.end + 0.5 - t) / 0.5);
      text = v.text;
      if (v.book) {
        // Dark ink on the light page; once the page is mostly dark, cream.
        // A hard switch plus a contrasting halo: never a blend through grey.
        const cream = t >= F.inkSwitchAt;
        const halo = cream ? "0,0,0" : F.ink.cream.join(",");
        const shadow = t >= F.fadeToBlack[0] ? `0 0 10px rgba(${halo},.85),0 2px 0 rgba(${halo},.55)` : "none";
        style = `opacity:${o.toFixed(3)};font-size:64px;line-height:1.25;left:876px;right:auto;width:514px;top:94px;height:692px;` +
          `color:${rgb(cream ? F.ink.cream : F.ink.dark)};text-shadow:${shadow}`;
      } else {
        style = `opacity:${o.toFixed(3)};font-size:${v.size}px`;
        // "You" / "YOU" sit below the nameplate, not over it.
        if (v.below) style += `;top:${v.y}px;height:${Math.round(v.size * 1.15)}px;align-items:flex-start`;
      }
      if (t < v.end) active = v.pic || null;
    }
  }
  if (wi >= 0 && t < F.chorusEnd) {
    const w = words[wi], ph = t - w.start, s = 1 + 0.35 * Math.exp(-ph / 0.06);
    text = w.word;
    active = w.pic;
    const size = w.word === "BIRTHDAY!" ? 150 : w.word.length > 10 ? 128 : 166;
    style = `font-size:${size}px;letter-spacing:3px;color:#f6e7b8;transform:scale(${s.toFixed(3)}) rotate(${wi % 2 ? 2.5 : -2.5}deg);` +
      "text-shadow:0 0 50px rgba(230,40,20,.95),0 7px 0 #000,0 0 6px #000";
  }
  $("lyr").textContent = text;
  $("lyr").style.cssText = style;

  // ---- pictures: pop in with a quick overshoot, gone when the line or word ends ----
  for (const k of Object.keys(F.cards)) {
    let vis = 0, age = 0, side = "book";
    for (const w of WIN[k]) {
      if (t >= w.a && t < w.b + 0.18) { age = t - w.a; vis = t < w.b ? 1 : 1 - (t - w.b) / 0.18; side = w.side; }
    }
    const pin = cl(age / 0.14);
    const over = 1 + 0.28 * Math.exp(-age / 0.07) * (pin >= 1 ? 1 : pin);
    const h = F.cards[k].h;
    const at = side === "book" ? { x: 467, y: 440, rot: -1.5, base: Math.min(540 / h, 2.1) }
      : side === "L" ? { x: 450, y: 345, rot: -4, base: 1.55 } : { x: 1170, y: 345, rot: 4, base: 1.55 };
    el[k].style.cssText =
      `height:${h}px;left:${at.x}px;top:${at.y}px;opacity:${(vis * pin).toFixed(3)};filter:brightness(1.08) saturate(1.15);` +
      `transform:translate(-50%,-50%) rotate(${at.rot}deg) scale(${((0.55 + 0.45 * pin) * at.base * over * (1 + 0.04 * pulse)).toFixed(3)})`;
  }

  // ---- the book, the fade to black, Bevin's frame ----
  $("book").style.opacity = book ? cl((t - F.book.in[0]) / (F.book.in[1] - F.book.in[0])) : 0;
  $("dark").style.opacity = t < F.fadeToBlack[0] ? 0 : t < B0 ? cl((t - F.fadeToBlack[0]) / (F.fadeToBlack[1] - F.fadeToBlack[0])) : 0;

  let bs = 1, bf = 0, lift = 0;
  if (horror) {
    bs = 0.98 + (t >= F.hits[1] ? 0.08 : 0) + (t >= F.hits[2] ? 0.1 : 0);
    for (const [at, px] of F.horrorLift) if (t >= at) lift = px;
  }
  for (const h of F.hits.slice(0, 3)) if (t >= h && t < h + 0.6) bf = Math.max(bf, 0.7 * Math.exp(-(t - h) / 0.12));
  if (wi >= 0 && active == null) bs = 1.05 + 0.05 * pulse; // no picture: the frame pulses with the beat
  else if (chorus) bs = 1 + 0.03 * pulse;
  const bevin = $("bevin");
  bevin.style.top = `${F.bevinY - lift}px`;
  bevin.style.transform = `translate(-50%,-50%) scale(${bs.toFixed(3)})`;
  bevin.style.zIndex = horror ? 9 : 4;
  bevin.style.opacity = t >= F.bevinAppears ? 1 : 0; // never visible before the first hit
  $("bflash").style.opacity = bf;

  $("black").style.opacity = t < F.fadeIn[1] ? 1 - cl((t - F.fadeIn[0]) / (F.fadeIn[1] - F.fadeIn[0])) : cl((t - F.fadeOut[0]) / (F.fadeOut[1] - F.fadeOut[0]));
};

// Ready once every image has decoded (the renderer waits for this).
const preload = Array.from(document.images, (i) => i.decode());
const sky = new Image();
sky.src = "art/skyDarkness.png";
preload.push(sky.decode());
Promise.all(preload).then(() => { window.FILM_READY = true; }).catch((e) => { window.FILM_ERROR = String(e); });

window.setT(+(new URLSearchParams(location.search).get("t") || 14));
</script>
</body>
</html>
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: all tests pass, including the new ones in `film-timing.test.mjs`. (`beat` is the measured 0.4075 s the preview used; "147 BPM" in the spec is that value rounded, since 60/147 would be 0.4082 s and drift tens of milliseconds over the chorus. The word start times are the spec's explicit table, checked against the bar grid to within 6 ms.)

- [ ] **Step 5: Commit**

```bash
git add tools/bevinbday-film/film.html tests/js/film-timing.test.mjs
git commit -m "feat(bevinbday): film page with timing tables and a spec test"
```

---

### Task 11: Render script, art preparation, README

**Files:**
- Create: `tools/bevinbday-film/render.mjs`, `tools/bevinbday-film/package.json`, `tools/bevinbday-film/README.md`, `tests/js/film-render.test.mjs`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `film.html` and its `window.FILM`, `window.setT`, `window.FILM_READY` (Task 10).
- Produces: `node render.mjs [--src DIR] [--out DIR] [--art-only] [--check] [--stills t1,t2,…] [--verify FILE]`. Exports (imported by the test, which loads no browser): `ART`, `artName(file)`, `artArgs(srcFile, outFile, icon?)`, `prepareArt(src, artDir?)`, `encodeArgs(framesDir, track, out, fps)`, `parseArgs(argv)`, `contrast(rgbA, rgbB)`, `checkProbe(probe)`, `boxOrder(file)`. Defaults: source folder `/mnt/d/Pictures/Metal Birthday` (override with `--src` or `BEVINBDAY_SRC`), prepared art in `tools/bevinbday-film/art/`, output `tools/bevinbday-film/out/film.mp4`.

- [ ] **Step 1: Write the failing test**

Create `tests/js/film-render.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ART, artName, artArgs, prepareArt, encodeArgs, parseArgs, contrast, checkProbe, boxOrder,
} from "../../tools/bevinbday-film/render.mjs";

const html = readFileSync(new URL("../../tools/bevinbday-film/film.html", import.meta.url), "utf8");
const F = JSON.parse(html.match(/<script type="application\/json" id="film-data">([\s\S]*?)<\/script>/)[1]);
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const ff = (...args) => {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-nostdin", ...args]);
  assert.equal(r.status, 0, String(r.stderr));
};

test("art covers every card, Bevin and the book's sky, under the names film.html loads", () => {
  const prepared = new Set(ART.map((a) => artName(a.file)));
  for (const k of Object.keys(F.cards)) assert.ok(prepared.has(`${k}.png`), `${k}.png`);
  assert.ok(prepared.has("Bevin.png"));
  assert.ok(prepared.has("skyDarkness.png"));
  assert.equal(ART.length, 8);
});

test("the two paintings with a magnifier icon are painted out; the rest are untouched", () => {
  const withIcon = ART.filter((a) => a.icon).map((a) => a.file).sort();
  assert.deepEqual(withIcon, ["Darkness.png", "Murder.png"]);
  assert.deepEqual(artArgs("in.png", "out.png", [20, 128, 28, 28]).slice(-5), [
    "-vf", "delogo=x=20:y=128:w=28:h=28", "-frames:v", "1", "out.png",
  ]);
  assert.ok(!artArgs("in.png", "out.png").includes("-vf"));
});

test("prepareArt names the missing file", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "bday-art-"));
  assert.throws(() => prepareArt(empty, path.join(empty, "art")), /Darkness\.png/);
});

test("prepareArt paints the icon out of a synthetic painting", { skip: !hasFfmpeg }, () => {
  const src = mkdtempSync(path.join(tmpdir(), "bday-src-"));
  for (const a of ART) {
    const file = path.join(src, a.file);
    // A white painting; Darkness gets a black 16 px "icon" where the real one sits.
    const draw = a.file === "Darkness.png" ? ["-vf", "drawbox=x=25:y=133:w=16:h=16:color=black:t=fill"] : [];
    ff("-f", "lavfi", "-i", "color=c=white:s=300x300", ...draw, "-frames:v", "1", file);
  }
  const art = path.join(src, "prepared");
  prepareArt(src, art);
  const mean = (file) => {
    const r = spawnSync("ffmpeg", ["-loglevel", "error", "-i", file, "-vf", "crop=16:16:25:133,format=gray", "-f", "rawvideo", "-"]);
    return r.stdout.reduce((s, v) => s + v, 0) / r.stdout.length;
  };
  assert.ok(mean(path.join(src, "Darkness.png")) < 20, "the source has the icon");
  assert.ok(mean(path.join(art, "Darkness.png")) > 200, "the prepared copy does not");
  for (const a of ART) assert.ok(existsSync(path.join(art, artName(a.file))), a.file);
  assert.ok(existsSync(path.join(art, "cabbages.png")), "the jpg painting is converted to png");
});

test("encoding is H.264 yuv420p + AAC, faststart, at 30 fps", () => {
  const a = encodeArgs("/f", "/t.mp3", "/o.mp4", 30);
  for (const want of ["libx264", "aac", "+faststart", "/f/f%05d.jpg", "/t.mp3", "/o.mp4"]) {
    assert.ok(a.includes(want), want);
  }
  assert.ok(a.some((x) => x.endsWith("format=yuv420p")), "limited-range yuv420p");
  assert.equal(a[a.indexOf("-framerate") + 1], "30");
});

test("argument parsing", () => {
  const o = parseArgs(["--stills", "12,30.5", "--src", "/x", "--check"]);
  assert.deepEqual(o.stills, [12, 30.5]);
  assert.equal(o.src, "/x");
  assert.equal(o.check, true);
  assert.throws(() => parseArgs(["--nope"]));
});

test("contrast follows WCAG", () => {
  assert.ok(Math.abs(contrast([0, 0, 0], [255, 255, 255]) - 21) < 0.01);
  assert.equal(contrast([10, 20, 30], [10, 20, 30]), 1);
});

test("the ink pairs hold 3:1 against the page on either side of the switch", () => {
  const bg = (t) => F.pageRgb.map((v) => v * (1 - Math.min(1, Math.max(0, (t - F.fadeToBlack[0]) / (F.fadeToBlack[1] - F.fadeToBlack[0])))));
  for (let t = F.fadeToBlack[0]; t <= 33.9; t += 0.05) {
    const ink = t >= F.inkSwitchAt ? F.ink.cream : F.ink.dark;
    assert.ok(contrast(ink, bg(t)) >= 3, `t=${t.toFixed(2)} contrast ${contrast(ink, bg(t)).toFixed(2)}`);
  }
});

const goodProbe = {
  format: { duration: "70.87" },
  streams: [
    { codec_type: "video", codec_name: "h264", width: 1920, height: 1080, pix_fmt: "yuv420p", r_frame_rate: "30/1" },
    { codec_type: "audio", codec_name: "aac" },
  ],
};

test("checkProbe accepts the spec's film and names what is wrong otherwise", () => {
  assert.deepEqual(checkProbe(goodProbe), []);
  const bad = structuredClone(goodProbe);
  bad.format.duration = "71.5";
  bad.streams[0].width = 1280;
  bad.streams[1].codec_name = "mp3";
  const problems = checkProbe(bad).join("\n");
  assert.match(problems, /duration/);
  assert.match(problems, /1920/);
  assert.match(problems, /aac/);
});

test("boxOrder tells faststart from not", { skip: !hasFfmpeg }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bday-box-"));
  mkdirSync(dir, { recursive: true });
  const src = ["-f", "lavfi", "-i", "color=c=red:s=64x64:r=10:d=1"];
  ff(...src, "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(dir, "fast.mp4"));
  ff(...src, "-pix_fmt", "yuv420p", path.join(dir, "slow.mp4"));
  const fast = boxOrder(path.join(dir, "fast.mp4"));
  const slow = boxOrder(path.join(dir, "slow.mp4"));
  assert.ok(fast.indexOf("moov") < fast.indexOf("mdat"), fast.join());
  assert.ok(slow.indexOf("moov") > slow.indexOf("mdat"), slow.join());
});
```

- [ ] **Step 2: Run to verify failure**

Run: `make test-js`
Expected: FAIL, `Cannot find module …/tools/bevinbday-film/render.mjs`.

- [ ] **Step 3: Implement the render script**

Create `tools/bevinbday-film/package.json`:

```json
{
  "name": "bevinbday-film",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "description": "Renders the /bevinbday music video (film.html) to film.mp4. Not part of the site.",
  "scripts": {
    "check": "node render.mjs --check",
    "render": "node render.mjs"
  },
  "dependencies": {
    "playwright": "^1.50.0"
  }
}
```

Create `tools/bevinbday-film/render.mjs`:

```js
#!/usr/bin/env node
// Renders film.html to out/film.mp4: prepares the art, steps headless Chromium
// through every frame, and joins the frames with MetalVocalsF.mp3 using ffmpeg.
// See README.md. Playwright is imported lazily so the helpers below can be
// unit-tested (tests/js/film-render.test.mjs) without a browser.

import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ART_DIR = path.join(HERE, "art");
export const OUT_DIR = path.join(HERE, "out");
export const DEFAULT_SRC = process.env.BEVINBDAY_SRC || "/mnt/d/Pictures/Metal Birthday";
export const TRACK = "MetalVocalsF.mp3";

// Source paintings and Bevin's photo, read from the source folder at render
// time and never committed. `icon` is a screenshot's magnifier glyph in the
// top-left, [x, y, w, h] in source pixels, painted out with ffmpeg's delogo.
// (Only these two paintings have one; checked by eye on all eight.)
export const ART = [
  { file: "Darkness.png", icon: [20, 128, 28, 28] },
  { file: "DarknessSky.png" },
  { file: "Crying.png" },
  { file: "Murder.png", icon: [33, 187, 28, 28] },
  { file: "Peasants.png" },
  { file: "skyDarkness.png" },
  { file: "cabbages.jpg" },
  { file: "Bevin.png" },
];
export const artName = (file) => file.replace(/\.[^.]+$/, "") + ".png";

export function artArgs(srcFile, outFile, icon) {
  const [x, y, w, h] = icon || [];
  const vf = icon ? ["-vf", `delogo=x=${x}:y=${y}:w=${w}:h=${h}`] : [];
  return ["-y", "-loglevel", "error", "-nostdin", "-i", srcFile, ...vf, "-frames:v", "1", outFile];
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} exited with ${r.status}`);
}

export function prepareArt(src, artDir = ART_DIR) {
  mkdirSync(artDir, { recursive: true });
  for (const a of ART) {
    const from = path.join(src, a.file);
    if (!existsSync(from)) throw new Error(`missing ${a.file} in ${src}`);
    run("ffmpeg", artArgs(from, path.join(artDir, artName(a.file)), a.icon));
  }
}

export function encodeArgs(framesDir, track, out, fps) {
  return [
    "-y", "-loglevel", "error", "-nostdin",
    "-framerate", String(fps), "-i", path.join(framesDir, "f%05d.jpg"), "-i", track,
    // JPEG frames are full range; convert to limited-range yuv420p (plain -pix_fmt would leave yuvj420p).
    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", String(fps),
    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out,
  ];
}

export function parseArgs(argv) {
  const o = { src: DEFAULT_SRC, out: OUT_DIR, stills: [], check: false, artOnly: false, verify: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--src") o.src = argv[++i];
    else if (a === "--out") o.out = path.resolve(argv[++i]);
    else if (a === "--stills") o.stills = argv[++i].split(",").map(Number);
    else if (a === "--verify") o.verify = argv[++i];
    else if (a === "--check") o.check = true;
    else if (a === "--art-only") o.artOnly = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

// ---- contrast (WCAG) ----
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// ---- verifying a rendered film (spec: 70.87 s ± 0.1, 1920x1080, H.264 + AAC, faststart) ----
export function checkProbe(probe) {
  const problems = [];
  const v = probe.streams.find((s) => s.codec_type === "video");
  const a = probe.streams.find((s) => s.codec_type === "audio");
  const dur = Number(probe.format.duration);
  if (!(Math.abs(dur - 70.87) <= 0.1)) problems.push(`duration ${dur} s, want 70.87 ± 0.1`);
  if (!v) problems.push("no video stream");
  else {
    if (v.codec_name !== "h264") problems.push(`video codec ${v.codec_name}, want h264`);
    if (v.width !== 1920 || v.height !== 1080) problems.push(`size ${v.width}x${v.height}, want 1920x1080`);
    if (v.pix_fmt !== "yuv420p") problems.push(`pixel format ${v.pix_fmt}, want yuv420p`);
    if (v.r_frame_rate !== "30/1") problems.push(`frame rate ${v.r_frame_rate}, want 30/1`);
  }
  if (!a) problems.push("no audio stream");
  else if (a.codec_name !== "aac") problems.push(`audio codec ${a.codec_name}, want aac`);
  return problems;
}

// Top-level MP4 boxes in file order, read from headers only.
export function boxOrder(file) {
  const size = statSync(file).size;
  const fd = openSync(file, "r");
  const hdr = Buffer.alloc(16);
  const order = [];
  try {
    for (let pos = 0; pos + 8 <= size; ) {
      readSync(fd, hdr, 0, 16, pos);
      let len = hdr.readUInt32BE(0);
      order.push(hdr.toString("latin1", 4, 8));
      if (len === 1) len = Number(hdr.readBigUInt64BE(8));
      else if (len === 0) len = size - pos;
      if (len < 8) break;
      pos += len;
    }
  } finally {
    closeSync(fd);
  }
  return order;
}

export function verifyFilm(file) {
  const r = spawnSync("ffprobe", [
    "-v", "error", "-show_entries",
    "format=duration:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate", "-of", "json", file,
  ], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffprobe failed: ${r.stderr}`);
  const problems = checkProbe(JSON.parse(r.stdout));
  const order = boxOrder(file);
  if (!(order.indexOf("moov") !== -1 && order.indexOf("moov") < order.indexOf("mdat"))) {
    problems.push(`moov is not before mdat (not faststart): ${order.join(",")}`);
  }
  return problems;
}

// ---- the browser ----
async function openFilm() {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  // film.html lays out at 1600x900; a 1.2 device scale factor makes 1920x1080 frames.
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
  page.on("pageerror", (e) => { throw e; });
  await page.goto(pathToFileURL(path.join(HERE, "film.html")).href);
  const faces = await page.evaluate(() => document.fonts.load("700 40px Almendra").then((f) => f.length));
  if (faces === 0) throw new Error("Almendra did not load: fonts.googleapis.com must be reachable while rendering");
  await page.waitForFunction(() => window.FILM_READY || window.FILM_ERROR, null, { timeout: 60000 });
  const err = await page.evaluate(() => window.FILM_ERROR);
  if (err) throw new Error(`an image failed to load: ${err} (run without --art-only first?)`);
  return { browser, page };
}

// Layout and timing checks across the whole film. Returns a list of problems.
export async function checkFilm(page) {
  const problems = [];
  const F = await page.evaluate(() => window.FILM);

  // Every frame: Bevin never shows before his first hit; a picture never shows
  // outside its own line or word.
  const sweep = await page.evaluate(() => {
    const F = window.FILM;
    const n = Math.round(F.duration * F.fps);
    const owners = Object.fromEntries(Object.keys(F.cards).map((k) => [k, []]));
    for (const v of F.verse) if (v.pic) owners[v.pic].push([v.start - 0.11, v.end + 0.5]);
    F.chorus.forEach((w, i) => {
      const end = F.chorus[i + 1] ? F.chorus[i + 1].start : F.chorusEnd;
      if (w.pic) owners[w.pic].push([w.start - 0.01, end + 0.2]);
    });
    const bevin = document.getElementById("bevin");
    const bevinEarly = [], strayCards = [];
    for (let i = 0; i < n; i++) {
      const t = i / F.fps;
      window.setT(t);
      if (t < F.bevinAppears && Number(getComputedStyle(bevin).opacity) > 0) bevinEarly.push(+t.toFixed(3));
      for (const k of Object.keys(F.cards)) {
        const o = Number(getComputedStyle(document.querySelector(`.card[data-card="${k}"]`)).opacity);
        if (o > 0.001 && !owners[k].some(([a, b]) => t >= a && t <= b)) strayCards.push(`${k}@${t.toFixed(3)}`);
      }
    }
    return { n, bevinEarly, strayCards };
  });
  if (sweep.bevinEarly.length) problems.push(`Bevin visible before ${F.bevinAppears} s at ${sweep.bevinEarly.slice(0, 5)}`);
  if (sweep.strayCards.length) problems.push(`pictures outside their line or word: ${sweep.strayCards.slice(0, 5)}`);

  // The verse lines over the fade: only the two ink colours, and 3:1 against the page.
  const samples = await page.evaluate(() => {
    const F = window.FILM;
    const out = [];
    const end = F.verse[F.verse.length - 1].end;
    for (let t = F.fadeToBlack[0]; t <= end; t += 1 / F.fps) {
      window.setT(t);
      const lyr = document.getElementById("lyr");
      if (!lyr.textContent || Number(getComputedStyle(lyr).opacity) < 0.5) continue;
      out.push({ t, color: getComputedStyle(lyr).color, k: Number(getComputedStyle(document.getElementById("dark")).opacity) });
    }
    return out;
  });
  if (samples.length < 30) problems.push(`only ${samples.length} readable-line samples over the fade`);
  const css = (c) => `rgb(${c.join(", ")})`;
  for (const s of samples) {
    if (![css(F.ink.dark), css(F.ink.cream)].includes(s.color)) problems.push(`t=${s.t.toFixed(2)}: ink ${s.color} is neither dark ink nor cream`);
    const bg = F.pageRgb.map((v) => v * (1 - s.k));
    const ink = s.color === css(F.ink.cream) ? F.ink.cream : F.ink.dark;
    if (contrast(ink, bg) < 3) problems.push(`t=${s.t.toFixed(2)}: contrast ${contrast(ink, bg).toFixed(2)} < 3`);
  }

  // "You" and "YOU" are set below the nameplate (and on screen).
  const gaps = await page.evaluate(() => {
    const out = [];
    for (const t of [38.3, 39.9]) {
      window.setT(t);
      const plate = document.querySelector("#bevin .plate").getBoundingClientRect();
      const lyr = document.getElementById("lyr");
      const r = document.createRange();
      r.selectNodeContents(lyr);
      const box = r.getBoundingClientRect();
      out.push({ t, text: lyr.textContent, gap: box.top - plate.bottom, bottom: box.bottom });
    }
    return out;
  });
  for (const g of gaps) {
    if (g.gap < 6) problems.push(`"${g.text}" at ${g.t}: only ${g.gap.toFixed(1)} px below the nameplate (want 6+); raise horrorLift or lower y in film.html`);
    if (g.bottom > 896) problems.push(`"${g.text}" at ${g.t}: runs off the bottom (${g.bottom.toFixed(1)} px)`);
  }
  return problems;
}

async function renderFrames(page, o) {
  const F = await page.evaluate(() => window.FILM);
  const n = Math.round(F.duration * F.fps);
  const frames = path.join(o.out, "frames");
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.setT(t), i / F.fps);
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    if (i % 150 === 0) console.log(`frame ${i}/${n}`);
  }
  const out = path.join(o.out, "film.mp4");
  run("ffmpeg", encodeArgs(frames, path.join(o.src, TRACK), out, F.fps));
  rmSync(frames, { recursive: true, force: true });
  return out;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.verify) {
    const problems = verifyFilm(o.verify);
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log(`${o.verify}: ok`);
    return;
  }
  prepareArt(o.src);
  if (o.artOnly) return;
  mkdirSync(o.out, { recursive: true });
  const { browser, page } = await openFilm();
  try {
    if (o.check) {
      const problems = await checkFilm(page);
      if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log("film checks passed");
      return;
    }
    if (o.stills.length) {
      for (const t of o.stills) {
        await page.evaluate((x) => window.setT(x), t);
        await page.screenshot({ path: path.join(o.out, `still-${t}.png`) });
        console.log(`out/still-${t}.png`);
      }
      return;
    }
    if (!existsSync(path.join(o.src, TRACK))) throw new Error(`missing ${TRACK} in ${o.src}`);
    const film = await renderFrames(page, o);
    const problems = verifyFilm(film);
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log(`${film}: ok`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
```

Create `tools/bevinbday-film/README.md`:

````markdown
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
````

In `.gitignore`, append:

```
# /bevinbday film tool: deps, art prepared from source paintings, and renders
tools/bevinbday-film/node_modules/
tools/bevinbday-film/art/
tools/bevinbday-film/out/
```

- [ ] **Step 4: Run to verify pass**

Run: `make test-js`
Expected: all JS tests pass (the ffmpeg-dependent ones run here because ffmpeg is installed).

Run: `node --check tools/bevinbday-film/render.mjs`
Expected: no output.

- [ ] **Step 5: Commit**

```bash
git add tools/bevinbday-film/render.mjs tools/bevinbday-film/package.json tools/bevinbday-film/README.md tests/js/film-render.test.mjs .gitignore
git commit -m "feat(bevinbday): film render script, art preparation and checks"
```

---

### Task 12: Render the film and verify it

This task runs the tool for real. It writes nothing that is committed except any fix to `film.html` and the npm lockfile. Chris's own watch-through of the finished film is a later, human step (Task 14, runbook step 2); it is not done here.

**Files:**
- Modify (only if a check or still shows a problem): `tools/bevinbday-film/film.html`
- Create: `tools/bevinbday-film/package-lock.json`

- [ ] **Step 1: Install**

Run: `cd tools/bevinbday-film && npm install && npx playwright install chromium`
Expected: `node_modules/` and `package-lock.json` appear; Chromium downloads. (If Chromium later fails to launch for missing system libraries, stop and report it: installing them needs `sudo`, which is an operator step.)

- [ ] **Step 2: Prepare the art and run the checks**

Run: `cd tools/bevinbday-film && node render.mjs --art-only && ls art && node render.mjs --check`
Expected: `art/` holds the eight PNGs (`Darkness.png` … `Bevin.png`, `cabbages.png`); the check ends with `film checks passed`. If it reports "only N px below the nameplate", raise a `horrorLift` value or lower the matching `y` (the values committed here already pass) in the `horror` table of `film.html`, re-run `make test-js` (from the repo root) and this step. If it reports contrast below 3, move `inkSwitchAt` (the crossover is near 29.55 s) and re-run.

- [ ] **Step 3: Look at stills**

Run: `cd tools/bevinbday-film && node render.mjs --stills 12,24,28.5,29.5,30.5,32.5,36.5,38.3,39.9,44.5,48,55,60.8`
Then open each `out/still-<t>.png` with the Read tool and confirm. Record pass/fail per line in the task report:

1. 12: the book on black, the right-hand page reads "In ages past…" in dark ink, `Darkness` pops on the left page with **no magnifier icon** in it; the faint `skyDarkness` suns show across the pages.
2. 24: `Crying` on the left page; no picture is on screen that does not belong to the line.
3. 28.5, 29.5, 30.5, 32.5: "Because they knew a horror was coming" / "and they were peasants" are readable at every step: dark ink before the switch, cream after, never grey on grey.
4. 36.5: black frame, Bevin's gold frame and "Bevin" nameplate front and centre with a white flash starting; "That horror was you" fading out.
5. 38.3 and 39.9: "You" and "YOU" sit clearly below the "Bevin" nameplate, not over it.
6. 44.5: Bevin's frame in the centre on a plain dark background, "DARKNESS!" slammed along the bottom, the `Darkness` picture overlapping the frame's left edge.
7. 48 and 55: "MURDER!" with `Murder` (no magnifier icon) on the right side, and a no-picture word with the frame slightly enlarged.
8. 60.8: "CABBAGES!" with the `cabbages` picture.

Fix anything that fails in `film.html` (and re-run Step 2) before continuing.

- [ ] **Step 4: Render and verify**

Run in the background (it takes about ten minutes): `cd tools/bevinbday-film && node render.mjs`
Expected final line: `…/out/film.mp4: ok`.

Run: `cd tools/bevinbday-film && node render.mjs --verify out/film.mp4 && ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,pix_fmt,r_frame_rate -of default=nw=1 out/film.mp4`
Expected: `out/film.mp4: ok`, then `h264`, `1920`, `1080`, `yuv420p`, `30/1`, `aac`, and a duration of 70.87 ± 0.1. Record the real values in the task report.

- [ ] **Step 5: Run everything and commit**

Run: `make test-js && git status --short`
Expected: tests pass; `git status` shows only `package-lock.json` (and `film.html` if Step 2 or 3 changed it): nothing under `art/`, `out/` or `node_modules/`.

```bash
git add tools/bevinbday-film/package-lock.json tools/bevinbday-film/film.html
git commit -m "chore(bevinbday): film lockfile and render-time fixes"
```

(If `film.html` is unchanged, `git add` skips it; commit just the lockfile.)


---

### Task 13: Media script

**Files:**
- Create: `scripts/bevinbday-media.sh`, `tests/test_bevinbday_media.py`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: bucket layout from Global Constraints; the roster names; the rendered film from Task 12 (`tools/bevinbday-film/out/film.mp4`).
- Produces: `scripts/bevinbday-media.sh <source-dir> <out-dir> [film.mp4]` writes `film.mp4` (copied as rendered, from the third argument or `tools/bevinbday-film/out/film.mp4`), `hornpipe.mp3`, `members/<Name>.jpg` and `members/<Name>Note.mp3` into `<out-dir>`, and prints one `greeting: <Name>`, `no greeting yet: <Name>` or `replays the film: <Name>` line per member. Source files are found without regard to capitalisation (`amandaNote.mp3`) and, for greetings, with any of `.mp3`, `.wav`, `.m4a`; photos with `.jpg`, `.jpeg` or `.png`. Exit 1 if the film, `SailorHornpipeF.mp3` or any member photo is missing. There is no placeholder film.

- [ ] **Step 1: Write the failing test**

Create `tests/test_bevinbday_media.py`:

```python
"""Runs scripts/bevinbday-media.sh on synthetic input. Needs ffmpeg, which the
Jenkins test image does not have, so those tests skip there and run locally."""

import shutil
import subprocess
from pathlib import Path

import pytest

from app import bevinbday

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "bevinbday-media.sh"
NAMES = [m["name"] for m in bevinbday.MEMBERS]


def _ff(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def _tone(path, seconds=1):
    _ff("-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}", str(path))


def _picture(path, size="1600x1200"):
    _ff("-f", "lavfi", "-i", f"color=c=red:s={size}", "-frames:v", "1", str(path))


def _probe(path, entry):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", entry, "-of", "csv=p=0", str(path)],
        check=True,
        capture_output=True,
        text=True,
    )
    return out.stdout.strip()


@pytest.fixture
def src(tmp_path):
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg not installed")
    d = tmp_path / "src"
    d.mkdir()
    _tone(d / "SailorHornpipeF.mp3")
    for i, name in enumerate(NAMES):
        _picture(d / f"{name}.{'png' if i % 2 else 'jpg'}")
    _tone(d / "JeslynNote.mp3")
    _tone(d / "CurtisNote.m4a")
    _tone(d / "amandaNote.mp3")  # lower-case "a", as in the real source folder
    _tone(d / "MarkNote.WAV")
    _picture(d / "Bevin.png")
    return d


@pytest.fixture
def film(tmp_path):
    f = tmp_path / "rendered" / "film.mp4"
    f.parent.mkdir()
    f.write_bytes(b"rendered film bytes")
    return f


def _run(src, out, film):
    cmd = ["bash", str(SCRIPT), str(src), str(out), str(film)]
    return subprocess.run(cmd, capture_output=True, text=True)


def test_script_roster_matches_the_app_roster():
    text = SCRIPT.read_text()
    line = next(x for x in text.splitlines() if x.startswith("MEMBERS=("))
    assert line[len("MEMBERS=(") : -1].split() == NAMES
    replay = [m["name"] for m in bevinbday.MEMBERS if m.get("action") == "replay"]
    assert replay == ["Chris"]
    assert "REPLAY=Chris" in text


def test_builds_the_bucket_layout(src, film, tmp_path):
    out = tmp_path / "out"
    r = _run(src, out, film)
    assert r.returncode == 0, r.stderr
    assert (out / "film.mp4").read_bytes() == b"rendered film bytes"
    assert (out / "hornpipe.mp3").is_file()
    for name in NAMES:
        assert (out / "members" / f"{name}.jpg").is_file(), name
    notes = sorted(p.name for p in (out / "members").glob("*Note.mp3"))
    assert notes == ["AmandaNote.mp3", "CurtisNote.mp3", "JeslynNote.mp3", "MarkNote.mp3"]
    assert not list(out.rglob("Bevin*"))
    assert "greeting: Mark" in r.stdout
    assert "greeting: Amanda" in r.stdout
    assert "greeting: Curtis" in r.stdout
    assert "no greeting yet: Keith" in r.stdout
    assert "replays the film: Chris" in r.stdout


def test_every_roster_greeting_is_produced_under_its_exact_name(src, film, tmp_path):
    out = tmp_path / "out"
    assert _run(src, out, film).returncode == 0
    wanted = {m["greeting"] for m in bevinbday.MEMBERS if m.get("greeting")}
    assert wanted == {"JeslynNote.mp3", "AmandaNote.mp3", "CurtisNote.mp3"}
    for name in wanted:
        assert (out / "members" / name).is_file(), name


def test_m4a_and_wav_greetings_come_out_as_mp3(src, film, tmp_path):
    out = tmp_path / "out"
    assert _run(src, out, film).returncode == 0
    for name in ("CurtisNote.mp3", "MarkNote.mp3", "AmandaNote.mp3"):
        assert _probe(out / "members" / name, "stream=codec_name") == "mp3", name


def test_photo_names_are_matched_without_regard_to_case(src, film, tmp_path):
    (src / "Keith.jpg").rename(src / "KEITH.JPG")
    out = tmp_path / "out"
    assert _run(src, out, film).returncode == 0
    assert (out / "members" / "Keith.jpg").is_file()


def test_photos_are_shrunk(src, film, tmp_path):
    out = tmp_path / "out"
    assert _run(src, out, film).returncode == 0
    w, h = _probe(out / "members" / "Chris.jpg", "stream=width,height").split(",")
    assert max(int(w), int(h)) == 800


def test_missing_photo_fails_and_names_the_member(src, film, tmp_path):
    next(src.glob("Curtis.*")).unlink()
    r = _run(src, tmp_path / "out", film)
    assert r.returncode == 1
    assert "Curtis" in r.stderr


def test_missing_hornpipe_fails(src, film, tmp_path):
    (src / "SailorHornpipeF.mp3").unlink()
    r = _run(src, tmp_path / "out", film)
    assert r.returncode == 1
    assert "SailorHornpipeF.mp3" in r.stderr


def test_missing_film_fails_and_there_is_no_placeholder(src, tmp_path):
    out = tmp_path / "out"
    r = _run(src, out, tmp_path / "nope" / "film.mp4")
    assert r.returncode == 1
    assert "film.mp4" in r.stderr
    assert not (out / "film.mp4").exists()
```

- [ ] **Step 2: Run to verify failure**

Run: `.venv/bin/pytest tests/test_bevinbday_media.py -q`
Expected: every test fails (the script does not exist; bash exits 127; the roster test fails opening the file).

- [ ] **Step 3: Implement the script**

Create `scripts/bevinbday-media.sh`:

```bash
#!/usr/bin/env bash
# Turns the Metal Birthday source folder and the rendered film into an
# upload-ready folder for the /bevinbday page. Never modifies the source.
# See docs/runbook-bevinbday.md.
#
#   scripts/bevinbday-media.sh <source-dir> <out-dir> [film.mp4]
#
# <out-dir> mirrors the bucket prefix: film.mp4, hornpipe.mp3,
# members/<Name>.jpg, members/<Name>Note.mp3. The film defaults to the render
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
done

echo "done: $OUT"
```

Run: `chmod +x scripts/bevinbday-media.sh`

Append to `.gitignore`:

```
# /bevinbday local media (built by scripts/bevinbday-media.sh; never committed)
app/static/bevinbday-dev/
```

- [ ] **Step 4: Run to verify pass**

Run: `.venv/bin/pytest tests/test_bevinbday_media.py -q && .venv/bin/ruff check app tests scripts && .venv/bin/black --check tests/test_bevinbday_media.py`
Expected: 9 pass (the roster test also passes without ffmpeg; the rest skip without it). If black reports the file, run `.venv/bin/black tests/test_bevinbday_media.py` (a file this branch created).

- [ ] **Step 5: Commit**

```bash
git add scripts/bevinbday-media.sh tests/test_bevinbday_media.py .gitignore
git commit -m "feat(bevinbday): media prep script with case-insensitive source lookup"
```

---

### Task 14: Runbook, the real-browser check, and the operator hand-off

**Files:**
- Create: `docs/runbook-bevinbday.md`

**Interfaces:**
- Consumes: everything above. Produces the operator procedure; nothing in it is executed by an agent.

- [ ] **Step 1: Write the runbook**

Create `docs/runbook-bevinbday.md`:

````markdown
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

## 4. Check it locally

**RUN ON: YOUR WINDOWS DESKTOP (WSL)**

```bash
cd ~/projects/gb-website && BEVINBDAY_ASSETS_URL=/static/bevinbday-dev/ .venv/bin/flask --app app run --port 5000
```

Open `http://localhost:5000/bevinbday`. (Run `.venv/bin/flask --app app db upgrade` once first if `grogblossoms.db` does not exist. `make dev` also works but runs `sync-design`, which needs the mm-sporekles checkout.)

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
````

- [ ] **Step 2: Build real media and check the page in a browser**

Needs Task 12's `tools/bevinbday-film/out/film.mp4`. Run runbook step 3 (build the upload folder) and then:

Run: `BEVINBDAY_ASSETS_URL=/static/bevinbday-dev/ .venv/bin/flask --app app run --port 5000` (run `.venv/bin/flask --app app db upgrade` once first if `grogblossoms.db` does not exist).

Open `http://localhost:5000/bevinbday` in Chrome and verify each line. Record pass/fail for each in the task report:

1. Dedication: dark page in a thin gold border; "To Bevin," and "From the Grog Blossoms" on two lines in Almendra (cream and gold); one round red play button with a gold rim; nothing else.
2. Play starts the real film with sound; native controls work.
3. Seek the film to its last seconds: when it ends, the manuscript page fades in and the hornpipe starts without a click.
4. The page looks like the approved preview: parchment, blue/gold ruled border, gold corner bosses, vines with red berries; the title has a gold H on a blue square and "Bevin!" in red; the title never touches the vines or balloons.
5. Letters hop slightly (about 8 px) and stay easy to read; balloons are flat with an ink outline in red, blue, gold and green, never more than five, rising and swaying behind the medallions; fireworks are small eight-stroke starbursts that grow and fade in about a second, with no glow; neither blocks a click.
6. Seven medallions in the order Jeslyn, Mark, Keith, Chris, Melissa, Amanda, Curtis, names in small capitals, photos warm-tinted. Chris is in the centre and larger with a circular-arrow badge; Jeslyn, Amanda and Curtis have a red play badge; Mark, Keith and Melissa are faded with no badge and do not react to a click.
7. Click Jeslyn's photo: her greeting plays, the hornpipe drops to a barely audible level and returns when she finishes. Click Amanda's badge (not the photo): same. Click Curtis (an `.m4a` converted to MP3): same. Clicking another medallion mid-greeting cuts the first and starts the new one; clicking the speaking one restarts it with one voice. The speaking medallion glows gold.
8. Bottom left, small italic: "Click a face to hear their greeting · Click Chris to play the music video again". Bottom right: only "Mute music"; it silences the hornpipe and flips to "Unmute music". There is no "Watch again" anywhere.
9. Clicking Chris stops the music and any greeting and plays the film again from the start, including while Jeslyn is speaking; when it ends, the page and music return.
10. In DevTools → Network, block `film.mp4` and reload: Play returns to the dedication with "Couldn't load the film. Try again." and "Skip to the party" opens the scene with music. Block `CurtisNote.mp3` and click Curtis: his medallion dims and the music does not stay ducked.
11. In DevTools → Rendering, emulate `prefers-reduced-motion: reduce` and reload: title is static, no balloons or fireworks, music and greetings still work.
12. Switch to another tab for ten seconds and back: animation paused meanwhile and does not jump; the music kept playing.
13. At a 390 px wide viewport the medallions wrap, the page scrolls, and nothing overflows sideways.
14. Tab through the page: every button shows a focus ring and Enter/Space activates it.

Fix anything that fails in the file that owns it, re-run `.venv/bin/pytest -q && make test-js`, and repeat the failed check.

- [ ] **Step 3: Run everything and commit**

Run: `.venv/bin/pytest -q && make test-js && .venv/bin/ruff check app tests scripts && .venv/bin/black --check app/bevinbday.py tests/test_bevinbday.py tests/test_bevinbday_media.py && git status --short`
Expected: all pass; `git status` shows only `docs/runbook-bevinbday.md` (nothing under `app/static/bevinbday-dev/`, `tools/bevinbday-film/art/`, `out/` or `node_modules/`).

```bash
git add docs/runbook-bevinbday.md
git commit -m "docs(bevinbday): film and media runbook"
```

- [ ] **Step 4: Hand the operator steps to Chris**

Do not run them. Report that the branch is ready and that going live needs, in order: Chris's watch-through of `tools/bevinbday-film/out/film.mp4` (runbook step 2), merge to `main` (Jenkins deploys; the page stays 404), runbook step 5 (upload to the CDN bucket), runbook step 6 (switch on in Mycelium's env), then the three-browser check from the spec's manual test list on the live URL.
