# Merry Labelmaker

Christmas card address labels without the paid Sheets add-on.

Website: [https://amniworkshop.github.io/merry-labelmaker/](https://amniworkshop.github.io/merry-labelmaker/)

This is a **Windows** desktop app. It runs on your PC and opens in its own Edge or Chrome window. Address lists, settings, and generated PDFs stay on your machine.

## For people who just want to print labels

Beta download: [GitHub Releases](https://github.com/amniworkshop/merry-labelmaker/releases)

1. Download `MerryLabelmaker-beta.zip` and choose **Extract All**.
2. Double-click **`MerryLabelmaker.exe`**. If Windows shows a blue warning, choose **More info**, then **Run anyway**.
3. Load your address list, or click **Try a sample list**.
4. Pick the label number from the box, then click **Make My Labels**.
5. Print the PDF at **100% / Actual size**.

From a source checkout, double-click **`Start Merry Labelmaker.bat`**. If Windows asks about Python, install Python 3 and check **Add python.exe to PATH**.

## Requirements for this source checkout

- Windows 10 or later
- [Python 3](https://www.python.org/downloads/) on `PATH` (the installer option **Add python.exe to PATH**)
- Microsoft Edge or Google Chrome

## How it works

1. **Fetch** pulls your Google Sheet. If the sheet is private, the app asks your default browser (where you are signed in to Google) to download it as a CSV, then picks up only a new CSV that looks like an address list. You can also drag in a `.csv` or `.xlsx`.
2. **The Nice List** reads a flag column such as `Christmas Card` to decide who is included. Click a person to include or exclude them, or click the pencil to change how their name prints. Rows that contain only a name, like "The Kringle Family", become section headers. People with no address are marked with a mailbox icon.
3. **Labels:** about 100 sheet layouts are included: Avery, Avery-compatible generics (OnlineLabels, WorldLabel, Staples, Office Depot, Amazon, Uline, Maco, Neato), A4 sheets (Avery Zweckform L71xx), and a custom size. If you are reusing a partly used sheet, click the first empty label.
4. **Style / Flair:** 9 color themes, 47 bundled fonts plus your Windows fonts (hover a font to preview it), 14 drawn pictures, 14 borders, a short greeting line above the name, and "Surprise me".
5. **Print:** use the nudge sliders and the test sheet to line up your printer. Always print at **100% / Actual size**.

PDFs are saved to `output/`. Your settings and the cached sheet are stored in `data/`. Those folders are gitignored so a clone of this repo never includes anyone's mailing list.

## Privacy

The server binds to `127.0.0.1` only. Nothing is uploaded to a Merry Labelmaker service.

`data/` can contain:

- the cached address list
- saved settings, including a Google Sheet URL
- a browser profile used for the app window

Do not commit `data/` or `output/`. If you fork or share this project, keep your own address list out of git.

## Developers

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest
```

Open a pull request for changes to `main`. That branch requires a review, passing tests, and a passing Windows package build.

- `app/server.py`: local Flask server and window launcher
- `app/render.py`: PDF drawing (ReportLab), Christmas artwork, previews (PyMuPDF)
- `app/labels.py`: label sheet catalog. Add new sheets here.
- `app/sheet.py`: CSV/XLSX parsing and column detection
- `app/fonts.py`: bundled fonts plus TrueType fonts installed on the PC
- `app/paths.py`: source vs packaged file locations
- `static/`: the UI
- `samples/nice_list.csv`: pretend names for trying the app
- `tools/get_fonts.py`: downloads the open-licensed Google Fonts into `fonts/`
- `fonts/NOTICE.txt`: copyright and license for each bundled font
- `docs/`: public website for GitHub Pages
- `packaging/`: Windows beta zip and Microsoft Store MSIX build

## License

The application code is under the [MIT License](LICENSE).

The bundled fonts are under the SIL Open Font License 1.1 or the Apache License 2.0. See [fonts/NOTICE.txt](fonts/NOTICE.txt).
