"""Christmas Card Label Maker — local web app server.

Runs on 127.0.0.1 only. Opens itself in an app-style Edge/Chrome window and
shuts down a little while after that window is closed.
"""
import base64
import datetime as dt
import json
import os
import pathlib
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

from flask import Flask, jsonify, request, send_file, send_from_directory

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fonts  # noqa: E402
import labels  # noqa: E402
import render  # noqa: E402
import sheet  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "output"
STATIC = ROOT / "static"
SETTINGS_FILE = DATA / "settings.json"
PORT = 8765
DATA.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)

DEFAULTS = {
    "sheet_url": "",
    "label_id": labels.DEFAULT_ID,
    "custom": {"page": "letter", "cols": 3, "rows": 10, "w": 2.625, "h": 1.0, "gap_x": 0.125, "gap_y": 0.0, "shape": "round"},
    "theme": "classic",
    "name_font": "b:MountainsofChristmas",
    "addr_font": "b:Quicksand",
    "name_ratio": 1.35,
    "max_size": 16,
    "line_spacing": 1.15,
    "align": "center",
    "name_in_color": True,
    "icon": "holly",
    "icon_pos": "left",
    "icon_scale": 1.0,
    "surprise": False,
    "decor": "none",
    "background_tint": False,
    "tagline": "",
    "uppercase": False,
    "start_pos": 0,
    "copies": 1,
    "nudge_x": 0.0,
    "nudge_y": 0.0,
    "print_outlines": False,
    "name_column": "",
    "filter_column": None,  # None = guess (e.g. a "Christmas Card" column)
    "filter_mode": "flagged",
    "sort": "sheet",
    "overrides": {},      # person key -> true/false (manual include / exclude)
    "name_edits": {},     # person key -> custom printed name
    "mode": "recipients",  # or "return"
    "return_address": "The Elf Family\n1 Candy Cane Lane\nNorth Pole, AK 99705",
    "return_count": 0,    # 0 = fill the page(s)
    "sound": True,
    "snow": True,
}

app = Flask(__name__, static_folder=None)
app.json.sort_keys = False
state = {"data": None, "source": None, "fetch": None, "last_ping": time.time(), "pinged": False}
lock = threading.Lock()


# --------------------------------------------------------------------------- settings & data
def load_settings():
    s = dict(DEFAULTS)
    if SETTINGS_FILE.exists():
        try:
            s.update(json.loads(SETTINGS_FILE.read_text("utf-8")))
        except Exception:  # noqa: BLE001
            pass
    return s


def save_settings(s):
    SETTINGS_FILE.write_text(json.dumps(s, indent=2), "utf-8")


def load_cached_sheet():
    for p in sorted(DATA.glob("address_list.*")):
        try:
            state["data"] = sheet.read_file(p.read_bytes(), p.name)
            state["source"] = {"file": p.name, "when": dt.datetime.fromtimestamp(p.stat().st_mtime).strftime("%b %d, %I:%M %p")}
            return
        except Exception as e:  # noqa: BLE001
            print("Could not read cached sheet:", e)


def ingest(data_bytes, filename, origin):
    parsed = sheet.read_file(data_bytes, filename)
    if not parsed["people"]:
        raise ValueError("I couldn't find any rows with names in that file.")
    for old in DATA.glob("address_list.*"):
        old.unlink()
    ext = ".xlsx" if filename.lower().endswith((".xlsx", ".xlsm")) else ".csv"
    (DATA / f"address_list{ext}").write_bytes(data_bytes)
    state["data"] = parsed
    state["source"] = {"file": origin, "when": dt.datetime.now().strftime("%b %d, %I:%M %p")}
    return parsed


def person_key(p, data):
    f = p["fields"]
    parts = [f.get(c, "") for c in data["name_columns"]]
    addr = data["mapping"].get("address")
    return "|".join(parts + [f.get(addr, "") if addr else ""])


def data_payload():
    d = state["data"]
    if not d:
        return None
    people = []
    for p in d["people"]:
        people.append({**p, "key": person_key(p, d)})
    return {**d, "people": people, "source": state["source"]}


# --------------------------------------------------------------------------- building label items
def selected_people(S):
    d = state["data"]
    if not d:
        return []
    fcol = S.get("filter_column") or ""
    mode = S.get("filter_mode", "flagged")
    out = []
    for p in d["people"]:
        key = person_key(p, d)
        if not p["has_address"]:
            continue
        if fcol and mode == "flagged":
            default = sheet.truthy(p["fields"].get(fcol, ""))
        else:
            default = True
        inc = S.get("overrides", {}).get(key, default)
        if inc:
            out.append((p, key))
    return out


def make_items(S, limit=None):
    if S.get("mode") == "return":
        lines = [l.strip() for l in (S.get("return_address") or "").splitlines() if l.strip()]
        name, rest = (lines[0], lines[1:]) if lines else ("", [])
        if S.get("uppercase"):
            rest = [l.upper() for l in rest]
        L = current_label(S)
        per = L["cols"] * L["rows"]
        n = int(S.get("return_count") or 0) or max(per - int(S.get("start_pos", 0)), 1)
        return [(name, rest)] * min(n, 2000)
    d = state["data"]
    if not d:
        return []
    name_col = S.get("name_column") or d["name_columns"][0]
    people = selected_people(S)
    items = []
    for p, key in people:
        name, lines = sheet.address_lines(p, d["mapping"], name_col, upper=S.get("uppercase"))
        name = S.get("name_edits", {}).get(key) or name
        items.append({"name": name, "lines": lines, "zip": p["fields"].get(d["mapping"].get("zip") or "", ""), "section": p["section"]})
    sort = S.get("sort", "sheet")
    if sort == "name":
        items.sort(key=lambda i: _last_name(i["name"]))
    elif sort == "zip":
        items.sort(key=lambda i: i["zip"])
    copies = max(1, min(int(S.get("copies", 1) or 1), 20))
    out = []
    for i in items:
        out += [(i["name"], i["lines"])] * copies
    return out[:limit] if limit else out


def _last_name(n):
    n = re.sub(r"^(the|mr\.?|mrs\.?|ms\.?|dr\.?|miss)\s+", "", n.strip(), flags=re.I)
    n = re.sub(r"\s+(family|household|crew|clan)$", "", n, flags=re.I)
    return (n.split()[-1] if n.split() else n).lower()


def current_label(S):
    return labels.get(S.get("label_id"), S.get("custom"))


# --------------------------------------------------------------------------- routes
@app.get("/")
def index():
    return send_from_directory(STATIC, "index.html")


@app.get("/static/<path:p>")
def static_files(p):
    return send_from_directory(STATIC, p)


@app.get("/font/<key>")
def font_file(key):
    path = fonts.path_for(key)
    if not path:
        return ("", 404)
    return send_file(path, mimetype="font/ttf", max_age=86400)


@app.get("/api/state")
def api_state():
    groups = {}
    for l in labels.LABELS:
        groups.setdefault(l["supplier"], []).append({"id": l["id"], "name": l["name"], "note": l["note"]})
    return jsonify({
        "settings": load_settings(),
        "labels": groups,
        "fonts": fonts.load(),
        "themes": {k: v for k, v in render.THEMES.items()},
        "icons": {k: v[0] for k, v in render.ICONS.items()},
        "decor": render.DECOR,
        "data": data_payload(),
    })


@app.post("/api/settings")
def api_settings():
    s = load_settings()
    s.update(request.json or {})
    save_settings(s)
    return jsonify(ok=True)


@app.post("/api/upload")
def api_upload():
    f = request.files.get("file")
    if not f:
        return jsonify(error="No file"), 400
    try:
        ingest(f.read(), f.filename, f.filename)
    except Exception as e:  # noqa: BLE001
        return jsonify(error=str(e)), 400
    return jsonify(data=data_payload())


def downloads_dir():
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders") as k:
            return pathlib.Path(winreg.QueryValueEx(k, "{374DE290-123F-4565-9164-39C4925E467B}")[0])
    except Exception:  # noqa: BLE001
        return pathlib.Path.home() / "Downloads"


def sheet_ids(url):
    m = re.search(r"/spreadsheets/d/([a-zA-Z0-9-_]+)", url or "")
    if not m:
        return None, None
    g = re.search(r"[#&?]gid=(\d+)", url)
    return m.group(1), g.group(1) if g else None


@app.post("/api/fetch_sheet")
def api_fetch_sheet():
    url = (request.json or {}).get("url", "").strip()
    sid, gid = sheet_ids(url)
    if not sid:
        return jsonify(error="That doesn't look like a Google Sheets link. Copy it from your browser's address bar."), 400
    s = load_settings()
    s["sheet_url"] = url
    save_settings(s)
    export = f"https://docs.google.com/spreadsheets/d/{sid}/export?format=csv" + (f"&gid={gid}" if gid else "")
    # 1) Try directly — works if the sheet is shared "Anyone with the link"
    try:
        req = urllib.request.Request(export, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            body = r.read()
            ctype = r.headers.get("Content-Type", "")
        if "text/csv" in ctype:
            ingest(body, "sheet.csv", "Google Sheet (direct)")
            return jsonify(status="done", data=data_payload())
    except Exception:  # noqa: BLE001
        pass
    # 2) Private sheet: let the user's own signed-in browser download the CSV, then grab it
    state["fetch"] = {"since": time.time() - 2, "dir": str(downloads_dir())}
    webbrowser.open(export)
    return jsonify(status="waiting", downloads=state["fetch"]["dir"])


@app.get("/api/fetch_status")
def api_fetch_status():
    f = state.get("fetch")
    if not f:
        return jsonify(status="idle")
    d = pathlib.Path(f["dir"])
    newest = None
    for p in d.glob("*.csv"):
        try:
            st = p.stat()
        except OSError:
            continue
        if st.st_mtime >= f["since"] and st.st_size > 0 and (newest is None or st.st_mtime > newest.stat().st_mtime):
            newest = p
    if not newest:
        if time.time() - f["since"] > 180:
            state["fetch"] = None
            return jsonify(status="timeout")
        return jsonify(status="waiting")
    time.sleep(0.4)  # let the browser finish writing
    try:
        ingest(newest.read_bytes(), newest.name, "Google Sheet")
    except Exception as e:  # noqa: BLE001
        state["fetch"] = None
        return jsonify(status="error", error=str(e))
    state["fetch"] = None
    try:  # tidy up: keep the user's Downloads folder clean (we saved our own copy)
        newest.unlink()
    except OSError:
        pass
    return jsonify(status="done", data=data_payload())


@app.post("/api/cancel_fetch")
def api_cancel_fetch():
    state["fetch"] = None
    return jsonify(ok=True)


def _settings_from_request():
    S = load_settings()
    S.update((request.json or {}).get("settings", {}))
    return S


@app.post("/api/preview")
def api_preview():
    S = _settings_from_request()
    page = int((request.json or {}).get("page", 0))
    L = current_label(S)
    items = make_items(S)
    per = L["cols"] * L["rows"]
    start = int(S.get("start_pos", 0))
    total_pages = max(1, -(-(len(items) + start) // per))
    page = max(0, min(page, total_pages - 1))
    # Only render the requested page (fast!)
    lo = max(0, page * per - start)
    hi = (page + 1) * per - start
    S2 = dict(S, start_pos=start if page == 0 else 0)
    pdf, _ = render.build_pdf(items[lo:hi] if items else [], L, S2, preview=True, max_pages=1)
    png = render.pdf_page_png(pdf, 0, dpi=int((request.json or {}).get("dpi", 110)))
    return jsonify(
        image="data:image/png;base64," + base64.b64encode(png).decode(),
        page=page, pages=total_pages, count=len(items), per_sheet=per,
        label={k: L[k] for k in ("name", "cols", "rows", "w", "h", "shape", "page", "supplier")},
    )


@app.post("/api/thumbs")
def api_thumbs():
    """Little previews for the flair galleries, rendered with the current theme."""
    S = _settings_from_request()
    kind = (request.json or {}).get("kind", "icon")
    sample = ("The Kringle Family", ["1 Candy Cane Lane", "North Pole, AK 99705"])
    L = {"w": 2.625, "h": 1.0, "shape": "round"}
    out = {}
    if kind == "icon":
        for k in ["none"] + list(render.ICONS):
            S2 = dict(S, icon=k, surprise=False, decor="none", background_tint=False, tagline="")
            out[k] = _png_url(render.single_label_png(sample, L, S2, dpi=72))
    elif kind == "decor":
        for k in render.DECOR:
            S2 = dict(S, decor=k, icon="none", surprise=False, tagline="")
            out[k] = _png_url(render.single_label_png(sample, L, S2, dpi=72))
    elif kind == "theme":
        for k in render.THEMES:
            S2 = dict(S, theme=k)
            out[k] = _png_url(render.single_label_png(sample, L, S2, dpi=72))
    return jsonify(out)


def _png_url(b):
    return "data:image/png;base64," + base64.b64encode(b).decode()


@app.post("/api/generate")
def api_generate():
    S = _settings_from_request()
    save_settings(S)
    items = make_items(S)
    if not items:
        return jsonify(error="Nobody's on the list yet! Pick some people first."), 400
    L = current_label(S)
    pdf, pages = render.build_pdf(items, L, S, preview=False)
    stamp = dt.datetime.now().strftime("%Y-%m-%d_%H%M%S")
    kind = "ReturnAddress" if S.get("mode") == "return" else "ChristmasLabels"
    path = OUT / f"{kind}_{stamp}.pdf"
    path.write_bytes(pdf)
    if (request.json or {}).get("open", True):
        os.startfile(path)  # noqa: S606 - opens in the default PDF viewer
    return jsonify(path=str(path), pages=pages, count=len(items))


@app.post("/api/open_folder")
def api_open_folder():
    os.startfile(OUT)  # noqa: S606
    return jsonify(ok=True)


@app.post("/api/ping")
def api_ping():
    state["last_ping"] = time.time()
    state["pinged"] = True
    return jsonify(ok=True)


# --------------------------------------------------------------------------- launching
def find_browser():
    pf = [os.environ.get(k, "") for k in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA")]
    candidates = []
    for base in pf:
        candidates += [pathlib.Path(base) / "Microsoft/Edge/Application/msedge.exe",
                       pathlib.Path(base) / "Google/Chrome/Application/chrome.exe"]
    return next((str(c) for c in candidates if c.exists()), None)


def open_window(url):
    exe = find_browser()
    if exe:
        profile = DATA / "window_profile"
        subprocess.Popen([exe, f"--app={url}", "--window-size=1500,950", f"--user-data-dir={profile}",
                          "--no-first-run", "--no-default-browser-check"])
    else:
        webbrowser.open(url)


def watchdog():
    """Quit once the app window has been closed for a bit."""
    while True:
        time.sleep(5)
        if state["pinged"] and time.time() - state["last_ping"] > 25:
            print("Window closed - Ho ho ho, see you next year!")
            os._exit(0)
        if not state["pinged"] and time.time() - state["last_ping"] > 300:
            os._exit(0)


def port_in_use(port):
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def main():
    if sys.stdout is None or sys.executable.lower().endswith("pythonw.exe"):  # windowless launch
        log = open(DATA / "app.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stderr = log
    url = f"http://127.0.0.1:{PORT}/"
    if port_in_use(PORT):
        open_window(url)  # already running — just pop another window
        return
    fonts.load()
    load_cached_sheet()
    threading.Thread(target=watchdog, daemon=True).start()
    if not os.environ.get("LABELMAKER_NO_WINDOW"):
        threading.Timer(0.8, open_window, args=(url,)).start()
    print(f"Christmas Card Label Maker running at {url}  (close the app window to quit)")
    app.run(host="127.0.0.1", port=PORT, debug=False, threaded=True)


if __name__ == "__main__":
    main()
