@echo off
rem Starts Nura Quran Lab on Windows. Needs Node.js 20.6 or newer (https://nodejs.org, LTS).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist .env (
  copy env.example .env >nul
  echo Created .env from env.example. No API keys yet, so the AI judges are off.
  echo To add keys run: notepad .env   then restart.
)
echo Open http://localhost:5180   (close this window to stop)
node --env-file=.env server.mjs
pause
