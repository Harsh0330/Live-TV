@echo off
title StreamPulse IPTV Server
cd /d "%~dp0"

REM Stop any stale listener on port 4173 so EADDRINUSE never happens
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4173 " ^| findstr "LISTENING"') do (
  taskkill /PID %%a /F >nul 2>&1
)

echo Starting StreamPulse IPTV Server...
start /B "" node server.mjs

REM Wait until server is ready and channels are loaded before opening browser
powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4173/api/meta' -TimeoutSec 3; if ($r.StatusCode -eq 200) { break } } catch {}; Start-Sleep -Milliseconds 500 }"

start "" "http://127.0.0.1:4173"
echo StreamPulse IPTV is running at http://127.0.0.1:4173
echo Keep this window open while watching. Press Ctrl+C to stop.
cmd /k
