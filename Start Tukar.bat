@echo off
title Tukar
cd /d "%~dp0"
where node >nul 2>nul || (echo Tukar needs Node.js. Install it from https://nodejs.org and try again. & pause & exit /b 1)
start "" http://localhost:8130
node server.mjs
pause
