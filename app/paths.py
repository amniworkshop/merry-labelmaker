"""Where the app reads bundled files and where it writes user data.

Source checkouts keep data/ and output/ next to the code. A frozen Windows
build keeps the program files in the install folder (or PyInstaller bundle)
and writes lists, settings, and PDFs under the user's local app data so a
normal account can run it without admin rights.
"""
import os
import pathlib
import sys


def frozen():
    return bool(getattr(sys, "frozen", False))


def bundle_dir():
    if frozen():
        return pathlib.Path(getattr(sys, "_MEIPASS", pathlib.Path(sys.executable).parent))
    return pathlib.Path(__file__).resolve().parent.parent


def home_dir():
    override = os.environ.get("LABELMAKER_HOME")
    if override:
        return pathlib.Path(override)
    if frozen():
        base = os.environ.get("LOCALAPPDATA") or str(pathlib.Path.home() / "AppData" / "Local")
        return pathlib.Path(base) / "MerryLabelmaker"
    return bundle_dir()


BUNDLE = bundle_dir()
HOME = home_dir()
STATIC = BUNDLE / "static"
FONTS = BUNDLE / "fonts"
SAMPLES = BUNDLE / "samples"
DATA = HOME / "data"
OUT = HOME / "output"
SETTINGS_FILE = DATA / "settings.json"


def ensure_dirs():
    DATA.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
