@echo off
title Grandmaster 3D Chess Server
cd /d "%~dp0"
set "NODE_BIN=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE_BIN=C:\Program Files\nodejs\node.exe"
  ) else (
    echo Node.js was not found. Please install Node.js from https://nodejs.org
    pause
    exit /b 1
  )
)

powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/api/health -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  echo 3D Chess server is already running! Opening http://localhost:3000 ...
  start "" http://localhost:3000
  timeout /t 3 >nul
  exit /b 0
)

echo Starting Grandmaster 3D Chess on http://localhost:3000 ...
start "" http://localhost:3000
"%NODE_BIN%" server/index.js
pause
