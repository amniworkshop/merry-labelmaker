# PyInstaller spec for the Windows build.
# From the repo root:
#   .venv\Scripts\pyinstaller packaging\merry_labelmaker.spec

from pathlib import Path

ROOT = Path(SPECPATH).resolve().parent
ICON = ROOT / "packaging" / "MerryLabelmaker.ico"

a = Analysis(
    [str(ROOT / "app" / "server.py")],
    pathex=[str(ROOT / "app")],
    binaries=[],
    datas=[
        (str(ROOT / "static"), "static"),
        (str(ROOT / "fonts"), "fonts"),
        (str(ROOT / "samples"), "samples"),
        (str(ROOT / "LICENSE"), "."),
        (str(ROOT / "fonts" / "NOTICE.txt"), "fonts"),
    ],
    hiddenimports=["flask", "reportlab", "pymupdf", "openpyxl", "PIL"],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="MerryLabelmaker",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    icon=str(ICON) if ICON.exists() else None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="MerryLabelmaker",
)
