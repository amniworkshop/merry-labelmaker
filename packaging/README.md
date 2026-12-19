# Packaging Merry Labelmaker for Windows

This folder builds two things:

- `dist\MerryLabelmaker-beta.zip` for friends to try. It does not need Python.
- `dist\MerryLabelmaker.msix` for Microsoft Store submission, after Partner Center identity values are filled in.

`app/paths.py` writes address lists, settings, and PDFs under `%LOCALAPPDATA%\MerryLabelmaker` when the app is frozen.

## Beta build

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build_windows.ps1
```

Send friends `dist\MerryLabelmaker-beta.zip`. The first launch may show the blue SmartScreen warning because this beta is unsigned. That is expected until the Store listing is live.

GitHub Actions also builds the beta zip on every push.

## Store package

1. In Partner Center, create the app and reserve the name **Merry Labelmaker**.
2. Open **Product identity**.
3. Copy these values into `packaging\store_identity.json` (start from `store_identity.example.json`):
   - Package/Identity/Name
   - Package/Identity/Publisher
   - Package/Properties/PublisherDisplayName
4. Set `version` to `0.1.0.0` for the first upload. Later uploads must increase the first three numbers. Leave the last number `0`.
5. Run `packaging\build_windows.ps1` again.
6. In Partner Center, start a submission and upload `dist\MerryLabelmaker.msix`.

The Store re-signs MSIX packages after certification. You do not need a paid code-signing certificate for the Store listing.

Keep `store_identity.json` on this PC. It is gitignored.

## Still open after beta

- Friend feedback
- Store listing text, screenshots, and age rating
- Submit the MSIX for certification
