"""Checks for the browser edition in web/.

The browser app is a JavaScript port of app/. These tests keep the two in step
(label catalog and list parsing), run the Node test suite, render a PDF made by
the browser code with PyMuPDF, and check the GitHub Pages build.
"""
import json
import pathlib
import shutil
import subprocess
import sys

import pymupdf
import pytest

import labels
import sheet

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
NODE = shutil.which("node")
needs_node = pytest.mark.skipif(not NODE, reason="Node.js is not installed")


def run_node(script, *args):
    out = subprocess.run([NODE, "--input-type=module", "-e", script, *args], cwd=WEB,
                         capture_output=True, text=True, encoding="utf-8", timeout=120)
    assert out.returncode == 0, out.stderr
    return out.stdout


@needs_node
def test_node_suite_passes():
    out = subprocess.run([NODE, "--test", "tests/*.test.js"], cwd=WEB,
                         capture_output=True, text=True, encoding="utf-8", timeout=300)
    assert out.returncode == 0, out.stdout[-4000:] + out.stderr[-2000:]


@needs_node
def test_label_catalog_matches_python():
    js = json.loads(run_node('import { LABELS } from "./js/labels.js"; console.log(JSON.stringify(LABELS));'))
    assert [l["id"] for l in js] == [l["id"] for l in labels.LABELS]
    for a, b in zip(js, labels.LABELS):
        for key in ("supplier", "name", "note", "cols", "rows", "shape"):
            assert a[key] == b[key], (b["id"], key)
        for key in ("w", "h", "left", "top", "hp", "vp"):
            assert a[key] == pytest.approx(b[key]), (b["id"], key)
        assert a["page"] == pytest.approx(list(b["page"]))


def test_template_detects_every_column():
    d = sheet.read_file((ROOT / "samples" / "address_template.csv").read_bytes(), "address_template.csv")
    assert all(d["mapping"].values()), d["mapping"]
    assert d["flag_columns"] == ["Christmas Card"]
    assert [p["section"] for p in d["people"]] == ["Family", "Friends", "Friends"]
    assert all(p["has_address"] for p in d["people"])


def test_page_links_to_the_template():
    assert 'href="samples/address_template.csv"' in (WEB / "index.html").read_text("utf-8")


@needs_node
@pytest.mark.parametrize("path", ["samples/nice_list.csv", "samples/address_template.csv",
                                  "web/tests/fixtures/nice_list.xlsx"])
def test_list_parsing_matches_python(path):
    script = (
        'import { readFileSync } from "node:fs"; import { readFile, addressLines } from "./js/sheet.js";'
        'const p = process.argv[1];'
        'const d = await readFile(new Uint8Array(readFileSync(p)), p);'
        'const lines = d.people.map(x => [false, true].map(up => addressLines(x, d.mapping, "Formal Name", up)));'
        'console.log(JSON.stringify({ data: d, lines }));'
    )
    js = json.loads(run_node(script, str(ROOT / path)))
    py = sheet.read_file((ROOT / path).read_bytes(), path)
    assert js["data"] == json.loads(json.dumps(py))
    py_lines = [[list(sheet.address_lines(p, py["mapping"], "Formal Name", upper=up)) for up in (False, True)]
                for p in py["people"]]
    assert js["lines"] == py_lines


@needs_node
def test_browser_pdf_renders_and_has_the_addresses(tmp_path):
    script = (
        'import { writeFileSync } from "node:fs";'
        'import { diskFonts, sampleBytes } from "./tests/helpers.js";'
        'import { readFile } from "./js/sheet.js";'
        'import { buildPdf, DEFAULTS, withKeys } from "./js/engine.js";'
        'const D = withKeys(await readFile(sampleBytes(), "nice_list.csv"));'
        'const S = { ...DEFAULTS, filter_column: "Christmas Card", decor: "garland", icon: "wreath" };'
        'const r = await buildPdf(S, D, diskFonts());'
        'writeFileSync(process.argv[1], r.bytes);'
    )
    out = tmp_path / "labels.pdf"
    run_node(script, str(out))
    doc = pymupdf.open(out)
    assert doc.page_count == 1
    text = doc[0].get_text()
    assert "1 Candy Cane Lane" in text
    assert "The Cookie Family" not in text
    fonts = {f[3] for f in doc[0].get_fonts()}
    assert {"MountainsofChristmas", "Quicksand"} <= fonts
    pix = doc[0].get_pixmap(dpi=30)
    assert len(set(pix.samples)) > 10  # something colorful was drawn


def test_site_build_puts_the_app_fonts_and_sample_in_place(tmp_path, monkeypatch):
    sys.path.insert(0, str(ROOT / "packaging"))
    import build_site

    out = build_site.build(tmp_path / "_site")
    app = out / "app"
    assert (out / "index.html").exists()
    for name in ("index.html", "style.css", "sw.js", "manifest.webmanifest", "js/app.js",
                 "samples/nice_list.csv", "samples/address_template.csv"):
        assert (app / name).exists(), name
    assert not (app / "tests").exists()
    assert not (app / "package.json").exists()
    stems = json.loads((app / "fonts" / "fonts.json").read_text("utf-8"))
    assert "Quicksand" in stems and "MountainsofChristmas" in stems
    assert (app / "fonts" / "OFL.txt").exists()
    # every file the service worker pre-caches has to exist, or offline install fails
    sw = (app / "sw.js").read_text("utf-8")
    shell = json.loads("[" + sw.split("const SHELL = [", 1)[1].split("];", 1)[0].rstrip().rstrip(",") + "]")
    for name in shell:
        if name != "./":
            assert (app / name).exists(), name


def test_site_build_refuses_odd_output_folders(tmp_path):
    sys.path.insert(0, str(ROOT / "packaging"))
    import build_site

    odd = tmp_path / "not_site"
    odd.mkdir()
    with pytest.raises(SystemExit):
        build_site.build(odd)
    assert odd.exists()


def test_browser_app_has_no_third_party_requests():
    """Everything loads from this site; the only outside request is a Google Sheet the user asks for."""
    for f in list(WEB.glob("*.html")) + list(WEB.glob("js/*.js")) + [WEB / "style.css", WEB / "sw.js"]:
        text = f.read_text("utf-8")
        for host in ("cdn.", "unpkg", "jsdelivr", "googleapis", "gstatic", "analytics", "googletagmanager"):
            assert host not in text, (f.name, host)
