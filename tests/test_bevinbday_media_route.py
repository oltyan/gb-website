"""The /bevinbday/media/ route: the page's media served from a local folder."""

import pytest

FILM = bytes(range(256)) * 8  # 2048 bytes, stands in for the film


@pytest.fixture
def media(app, tmp_path):
    (tmp_path / "members").mkdir()
    (tmp_path / "film.mp4").write_bytes(FILM)
    (tmp_path / "hornpipe.mp3").write_bytes(b"tune")
    (tmp_path / "members" / "Chris.jpg").write_bytes(b"photo")
    (tmp_path.parent / "secret.txt").write_text("keep out")
    app.config["BEVINBDAY_MEDIA_DIR"] = str(tmp_path)
    app.config["BEVINBDAY_ASSETS_URL"] = "/bevinbday/media/"
    return tmp_path


def test_media_dir_defaults_to_the_data_volume(app):
    assert app.config["BEVINBDAY_MEDIA_DIR"] == "/data/bevinbday"


def test_media_is_404_while_the_page_is_off(client, app, media):
    app.config["BEVINBDAY_ASSETS_URL"] = ""
    assert client.get("/bevinbday/media/film.mp4").status_code == 404
    app.config["BEVINBDAY_ASSETS_URL"] = "   "
    assert client.get("/bevinbday/media/film.mp4").status_code == 404


def test_media_serves_the_film(client, media):
    r = client.get("/bevinbday/media/film.mp4")
    assert r.status_code == 200
    assert r.data == FILM
    assert r.headers["Content-Type"] == "video/mp4"
    assert r.headers["Accept-Ranges"] == "bytes"


def test_media_answers_range_requests(client, media):
    r = client.get("/bevinbday/media/film.mp4", headers={"Range": "bytes=100-199"})
    assert r.status_code == 206
    assert r.data == FILM[100:200]
    assert r.headers["Content-Range"] == f"bytes 100-199/{len(FILM)}"


def test_media_serves_audio_and_member_files(client, media):
    tune = client.get("/bevinbday/media/hornpipe.mp3")
    assert tune.status_code == 200
    assert tune.headers["Content-Type"] == "audio/mpeg"
    photo = client.get("/bevinbday/media/members/Chris.jpg")
    assert photo.status_code == 200
    assert photo.data == b"photo"
    assert photo.headers["Content-Type"] == "image/jpeg"


def test_media_is_unlisted_and_cacheable(client, media):
    r = client.get("/bevinbday/media/film.mp4")
    assert r.headers["X-Robots-Tag"] == "noindex, nofollow"
    assert r.headers["Cache-Control"] == "public, max-age=300"


def test_missing_media_is_404(client, media):
    assert client.get("/bevinbday/media/nope.mp4").status_code == 404
    assert client.get("/bevinbday/media/members/Nobody.jpg").status_code == 404
    assert client.get("/bevinbday/media/members").status_code == 404


def test_missing_media_folder_is_404(client, app, media):
    app.config["BEVINBDAY_MEDIA_DIR"] = str(media / "not-there")
    assert client.get("/bevinbday/media/film.mp4").status_code == 404


@pytest.mark.parametrize(
    "path",
    ["../secret.txt", "members/../../secret.txt", "%2e%2e/secret.txt", "..%2fsecret.txt"],
)
def test_media_cannot_escape_its_folder(client, media, path):
    r = client.get("/bevinbday/media/" + path)
    assert r.status_code == 404
    assert b"keep out" not in r.data


def test_page_points_at_the_local_media(client, media):
    body = client.get("/bevinbday").data.decode()
    assert 'src="/bevinbday/media/film.mp4"' in body
    assert 'data-hornpipe="/bevinbday/media/hornpipe.mp3"' in body
    assert 'src="/bevinbday/media/members/Chris.jpg"' in body
