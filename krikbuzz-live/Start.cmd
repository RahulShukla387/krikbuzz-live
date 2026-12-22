@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto missing
where npm >nul 2>&1
if errorlevel 1 goto missing
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=13?0:1)"
if errorlevel 1 goto missing
if not exist ".env" copy /Y ".env.example" ".env" >nul
if not exist "node_modules\.kb-lock" goto install
fc /b "package-lock.json" "node_modules\.kb-lock" >nul
if not errorlevel 1 goto build
:install
echo Installing project dependencies. Internet access is required.
call npm ci --no-fund
if errorlevel 1 goto failed
copy /Y "package-lock.json" "node_modules\.kb-lock" >nul
:build
echo Building the web app...
call npm run build
if errorlevel 1 goto failed
echo Production needs MONGODB_URI and JWT_SECRET. Check /api/ready after the first ball.
echo Starting the database. The first run downloads MongoDB.
echo Open the local address printed below when the server is ready. Press Ctrl+C to stop.
node server\src\main.js
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Node.js 24 LTS with npm and run Start.cmd again.
pause
exit /b 1
:failed
echo Startup failed. Read the error above and the troubleshooting section of README.md.
pause
exit /b 1
