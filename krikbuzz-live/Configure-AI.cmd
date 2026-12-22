@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" copy /Y ".env.example" ".env" >nul
echo Optional AI_MODEL selects a compatible model. Default SIM_INTERVAL_MS is 4500.
echo Fill in AI_PROVIDER and AI_API_KEY, then save and close Notepad.
echo Never paste the key into the example file or a GitHub commit.
start "" /wait notepad.exe "%CD%\.env"
echo Restart Start.cmd to use your settings. See README.md to check the key.
pause
