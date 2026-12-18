import json
import re
from pathlib import Path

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
    with_greeting = {m.name: m.greeting_url for m in members if m.greeting_url}
    assert with_greeting == {
        "Jeslyn": BASE + "members/JeslynNote.mp3",
        "Mark": BASE + "members/MarkNote.mp3?v=3",
        "Amanda": BASE + "members/AmandaNote.mp3",
        "Curtis": BASE + "members/CurtisNote.mp3",
    }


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
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "bubble": ""},
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "greeting_rev": 0},
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "greeting_rev": "2"},
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "greeting_rev": True},
        {"name": "A", "photo": "A.jpg", "greeting_rev": 2},
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "bubble": 3},
        {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "animation": "A.jpg"},
        {
            "name": "A",
            "photo": "A.jpg",
            "animation": dict(file="S.jpg", delays_ms=[100], voice_frame=0),
        },
        *[
            {"name": "A", "photo": "A.jpg", "greeting": "ANote.mp3", "animation": anim}
            for anim in (
                dict(delays_ms=[100], voice_frame=0),
                dict(file="../S.jpg", delays_ms=[100], voice_frame=0),
                dict(file="S.jpg", delays_ms=[], voice_frame=0),
                dict(file="S.jpg", delays_ms=[100, 0], voice_frame=0),
                dict(file="S.jpg", delays_ms=[100, 1.5], voice_frame=0),
                dict(file="S.jpg", delays_ms="100", voice_frame=0),
                dict(file="S.jpg", delays_ms=[100, 100], voice_frame=2),
                dict(file="S.jpg", delays_ms=[100, 100], voice_frame=-1),
                dict(file="S.jpg", delays_ms=[100, 100], voice_frame=True),
                dict(file="S.jpg", delays_ms=[100, 100]),
            )
        ],
    ],
)
def test_load_members_rejects_bad_entries(entry):
    with pytest.raises(ValueError):
        bevinbday.load_members(BASE, [entry])


def test_load_members_reads_an_animation():
    entry = {
        "name": "A",
        "photo": "A.jpg",
        "greeting": "ANote.mp3",
        "animation": {"file": "A Swing.jpg", "delays_ms": [100, 80, 120], "voice_frame": 1},
    }
    (m,) = bevinbday.load_members(BASE, [entry])
    assert m.animation == bevinbday.Animation(
        url=BASE + "members/A%20Swing.jpg", delays_ms=(100, 80, 120), voice_frame=1
    )


def test_greeting_rev_is_added_to_the_greeting_address_only():
    entry = {"name": "A", "photo": "A.jpg", "greeting": "A Note.mp3", "greeting_rev": 3}
    (m,) = bevinbday.load_members(BASE, [entry])
    assert m.greeting_url == BASE + "members/A%20Note.mp3?v=3"
    assert m.photo_url == BASE + "members/A.jpg"


def test_marks_greeting_has_a_fresh_address():
    members = {m.name: m for m in bevinbday.load_members(BASE)}
    assert members["Mark"].greeting_url == BASE + "members/MarkNote.mp3?v=3"
    for name in ("Jeslyn", "Amanda", "Curtis"):
        assert members[name].greeting_url == BASE + f"members/{name}Note.mp3"


def test_load_members_reads_a_bubble():
    entry = {"name": "A", "photo": "A.jpg", "bubble": "Hello!"}
    (m,) = bevinbday.load_members(BASE, [entry])
    assert m.bubble == "Hello!"


def test_members_have_no_animation_or_bubble_unless_given():
    (m,) = bevinbday.load_members(BASE, [{"name": "A", "photo": "A.jpg"}])
    assert m.animation is None
    assert m.bubble is None


def test_only_mark_swings_and_jeslyn_and_keith_have_bubbles():
    members = {m.name: m for m in bevinbday.load_members(BASE)}
    assert [n for n, m in members.items() if m.animation] == ["Mark"]
    assert [n for n, m in members.items() if m.bubble] == ["Jeslyn", "Keith"]
    assert members["Keith"].bubble == "Happy Birthday!"
    swing = members["Mark"].animation
    assert swing.url == BASE + "members/MarkSwing.jpg"
    assert swing.delays_ms == (100,) * 16  # linkSwing.gif frames 8-23
    assert swing.voice_frame == 4  # the GIF's frame 12
    assert members["Jeslyn"].bubble == "Be sure to like and subscribe to my OnlyFlams!"


def test_asset_url():
    assert bevinbday.asset_url(BASE, "film.mp4") == BASE + "film.mp4"
    assert bevinbday.asset_url(BASE.rstrip("/"), "film.mp4") == BASE + "film.mp4"


def test_config_defaults_to_off(app):
    assert app.config["BEVINBDAY_ASSETS_URL"] == ""


def test_greetings_are_jeslyn_mark_amanda_and_curtis():
    greetings = {m["name"]: m.get("greeting") for m in bevinbday.MEMBERS}
    assert greetings == {
        "Jeslyn": "JeslynNote.mp3",
        "Mark": "MarkNote.mp3",
        "Keith": None,
        "Chris": None,
        "Melissa": None,
        "Amanda": "AmandaNote.mp3",
        "Curtis": "CurtisNote.mp3",
    }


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


def test_roster_shows_four_play_badges_and_one_replay_badge(client, on):
    tiles = _tiles(client.get("/bevinbday").data.decode())
    by_name = {re.search(r"bday-member__name\">([^<]+)<", f).group(1): (o, f) for o, f in tiles}
    badged = sorted(n for n, (_, f) in by_name.items() if "bday-badge--play" in f)
    assert badged == ["Amanda", "Curtis", "Jeslyn", "Mark"]
    for name in badged:
        assert f'data-greeting="{BASE}members/{name}Note.mp3' in by_name[name][0]
    opening, full = by_name["Keith"]
    assert "disabled" in opening
    assert "bday-badge" not in full


def test_marks_tile_carries_the_swing_and_no_other_does(client, on):
    tiles = _tiles(client.get("/bevinbday").data.decode())
    with_anim = [(o, f) for o, f in tiles if "data-anim" in o]
    assert len(with_anim) == 1
    opening, full = with_anim[0]
    assert "Mark</span>" in full
    assert f'data-anim="{BASE}members/MarkSwing.jpg"' in opening
    assert f'data-anim-delays="{",".join(["100"] * 16)}"' in opening
    assert 'data-anim-voice="4"' in opening
    assert f'data-greeting="{BASE}members/MarkNote.mp3?v=3"' in opening
    assert sum("bday-member__anim" in f for _, f in tiles) == 1
    assert re.search(r'<span class="bday-member__anim"[^>]*\bhidden\b', full)


def test_jeslyn_and_keith_carry_bubbles_and_no_other_does(client, on):
    tiles = _tiles(client.get("/bevinbday").data.decode())
    with_bubble = [o for o, _ in tiles if "data-bubble" in o]
    assert len(with_bubble) == 2
    assert 'data-bubble="Be sure to like and subscribe to my OnlyFlams!"' in with_bubble[0]
    assert "Jeslyn" in with_bubble[0]
    assert 'data-bubble="Happy Birthday!"' in with_bubble[1]
    assert "Keith" in with_bubble[1]


def test_load_members_reads_a_written_message():
    entry = {"name": "A", "photo": "A.jpg", "says": {"lines": ["One", "Two"], "sound": "A S.mp3"}}
    (m,) = bevinbday.load_members(BASE, [entry])
    assert m.says == ("One", "Two")
    assert m.says_sound_url == BASE + "members/A%20S.mp3"
    (quiet,) = bevinbday.load_members(BASE, [{**entry, "says": {"lines": ["One"]}}])
    assert quiet.says == ("One",)
    assert quiet.says_sound_url is None


@pytest.mark.parametrize(
    "extra",
    [
        {"says": "Hello"},
        {"says": {"lines": []}},
        {"says": {"lines": ["ok", " "]}},
        {"says": {"lines": ["ok"], "sound": "../x.mp3"}},
        {"says": {"lines": ["ok"]}, "greeting": "ANote.mp3"},
        {"says": {"lines": ["ok"]}, "action": "replay"},
    ],
)
def test_load_members_rejects_a_bad_written_message(extra):
    with pytest.raises(ValueError):
        bevinbday.load_members(BASE, [{"name": "A", "photo": "A.jpg", **extra}])


def test_melissa_has_a_written_message_with_the_level_up_sound():
    members = {m.name: m for m in bevinbday.load_members(BASE)}
    assert [n for n, m in members.items() if m.says] == ["Melissa"]
    assert members["Melissa"].says == (
        "Happy Level Up Day!",
        "Stay beautiful, you awesome Grog Blossom!",
    )
    assert members["Melissa"].says_sound_url == BASE + "members/MelissaSound.mp3"
    assert members["Melissa"].greeting_url is None


def test_melissas_tile_has_a_speech_badge_and_her_message(client, on):
    tiles = _tiles(client.get("/bevinbday").data.decode())
    saying = [(o, f) for o, f in tiles if "data-says=" in o]
    assert len(saying) == 1
    opening, full = saying[0]
    assert "Melissa</span>" in full
    assert "disabled" not in opening
    assert "data-greeting" not in opening
    lines = json.loads(re.search(r"data-says='([^']*)'", opening).group(1))
    assert lines == ["Happy Level Up Day!", "Stay beautiful, you awesome Grog Blossom!"]
    assert f'data-says-sound="{BASE}members/MelissaSound.mp3"' in opening
    assert "bday-badge--says" in full
    assert "bday-badge--play" not in full
    assert sum("bday-badge--says" in f for _, f in tiles) == 1


def test_members_without_a_recording_are_not_faded(client, on):
    # The fade is the .is-silent class, which only main.js adds (failed load).
    html = client.get("/bevinbday").data.decode()
    assert "is-silent" not in html
    assert "bday-member--bubble-only" not in html
    name_of = re.compile(r"bday-member__name\">([^<]+)<")
    by_name = {name_of.search(f).group(1): (o, f) for o, f in _tiles(html)}
    opening, full = by_name["Keith"]
    assert "disabled" in opening
    assert "data-greeting" not in opening
    assert "bday-badge" not in full


def test_stylesheet_fades_only_a_failed_greeting():
    css = (Path(__file__).parent.parent / "app/static/bevinbday/bevinbday.css").read_text()
    assert ".bday-member.is-silent .bday-member__medal::after" in css
    assert ":disabled .bday-member__medal" not in css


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


@pytest.mark.parametrize(
    "name",
    [
        "main.js",
        "bounce.js",
        "balloons.js",
        "fireworks.js",
        "audio.js",
        "sprite.js",
        "bubble.js",
        "bevinbday.css",
    ],
)
def test_static_files_are_served(client, name):
    r = client.get(f"/static/bevinbday/{name}")
    assert r.status_code == 200
    expected = "text/css" if name.endswith(".css") else "javascript"
    assert expected in r.headers["Content-Type"]


def test_main_imports_only_its_sibling_modules(client):
    src = client.get("/static/bevinbday/main.js").data.decode()
    imports = re.findall(r'from\s+"([^"]+)"', src)
    assert sorted(imports) == [
        "./audio.js",
        "./balloons.js",
        "./bounce.js",
        "./bubble.js",
        "./fireworks.js",
        "./says.js",
        "./sprite.js",
    ]


def test_main_has_no_watch_again_control(client):
    src = client.get("/static/bevinbday/main.js").data.decode()
    assert "bday-again" not in src


CREDIT_HORNPIPE = (
    "“Tricky’s Song (The Sailor’s Hornpipe)” by Dan Paladin, "
    "from Castle Crashers © The Behemoth."
)
CREDIT_METAL = (
    "All deathmetal composed by Chris Oltyan, and many vocal chords were harmed "
    "in the making of this music video."
)


def test_credits_follow_the_instruction_line(client, on):
    body = client.get("/bevinbday").data.decode()
    hint = body.index('id="bday-hint"')
    hornpipe = body.index(CREDIT_HORNPIPE)
    metal = body.index(CREDIT_METAL)
    assert hint < hornpipe < metal
    foot = body[body.index('<div class="bday-foot">') : body.index('<div class="bday-controls">')]
    assert 'id="bday-hint"' in foot
    assert foot.count('class="bday-credit"') == 2
