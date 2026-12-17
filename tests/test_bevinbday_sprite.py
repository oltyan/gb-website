"""Runs scripts/bevinbday-sprite.sh on a generated GIF. Needs ffmpeg, which the
Jenkins test image does not have, so these tests skip there and run locally."""

import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "bevinbday-sprite.sh"

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


@pytest.fixture
def gif(tmp_path):
    """Ten frames, 200x100, 80 ms each."""
    path = tmp_path / "in.gif"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
         "testsrc=size=200x100:rate=12.5:duration=0.8", str(path)],
        check=True,
    )  # fmt: skip
    return path


def _run(*args):
    return subprocess.run(["bash", str(SCRIPT), *map(str, args)], capture_output=True, text=True)


def _size(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
        check=True,
        capture_output=True,
        text=True,
    )
    return tuple(int(n) for n in out.stdout.strip().split(","))


def test_strip_holds_the_kept_frames_side_by_side(gif, tmp_path):
    out = tmp_path / "members" / "Swing.jpg"
    r = _run(gif, out, 4, 60, 20, 10)
    assert r.returncode == 0, r.stderr
    assert _size(out) == (7 * 60, 60)  # frames 4-10
    assert "frames: 7" in r.stdout
    assert "delays_ms: [80, 80, 80, 80, 80, 80, 80]" in r.stdout


def test_first_frame_one_keeps_every_frame(gif, tmp_path):
    out = tmp_path / "all.jpg"
    r = _run(gif, out, 1, 50, 0, 0)
    assert r.returncode == 0, r.stderr
    assert _size(out) == (10 * 50, 50)


def test_the_gif_is_left_alone(gif, tmp_path):
    before = gif.read_bytes()
    assert _run(gif, tmp_path / "s.jpg", 2, 50, 0, 0).returncode == 0
    assert gif.read_bytes() == before


@pytest.mark.parametrize(
    "args",
    [(11, 50, 0, 0), (0, 50, 0, 0), ("x", 50, 0, 0), (1, 0, 0, 0), (1, 50, -1, 0)],
)
def test_bad_arguments_fail_without_writing(gif, tmp_path, args):
    out = tmp_path / "s.jpg"
    r = _run(gif, out, *args)
    assert r.returncode != 0
    assert not out.exists()


def test_missing_gif_fails(tmp_path):
    r = _run(tmp_path / "nope.gif", tmp_path / "s.jpg", 1, 50, 0, 0)
    assert r.returncode == 1
    assert "nope.gif" in r.stderr
