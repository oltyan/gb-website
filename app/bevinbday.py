"""Roster for the unlisted /bevinbday page.

Plain data plus a loader. File names follow the source folder's convention
(`<Name>.jpg`, `<Name>Note.mp3`) and live under `members/` in the assets
folder. File names are case-sensitive: names here must match the uploaded
files exactly. `greeting` is None until that member's recording is uploaded.
An entry with `"action": "replay"` has no greeting: its tile replays the film.
"""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import quote

MEMBERS: list[dict] = [
    {"name": "Jeslyn", "photo": "Jeslyn.jpg", "greeting": "JeslynNote.mp3"},
    {"name": "Mark", "photo": "Mark.jpg", "greeting": "MarkNote.mp3"},
    {"name": "Keith", "photo": "Keith.jpg", "greeting": None},
    {"name": "Chris", "photo": "Chris.jpg", "action": "replay"},
    {"name": "Melissa", "photo": "Melissa.jpg", "greeting": None},
    {"name": "Amanda", "photo": "Amanda.jpg", "greeting": "AmandaNote.mp3"},
    {"name": "Curtis", "photo": "Curtis.jpg", "greeting": "CurtisNote.mp3"},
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
        name = entry.get("name")
        raise ValueError(f"bevinbday member {name!r}: {field} must be a bare file name")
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
            raise ValueError(
                f"bevinbday member {name!r}: an action and a greeting cannot be combined"
            )
        out.append(
            Member(
                name=name,
                photo_url=asset_url(base_url, f"members/{photo}"),
                greeting_url=asset_url(base_url, f"members/{greeting}") if greeting else None,
                replays_film=action == "replay",
            )
        )
    return out
