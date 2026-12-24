@echo off
rem The same as "npm start", and then opens the website in your browser.
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js first, from https://nodejs.org & pause & exit /b)
title PDF Bully
node server\server.mjs --open
pause
