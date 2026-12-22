@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.kb-lock" goto install
fc /b "package-lock.json" "node_modules\.kb-lock" >nul
if not errorlevel 1 goto verify
:install
call npm ci --no-fund
if errorlevel 1 goto failed
copy /Y "package-lock.json" "node_modules\.kb-lock" >nul
:verify
call npm run build
if errorlevel 1 goto failed
call npx playwright install chromium
if errorlevel 1 goto failed
call npm test
if errorlevel 1 goto failed
echo Build and tests passed.
pause
exit /b 0
:failed
echo Tests or setup failed. Check the details above.
pause
exit /b 1
