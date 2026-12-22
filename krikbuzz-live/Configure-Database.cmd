@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0scripts\database.ps1"
if errorlevel 1 echo Configuration was not completed. See README for manual setup.
pause
