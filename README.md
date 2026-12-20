# Merry Labelmaker

Christmas card address labels without the paid Sheets add-on.

Website: [https://amniworkshop.github.io/merry-labelmaker/](https://amniworkshop.github.io/merry-labelmaker/)

**Use it in your browser:** [amniworkshop.github.io/merry-labelmaker/app/](https://amniworkshop.github.io/merry-labelmaker/app/)

Nothing to install. It works on a PC, Mac, Chromebook, or iPad. Your address list is read and turned into a PDF inside your browser and is never uploaded anywhere. After the first visit it works offline, and Chrome or Edge can install it like an app.

## For people who just want to print labels

1. Open the [app](https://amniworkshop.github.io/merry-labelmaker/app/).
2. Load your address list (paste a Google Sheet link, or drop in a `.csv` or `.xlsx`), or click **Try a sample list**.
3. Pick the label number from the box, then click **Make My Labels**.
4. Print the PDF from your Downloads folder at **100% / Actual size**.

### The older Windows app

The original Windows desktop app is still in this repo (`app/`, `static/`, `packaging/`) while the browser version proves itself. A beta zip is on [GitHub Releases](https://github.com/amniworkshop/merry-labelmaker/releases). From a source checkout, double-click **`Start Merry Labelmaker.bat`**.

## Requirements for the Windows app from source

- Windows 10 or later
- [Python 3](https://www.python.org/downloads/) on `PATH` (the installer option **Add python.exe to PATH**)
- Microsoft Edge or Google Chrome

## How it works

1. **Fetch** pulls your Google Sheet. A sheet shared "Anyone with the link" loads straight in. If the sheet is private, the app opens its CSV download in a new tab so your own signed-in browser downloads it, and you drop that file in. You can also drag in a `.csv` or `.xlsx`.
2. **The Nice List** reads a flag column such as `Christmas Card` to decide who is included. Click a person to include or exclude them, or click the pencil to change how their name prints. Rows that contain only a name, like "The Kringle Family", become section headers. People with no address are marked with a mailbox icon.
3. **Labels:** about 100 sheet layouts are included: Avery, Avery-compatible generics (OnlineLabels, WorldLabel, Staples, Office Depot, Amazon, Uline, Maco, Neato), A4 sheets (Avery Zweckform L71xx), and a custom size. If you are reusing a partly used sheet, click the first empty label.
4. **Style / Flair:** 9 color themes, 47 bundled fonts (hover a font to preview it; in Chrome and Edge you can also add fonts installed on the computer), 14 drawn pictures, 14 borders, a short greeting line above the name, and "Surprise me".
5. **Print:** use the nudge sliders and the test sheet to line up your printer. Always print at **100% / Actual size**.

## Privacy

**Browser app:** there is no server. The page is static files on GitHub Pages; the list, your picks, and settings live in your browser's local storage on your device, and **Remove list** erases the list. The only outside request the app makes is to Google, for a sheet link you paste. The PDF is built in the page and saved to your Downloads folder.

**Windows app:** the server binds to `127.0.0.1` only. PDFs are saved to `output/`, and settings and the cached sheet are stored in `data/`. Those folders are gitignored so a clone of this repo never includes anyone's mailing list. `data/` can contain:

- the cached address list
- saved settings, including a Google Sheet URL
- a browser profile used for the app window

Do not commit `data/` or `output/`. If you fork or share this project, keep your own address list out of git.

## Developers

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest            # Python tests, plus the browser app's tests when Node.js is installed
```

Try the browser app locally:

```powershell
python packaging/build_site.py
python -m http.server 8000 --bind 127.0.0.1 --directory _site
# open http://localhost:8000/app/
```

The browser app has no dependencies and no build step. Its own tests use Node's built-in runner: `cd web; npm test` (Node 22 or later).

Open a pull request for changes to `main`. That branch requires a review, passing tests, and a passing Windows package build.

Browser app (`web/`, published at `/app/`):

- `web/js/app.js`: the UI
- `web/js/engine.js`: who gets a label, previews, and the PDF build
- `web/js/render.js`: label drawing and Christmas artwork (port of `app/render.py`)
- `web/js/surface.js`: tiny PDF writer and the matching canvas preview
- `web/js/ttf.js`: reads TrueType fonts for measuring and embedding
- `web/js/labels.js`: label sheet catalog (port of `app/labels.py`; a test keeps them equal)
- `web/js/sheet.js`, `web/js/xlsx.js`: CSV/XLSX reading and column detection
- `web/sw.js`: offline cache of the app's own files
- `packaging/build_site.py`: assembles `docs/` + `web/` + `fonts/` + the sample into `_site/` for GitHub Pages

Windows app:

- `app/server.py`: local Flask server and window launcher
- `app/render.py`: PDF drawing (ReportLab), Christmas artwork, previews (PyMuPDF)
- `app/labels.py`: label sheet catalog
- `app/sheet.py`: CSV/XLSX parsing and column detection
- `app/fonts.py`: bundled fonts plus TrueType fonts installed on the PC
- `app/paths.py`: source vs packaged file locations
- `static/`: the UI
- `packaging/`: Windows beta zip and Microsoft Store MSIX build

Shared:

- `samples/nice_list.csv`: pretend names for trying the app
- `tools/get_fonts.py`: downloads the open-licensed Google Fonts into `fonts/`
- `fonts/NOTICE.txt`: copyright and license for each bundled font
- `docs/`: public website for GitHub Pages

## License

The application code is under the [MIT License](LICENSE).

The bundled fonts are under the SIL Open Font License 1.1 or the Apache License 2.0. See [fonts/NOTICE.txt](fonts/NOTICE.txt).
