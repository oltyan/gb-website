"""Roster for the unlisted /bevinbday page.

Plain data plus a loader. File names follow the source folder's convention
(`<Name>.jpg`, `<Name>Note.mp3`) and live under `members/` in the assets
folder. File names are case-sensitive: names here must match the uploaded
files exactly. `greeting` is None until that member's recording is uploaded.
An entry with `"action": "replay"` has no greeting: its tile replays the film.

Optional extras:
- `"animation": {"file", "delays_ms", "voice_frame"}`: a horizontal sprite strip
  (one square frame per delay, made by scripts/bevinbday-sprite.sh) shown in
  the medallion when the tile is clicked. The greeting starts when the strip
  reaches `voice_frame` (counted from 0). Needs a greeting.
- `"greeting_rev": N`: adds `?v=N` to the greeting's address, so browsers
  holding an old answer for it (a "not found" from before the upload, or a
  replaced recording) fetch it afresh. Raise it whenever that is needed.
- `"bubble": "text"`: a speech bubble that pops up beside the portrait now and
  then.
- `"says": {"lines": [...], "sound": "<Name>Sound.mp3"}`: a written message in
  place of a recording. The tile gets a speech-bubble badge; a click plays the
  sound (optional) and pops the lines up above the portrait one under the
  other. Cannot be combined with a greeting or an action.

A member with no greeting, no message and no action has a plain portrait: full colour, no
play badge, nothing to click.
"""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import quote

MEMBERS: list[dict] = [
    {
        "name": "Jeslyn",
        "photo": "Jeslyn.jpg",
        "greeting": "JeslynNote.mp3",
        "bubble": "Be sure to like and subscribe to my OnlyFlams!",
    },
    {
        "name": "Mark",
        "photo": "Mark.jpg",
        "greeting": "MarkNote.mp3",
        # 2: went live before the file was uploaded, so browsers cached "not
        # found". 3: silence trimmed from both ends of the recording.
        "greeting_rev": 3,
        # linkSwing.gif frames 8-23; the voice starts on its frame 12.
        "animation": {"file": "MarkSwing.jpg", "delays_ms": [100] * 16, "voice_frame": 4},
    },
    # No recording: the bubble is his greeting.
    {"name": "Keith", "photo": "Keith.jpg", "greeting": None, "bubble": "Happy Birthday!"},
    {"name": "Chris", "photo": "Chris.jpg", "action": "replay"},
    {
        "name": "Melissa",
        "photo": "Melissa.jpg",
        "greeting": None,
        "says": {
            "lines": ["Happy Level Up Day!", "Stay beautiful, you awesome Grog Blossom!"],
            "sound": "MelissaSound.mp3",
        },
    },
    {"name": "Amanda", "photo": "Amanda.jpg", "greeting": "AmandaNote.mp3"},
    {"name": "Curtis", "photo": "Curtis.jpg", "greeting": "CurtisNote.mp3"},
]


@dataclass(frozen=True)
class Animation:
    url: str
    delays_ms: tuple[int, ...]
    voice_frame: int


@dataclass(frozen=True)
class Member:
    name: str
    photo_url: str
    greeting_url: str | None
    replays_film: bool = False
    animation: Animation | None = None
    bubble: str | None = None
    says: tuple[str, ...] = ()
    says_sound_url: str | None = None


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
        name = entry.get("name")
        raise ValueError(f"bevinbday member {name!r}: {field} must be a bare file name")
    return value


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _animation(entry: dict, base_url: str, has_greeting: bool) -> Animation | None:
    raw = entry.get("animation")
    if raw is None:
        return None
    name = entry.get("name")
    if not isinstance(raw, dict):
        raise ValueError(f"bevinbday member {name!r}: animation must be a mapping")
    if not has_greeting:
        raise ValueError(f"bevinbday member {name!r}: an animation needs a greeting")
    file = _file_name({"name": name, "animation file": raw.get("file")}, "animation file")
    delays = raw.get("delays_ms")
    if not isinstance(delays, list) or not delays or not all(_is_int(d) and d > 0 for d in delays):
        raise ValueError(f"bevinbday member {name!r}: delays_ms must be positive whole numbers")
    voice = raw.get("voice_frame")
    if not _is_int(voice) or not 0 <= voice < len(delays):
        raise ValueError(f"bevinbday member {name!r}: voice_frame must be a frame of the strip")
    return Animation(
        url=asset_url(base_url, f"members/{file}"), delays_ms=tuple(delays), voice_frame=voice
    )


def _says(entry: dict, base_url: str, exclusive: bool) -> tuple[tuple[str, ...], str | None]:
    raw = entry.get("says")
    if raw is None:
        return (), None
    name = entry.get("name")
    if not isinstance(raw, dict):
        raise ValueError(f"bevinbday member {name!r}: says must be a mapping")
    if not exclusive:
        raise ValueError(
            f"bevinbday member {name!r}: says cannot be combined with a greeting or an action"
        )
    lines = raw.get("lines")
    if (
        not isinstance(lines, list)
        or not lines
        or not all(isinstance(x, str) and x.strip() for x in lines)
    ):
        raise ValueError(f"bevinbday member {name!r}: says lines must be text")
    sound = raw.get("sound")
    sound_url = None
    if sound is not None:
        file = _file_name({"name": name, "says sound": sound}, "says sound")
        sound_url = asset_url(base_url, f"members/{file}")
    return tuple(lines), sound_url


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
            raise ValueError(
                f"bevinbday member {name!r}: an action and a greeting cannot be combined"
            )
        rev = entry.get("greeting_rev")
        if rev is not None and (not _is_int(rev) or rev < 1 or not greeting):
            raise ValueError(
                f"bevinbday member {name!r}: greeting_rev must be a whole number on a greeting"
            )
        greeting_url = asset_url(base_url, f"members/{greeting}") if greeting else None
        if rev is not None:
            greeting_url = f"{greeting_url}?v={rev}"
        bubble = entry.get("bubble")
        if bubble is not None and (not isinstance(bubble, str) or not bubble.strip()):
            raise ValueError(f"bevinbday member {name!r}: bubble must be text")
        says, says_sound_url = _says(entry, base_url, exclusive=not greeting and not action)
        out.append(
            Member(
                name=name,
                photo_url=asset_url(base_url, f"members/{photo}"),
                greeting_url=greeting_url,
                replays_film=action == "replay",
                animation=_animation(entry, base_url, bool(greeting)),
                bubble=bubble,
                says=says,
                says_sound_url=says_sound_url,
            )
        )
    return out
