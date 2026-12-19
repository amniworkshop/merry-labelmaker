"""Font registry: bundled Google Fonts + TrueType fonts installed on this PC."""
import json
import os
import pathlib

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUNDLED_DIR = ROOT / "fonts"
CACHE = ROOT / "data" / "system_fonts.json"
WIN_FONTS = pathlib.Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
LOCAL_FONTS = pathlib.Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "Windows" / "Fonts"

CATEGORIES = {
    "Festive": ["Mountains of Christmas", "Mountains of Christmas Bold", "Snowburst One", "Emilys Candy",
                "Henny Penny", "Berkshire Swash", "Lobster", "Luckiest Guy", "Chewy", "Cinzel Decorative",
                "Cinzel Decorative Bold", "Oleo Script"],
    "Script": ["Great Vibes", "Pacifico", "Dancing Script", "Satisfy", "Sacramento", "Parisienne", "Allura",
               "Alex Brush", "Pinyon Script", "Tangerine Bold", "Cookie", "Courgette", "Kaushan Script",
               "Yesteryear", "Rochester", "Sofia", "Marck Script"],
    "Handwritten": ["Caveat", "Kalam", "Patrick Hand", "Amatic SC Bold", "Handlee", "Indie Flower",
                    "Shadows Into Light", "Gloria Hallelujah", "Architects Daughter"],
    "Clean & Readable": ["Quicksand", "Comfortaa", "Nunito", "Fredoka", "Sniglet", "Playfair Display",
                         "Josefin Sans", "Lora", "Special Elite"],
}

_registry = {}   # key -> path
_registered = {}  # key -> reportlab font name
_meta = []


def _key(name):
    return name.replace(" ", "")


def _scan_system():
    files = []
    for d in (WIN_FONTS, LOCAL_FONTS):
        if d.is_dir():
            files += [p for p in d.iterdir() if p.suffix.lower() == ".ttf"]
    sig = len(files)
    if CACHE.exists():
        try:
            cached = json.loads(CACHE.read_text("utf-8"))
            if cached.get("sig") == sig:
                return cached["fonts"]
        except Exception:  # noqa: BLE001
            pass
    import pymupdf as fitz
    out, seen = [], set()
    for p in sorted(files):
        try:
            f = fitz.Font(fontfile=str(p))
            name = f.name.replace("-", " ").strip()
        except Exception:  # noqa: BLE001
            continue
        low = name.lower()
        # Keep the list friendly: skip symbol fonts and most weight/style variants
        if any(s in low for s in ("symbol", "wingding", "webding", "marlett", "mt extra", "holomdl", "segmdl",
                                   "emoji", "assets", "fluent")):
            continue
        if not name or name in seen:
            continue
        seen.add(name)
        out.append({"name": name, "path": str(p)})
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps({"sig": sig, "fonts": out}), "utf-8")
    return out


def load():
    global _meta
    if _meta:
        return _meta
    meta = []
    bundled = {p.stem: p for p in BUNDLED_DIR.glob("*.ttf")}
    for cat, names in CATEGORIES.items():
        for n in names:
            p = bundled.get(_key(n))
            if p:
                k = "b:" + _key(n)
                _registry[k] = str(p)
                meta.append({"key": k, "name": n, "category": cat})
    try:
        for f in _scan_system():
            k = "s:" + _key(f["name"])
            if k in _registry:
                continue
            _registry[k] = f["path"]
            meta.append({"key": k, "name": f["name"], "category": "On this computer"})
    except Exception as e:  # noqa: BLE001
        print("System font scan failed:", e)
    _meta = meta
    return meta


def path_for(key):
    load()
    return _registry.get(key)


def ensure(key):
    """Register the font with ReportLab (once) and return its name. Falls back to Helvetica."""
    if not key:
        return "Helvetica"
    if key in _registered:
        return _registered[key]
    path = path_for(key)
    name = "F_" + "".join(ch for ch in key if ch.isalnum())
    try:
        pdfmetrics.registerFont(TTFont(name, path))
        _registered[key] = name
    except Exception as e:  # noqa: BLE001
        print(f"Font {key} unusable ({e}); using Helvetica")
        _registered[key] = "Helvetica"
    return _registered[key]
