@echo off
setlocal
title Merry Labelmaker
cd /d "%~dp0"

rem --- First run: build the Python venv ---------------------------------------
if not exist ".venv\Scripts\python.exe" (
    echo Setting up Santa's workshop ^(first run only^)...
    python -m venv .venv || (echo Python 3 is required: https://www.python.org/downloads/ & pause & exit /b 1)
    ".venv\Scripts\python.exe" -m pip install --quiet --upgrade pip
)

rem --- Make sure packages + fonts are there (fast when already installed) ------
".venv\Scripts\python.exe" -c "import flask, reportlab, pymupdf, openpyxl" 2>nul || (
    echo Installing packages...
    ".venv\Scripts\python.exe" -m pip install --quiet -r requirements.txt || (pause & exit /b 1)
)
if not exist "fonts\MountainsofChristmas.ttf" (
    echo Fetching the fancy fonts...
    ".venv\Scripts\python.exe" tools\get_fonts.py
)

rem --- Launch (no console window; logs go to data\app.log) ---------------------
start "" ".venv\Scripts\pythonw.exe" app\server.py
exit /b 0
