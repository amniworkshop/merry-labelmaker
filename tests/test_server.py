import io
import json
import pathlib

import pytest

import paths
import server


@pytest.fixture
def client():
    server.app.config["TESTING"] = True
    server.state["data"] = None
    server.state["source"] = None
    server.state["fetch"] = None
    for old in paths.DATA.glob("address_list.*"):
        old.unlink()
    if paths.SETTINGS_FILE.exists():
        paths.SETTINGS_FILE.unlink()
    return server.app.test_client()


def test_index_and_state(client):
    home = client.get("/")
    assert home.status_code == 200
    assert b"Merry Labelmaker" in home.data
    state = client.get("/api/state").get_json()
    assert "avery-5160" in json.dumps(state["labels"])
    assert state["data"] is None


def test_sample_list_loads(client):
    res = client.post("/api/sample", json={})
    assert res.status_code == 200
    people = res.get_json()["data"]["people"]
    assert any(p["fields"]["Informal Name"] == "Santa Claus" for p in people)
    assert (paths.DATA / "address_list.csv").exists()


def test_upload_rejects_unknown_types(client):
    res = client.post("/api/upload", data={"file": (io.BytesIO(b"hello"), "notes.txt")})
    assert res.status_code == 400


def test_upload_csv(client):
    raw = b"Name,Address,City,State,Zip\nAda Lovelace,1 Engine Way,London,OH,43001\n"
    res = client.post("/api/upload", data={"file": (io.BytesIO(raw), "cards.csv")})
    assert res.status_code == 200
    assert res.get_json()["data"]["people"][0]["fields"]["Name"] == "Ada Lovelace"


def test_settings_ignore_unknown_keys(client):
    res = client.post("/api/settings", json={"theme": "frosty", "not_a_real_setting": "nope"})
    assert res.status_code == 200
    saved = json.loads(paths.SETTINGS_FILE.read_text("utf-8"))
    assert saved["theme"] == "frosty"
    assert "not_a_real_setting" not in saved


def test_fetch_rejects_non_sheet_links(client):
    res = client.post("/api/fetch_sheet", json={"url": "https://example.com/not-a-sheet"})
    assert res.status_code == 400


def test_sheet_ids_reads_id_and_gid():
    sid, gid = server.sheet_ids("https://docs.google.com/spreadsheets/d/abc_123/edit?gid=99#gid=99")
    assert sid == "abc_123"
    assert gid == "99"


def test_new_csv_downloads_ignores_files_that_were_already_there(tmp_path):
    old = tmp_path / "already.csv"
    old.write_text("Name,Address\nOld,1 St\n", encoding="utf-8")
    before = server.csv_snapshot(tmp_path)
    fresh = tmp_path / "sheet.csv"
    fresh.write_text("Name,Address\nSanta,1 Candy Cane Lane\n", encoding="utf-8")
    found = server.new_csv_downloads(tmp_path, since=0, before=before)
    assert [p.name for p in found] == ["sheet.csv"]


def test_foreign_origin_is_blocked(client):
    server.app.config["TESTING"] = False
    try:
        res = client.post(
            "/api/settings",
            json={"theme": "classic"},
            headers={"Origin": "https://evil.example", "Host": "127.0.0.1:8765"},
        )
        assert res.status_code == 403
    finally:
        server.app.config["TESTING"] = True


def test_preview_and_generate(client, monkeypatch):
    client.post("/api/sample", json={})
    preview = client.post("/api/preview", json={"settings": {"filter_column": "", "filter_mode": "all"}, "page": 0, "dpi": 40})
    assert preview.status_code == 200
    body = preview.get_json()
    assert body["image"].startswith("data:image/png;base64,")
    assert body["count"] >= 1

    opened = []
    monkeypatch.setattr(server.os, "startfile", lambda path: opened.append(path), raising=False)
    made = client.post("/api/generate", json={"settings": {"filter_column": "", "filter_mode": "all"}, "open": True})
    assert made.status_code == 200
    pdf = pathlib.Path(made.get_json()["path"])
    assert pdf.exists()
    assert pdf.read_bytes().startswith(b"%PDF")
    assert opened
