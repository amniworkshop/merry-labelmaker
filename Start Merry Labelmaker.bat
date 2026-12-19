@echo off
setlocal
title Merry Labelmaker
cd /d "%~dp0"

echo.
echo   Merry Labelmaker
echo   Santa's workshop for envelope labels
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo This computer needs Python 3 before Merry Labelmaker can start.
    echo.
    echo   1. A download page will open.
    echo   2. Install Python 3.
    echo   3. On the first setup screen, check "Add python.exe to PATH".
    echo   4. Then double-click this file again.
    echo.
    echo When a ready-made Windows download is published, you will not need Python.
    echo.
    start "" "https://www.python.org/downloads/"
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo Setting up the workshop. This happens only the first time...
    python -m venv .venv
    if errorlevel 1 (
        echo Could not create the Python environment.
        pause
        exit /b 1
    )
    ".venv\Scripts\python.exe" -m pip install --quiet --upgrade pip
)

".venv\Scripts\python.exe" -c "import flask, reportlab, pymupdf, openpyxl" 2>nul
if errorlevel 1 (
    echo Installing the pieces Merry Labelmaker needs...
    ".venv\Scripts\python.exe" -m pip install --quiet -r requirements.txt
    if errorlevel 1 (
        echo Package install failed. Check your internet connection and try again.
        pause
        exit /b 1
    )
)

if not exist "fonts\MountainsofChristmas.ttf" (
    echo Fetching the fancy fonts...
    ".venv\Scripts\python.exe" tools\get_fonts.py
)

echo Opening Merry Labelmaker...
echo Close the app window when you are finished.
start "" ".venv\Scripts\pythonw.exe" app\server.py
exit /b 0
