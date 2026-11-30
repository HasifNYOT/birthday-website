@echo off
REM Double-click this file to rebuild playlist.js from the songs in this folder.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-playlist.ps1"
echo.
pause
