# Merry Labelmaker agent guide

Christmas card address labels. There are two editions:

- **Browser app** (`web/`, published at `/app/` on the site): static HTML/JS, no server, no dependencies. The list is parsed, drawn, and turned into a PDF in the page. This is the main path for users.
- **Windows app** (`app/`, `static/`, `packaging/`): a local Flask server that opens Edge or Chrome. Kept while the browser app proves itself.

Address lists, settings, and PDFs stay on the user's device in both.

Public site: https://amniworkshop.github.io/merry-labelmaker/  
Repo: https://github.com/amniworkshop/merry-labelmaker

## Privacy rules

- Never commit `data/`, `output/`, real address lists, Google Sheet URLs, PDFs, or browser profiles.
- `data/` on a developer machine can contain a real mailing list. Do not paste those names, addresses, or sheet IDs into code, tests, docs, screenshots, or commit messages.
- Use `samples/nice_list.csv` for demos and tests. Those people are pretend.
- Keep the server on `127.0.0.1` only. Do not bind to `0.0.0.0` or add a remote upload service.
- The browser app must never send the list anywhere. No analytics, CDNs, or third-party scripts; everything loads from the site itself. The only outside request is to Google for a sheet link the user pastes, made without cookies (`credentials: "omit"`). `tests/test_web.py` checks for third-party hosts.
- The service worker (`web/sw.js`) caches only the site's own files. Never cache or store list data there.
- Keep the host/origin checks in `app/server.py`. Other websites must not be able to drive this local server.

## Layout

- `app/server.py`: local API, sheet fetch, window launch, shutdown watchdog
- `app/paths.py`: source vs frozen file locations
- `app/sheet.py`: CSV/XLSX parsing and column detection
- `app/labels.py`: label sheet catalog
- `app/render.py`: PDF drawing and previews
- `app/fonts.py`: bundled fonts plus Windows fonts
- `static/`: app UI
- `samples/nice_list.csv`: fake North Pole list
- `docs/`: GitHub Pages site
- `packaging/`: beta zip and Store MSIX build
- `tests/`: pytest suite
- `web/`: browser app. `web/js/render.js`, `labels.js`, and `sheet.js` are ports of the matching `app/` files; keep them in step (`tests/test_web.py` compares the catalog and parsing)
- `web/tests/`: Node tests (`node --test`), run from pytest when Node is installed
- `packaging/build_site.py`: assembles `_site/` for GitHub Pages

Source checkouts write to `data/` and `output/` in the repo. Frozen builds write to `%LOCALAPPDATA%\MerryLabelmaker`. Override the write location with `LABELMAKER_HOME`.

## Run and test

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest
```

Launch the source app with `Start Merry Labelmaker.bat`, or:

```powershell
$env:LABELMAKER_NO_WINDOW = "1"
.\.venv\Scripts\python.exe app\server.py
```

The app listens at http://127.0.0.1:8765/. For UI work, exercise the real flow: load the sample list, preview labels, and generate a PDF. Check related screens if you change shared state.

Run the browser app:

```powershell
python packaging/build_site.py
python -m http.server 8000 --bind 127.0.0.1 --directory _site
# open http://localhost:8000/app/
```

`build_site.py` copies files, so rebuild after editing `web/`. Hard-refresh (or unregister the service worker) if a stale cached file shows up.

## Debugging notes

- Logs for a windowless launch go to `data/app.log` in a source checkout.
- If port 8765 is already taken, a second launch just opens another window.
- Private Google Sheets are fetched by opening the user's signed-in browser, then importing only a new CSV that looks like an address list.
- Print layout bugs usually come from printer scaling. The app expects **100% / Actual size**.
- On Windows PowerShell, `$HOME` is the user profile. Never use `$HOME` as a scratch variable in cleanup commands. Use a unique temp folder name and refuse unexpected paths before deleting anything.

## Packaging and release

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build_windows.ps1
```

That writes `dist\MerryLabelmaker-beta.zip`. The Store MSIX is built only after `packaging/store_identity.json` contains the Partner Center identity values. That file is gitignored.

GitHub Actions runs tests (Python and Node), builds the beta zip, and publishes `_site/` (from `packaging/build_site.py`) to Pages.

Do not commit `packaging/store_identity.json`, `.pfx` files, `build/`, `dist/`, or `_site/`.

## Change discipline

- Match the existing plain Python/JS style. No new framework unless asked.
- Add or update tests when behavior changes.
- Keep the beginner path obvious: sample list, label number from the box, print at 100%.
- Do not commit unless asked. Do not push unless asked.
- The default branch is `main`. Never use `master`.
- Do not push straight to `main`. Open a pull request from a branch.
- `main` requires a pull request, one approving review, resolved conversations, and passing `pytest` and `package` checks.
- GitHub does not let anyone approve their own pull request. A second collaborator has to review.

