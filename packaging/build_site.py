"""Assemble the GitHub Pages site into _site/.

    _site/            the family website (docs/)
    _site/app/        the browser app (web/), plus the bundled fonts, the fake
                      sample list, and the starter template it needs

Run it before previewing the site locally:

    python packaging/build_site.py
    python -m http.server 8000 --directory _site
    # then open http://localhost:8000/app/
"""
import json
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"
WEB_SKIP = {"tests", "package.json", "node_modules"}


def build(out=OUT):
    out = pathlib.Path(out).resolve()
    if out.exists():
        if out.name != "_site":  # refuse to wipe anything unexpected
            sys.exit(f"Refusing to delete {out}")
        shutil.rmtree(out)
    shutil.copytree(ROOT / "docs", out, ignore=shutil.ignore_patterns("README.md"))
    app = out / "app"
    shutil.copytree(ROOT / "web", app, ignore=lambda d, names: [n for n in names if n in WEB_SKIP])
    fonts = app / "fonts"
    fonts.mkdir()
    stems = []
    for f in sorted((ROOT / "fonts").iterdir()):
        if f.suffix.lower() == ".ttf":
            shutil.copy2(f, fonts / f.name)
            stems.append(f.stem)
        elif f.suffix.lower() == ".txt":  # licenses travel with the fonts
            shutil.copy2(f, fonts / f.name)
    (fonts / "fonts.json").write_text(json.dumps(stems), "utf-8")
    (app / "samples").mkdir()
    for name in ("nice_list.csv", "address_template.csv"):
        shutil.copy2(ROOT / "samples" / name, app / "samples" / name)
    (out / ".nojekyll").write_text("", "utf-8")
    return out


if __name__ == "__main__":
    print("Built", build())
