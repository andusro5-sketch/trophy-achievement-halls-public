@echo off
cd /d "%~dp0"
rem my-settings.txt is created blank on first run. Fill it in any time, or use the start screen.
rem Never share that file.
start "" http://localhost:3000/grand2.html
echo Starting Trophy ^& Achievement Halls at http://localhost:3000
node server.js
pause
