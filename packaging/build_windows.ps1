# Build the beta zip and, when Store identity is filled in, the MSIX package.
# Usage:
#   powershell -ExecutionPolicy Bypass -File packaging\build_windows.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) {
    $Python = (Get-Command python -ErrorAction Stop).Source
}

& $Python -m pip install --quiet pyinstaller pillow
& $Python (Join-Path $Root "packaging\make_assets.py")
& $Python -m PyInstaller --noconfirm (Join-Path $Root "packaging\merry_labelmaker.spec")

$Dist = Join-Path $Root "dist\MerryLabelmaker"
$Exe = Join-Path $Dist "MerryLabelmaker.exe"
if (-not (Test-Path $Exe)) {
    throw "PyInstaller did not produce MerryLabelmaker.exe"
}

Copy-Item (Join-Path $Root "packaging\BETA.txt") (Join-Path $Dist "READ ME FIRST.txt") -Force
Copy-Item (Join-Path $Root "LICENSE") (Join-Path $Dist "LICENSE") -Force

$BetaZip = Join-Path $Root "dist\MerryLabelmaker-beta.zip"
if (Test-Path $BetaZip) { Remove-Item $BetaZip }
Compress-Archive -Path $Dist -DestinationPath $BetaZip
Write-Host "Built $BetaZip"

$IdentityFile = Join-Path $Root "packaging\store_identity.json"
if (-not (Test-Path $IdentityFile)) {
    Write-Host "No packaging\store_identity.json yet. Skipping the Store MSIX."
    Write-Host "Copy packaging\store_identity.example.json to packaging\store_identity.json and paste the Partner Center identity values."
    exit 0
}

$Identity = Get-Content $IdentityFile -Raw | ConvertFrom-Json
if ($Identity.name -like "REPLACE_*" -or $Identity.publisher -like "*REPLACE_*") {
    throw "Fill in packaging\store_identity.json with the Partner Center identity values before building the Store package."
}

$MakeAppx = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin" -Recurse -Filter makeappx.exe |
    Where-Object { $_.FullName -match "\\x64\\makeappx.exe$" } |
    Sort-Object FullName -Descending |
    Select-Object -First 1
if (-not $MakeAppx) {
    throw "makeappx.exe was not found. Install the Windows 10/11 SDK."
}

$Stage = Join-Path $Root "dist\msix-stage"
if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Path $Stage | Out-Null
Copy-Item (Join-Path $Dist "*") $Stage -Recurse
New-Item -ItemType Directory -Path (Join-Path $Stage "Assets") | Out-Null
Copy-Item (Join-Path $Root "packaging\msix\Assets\*") (Join-Path $Stage "Assets") -Force

$Manifest = Get-Content (Join-Path $Root "packaging\msix\AppxManifest.xml") -Raw
$Manifest = $Manifest.Replace("STORE_IDENTITY_NAME", $Identity.name)
$Manifest = $Manifest.Replace("STORE_IDENTITY_PUBLISHER", $Identity.publisher)
$Manifest = $Manifest.Replace("STORE_IDENTITY_VERSION", $Identity.version)
$Manifest = $Manifest.Replace("STORE_PUBLISHER_DISPLAY_NAME", $Identity.publisher_display_name)
Set-Content -Path (Join-Path $Stage "AppxManifest.xml") -Value $Manifest -Encoding utf8

$Msix = Join-Path $Root "dist\MerryLabelmaker.msix"
if (Test-Path $Msix) { Remove-Item $Msix }
& $MakeAppx.FullName pack /d $Stage /p $Msix /o
if ($LASTEXITCODE -ne 0) {
    throw "MakeAppx failed."
}
Write-Host "Built $Msix"
Write-Host "Upload that MSIX in Partner Center. The Store re-signs it after certification."
