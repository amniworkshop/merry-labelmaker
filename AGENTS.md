# Merry Labelmaker agent guide

Christmas card address labels, as a static browser app (`web/`, published at `/app/` on the site). There is no server and no dependencies: the list is parsed, drawn, and turned into a PDF in the page. Address lists, settings, and PDFs stay on the user's device.

Public site: https://amniworkshop.github.io/merry-labelmaker/  
Repo: https://github.com/amniworkshop/merry-labelmaker

There used to be a Windows desktop edition (Flask server, PyInstaller zip, Store MSIX). It was retired; do not bring back an installer, a server, or packaging.

## Privacy rules

- Never commit `data/`, `output/`, real address lists, Google Sheet URLs, PDFs, or browser profiles.
- `data/` on a developer machine (left over from the old Windows app) can contain a real mailing list. Do not paste those names, addresses, or sheet IDs into code, tests, docs, screenshots, or commit messages.
- Use `samples/nice_list.csv` for demos and tests. Those people are pretend. So are the ones in `samples/address_template.csv`.
- The app must never send the list anywhere. No analytics, CDNs, or third-party scripts; everything loads from the site itself. The only outside request is to Google for a sheet link the user pastes, made without cookies (`credentials: "omit"`). `tests/test_web.py` checks for third-party hosts.
- The service worker (`web/sw.js`) caches only the site's own files. Never cache or store list data there.

## Layout

- `web/index.html`, `web/style.css`: the page
- `web/js/app.js`: UI, local storage, Google Sheet fetch
- `web/js/engine.js`: who gets a label, previews, PDF build
- `web/js/render.js`: label drawing and artwork
- `web/js/surface.js`: drawing API with a PDF writer and a canvas back end
- `web/js/ttf.js`: TrueType reading for widths and embedding
- `web/js/labels.js`: label sheet catalog
- `web/js/sheet.js`, `web/js/xlsx.js`: CSV/XLSX parsing and column detection
- `web/sw.js`, `web/manifest.webmanifest`: offline cache and install-as-app
- `web/tests/`: Node tests (`node --test`), run from pytest when Node is installed
- `samples/`: pretend list and the downloadable starter template
- `fonts/`: bundled open-licensed fonts (`tools/get_fonts.py` downloads them)
- `docs/`: GitHub Pages landing page
- `tools/build_site.py`: assembles `_site/` for GitHub Pages
- `tests/`: pytest checks for the site build, the PDF, and privacy

## Run and test

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest
```

Run the app locally:

```powershell
python tools/build_site.py
python -m http.server 8000 --bind 127.0.0.1 --directory _site
# open http://localhost:8000/app/
```

`build_site.py` copies files, so rebuild after editing `web/`. Hard-refresh (or unregister the service worker) if a stale cached file shows up.

For UI work, exercise the real flow: load the sample list, preview labels, and generate a PDF. Check related screens if you change shared state. Local storage is per origin, so a local server may show a list the user loaded earlier; don't screenshot real data.

## Debugging notes

- Private Google Sheets: the page opens the sheet's CSV export in a new tab so the user's signed-in browser downloads it, then the user drops the file in.
- Print layout bugs usually come from printer scaling. The app expects **100% / Actual size**.
- On Windows PowerShell, `$HOME` is the user profile. Never use `$HOME` as a scratch variable in cleanup commands. Use a unique temp folder name and refuse unexpected paths before deleting anything.

## Publishing

GitHub Actions runs the tests (Python and Node) and publishes `_site/` (from `tools/build_site.py`) to Pages on every push to `main`. Do not commit `_site/`.

## Change discipline

- Match the existing plain JS style. No framework, bundler, or npm dependencies unless asked.
- Add or update tests when behavior changes.
- Keep the beginner path obvious: sample list, label number from the box, print at 100%.
- Do not commit unless asked. Do not push unless asked.
- The default branch is `main`. Never use `master`.
- Do not push straight to `main`. Open a pull request from a branch.
- `main` requires a pull request, one approving review, resolved conversations, and a passing `pytest` check.
- GitHub does not let anyone approve their own pull request. A second collaborator has to review.
