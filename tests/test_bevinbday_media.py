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
    # One second of silence, two of tone, one of silence.
    _ff(
        "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
        "-af", "adelay=1000:all=1,apad=pad_dur=1",
        str(d / "MelissaSound.wav"),
    )  # fmt: skip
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
    assert wanted == {"JeslynNote.mp3", "MarkNote.mp3", "AmandaNote.mp3", "CurtisNote.mp3"}
    for name in wanted:
        assert (out / "members" / name).is_file(), name


def test_m4a_and_wav_greetings_come_out_as_mp3(src, film, tmp_path):
    out = tmp_path / "out"
    assert _run(src, out, film).returncode == 0
    for name in ("CurtisNote.mp3", "MarkNote.mp3", "AmandaNote.mp3"):
        assert _probe(out / "members" / name, "stream=codec_name") == "mp3", name


def test_a_members_sound_is_trimmed_of_silence_at_both_ends(src, film, tmp_path):
    out = tmp_path / "out"
    r = _run(src, out, film)
    assert r.returncode == 0, r.stderr
    assert "sound: Melissa" in r.stdout
    sound = out / "members" / "MelissaSound.mp3"
    assert _probe(sound, "stream=codec_name") == "mp3"
    assert 1.8 < float(_probe(sound, "format=duration")) < 2.3
    assert [p.name for p in (out / "members").glob("*Sound.mp3")] == ["MelissaSound.mp3"]
    wanted = {m["says"]["sound"] for m in bevinbday.MEMBERS if m.get("says", {}).get("sound")}
    assert wanted == {"MelissaSound.mp3"}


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
