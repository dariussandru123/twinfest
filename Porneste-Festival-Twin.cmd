@echo off
setlocal
cd /d "%~dp0"
title Festival Twin - localhost
rem Isolate the demo from any global model override, only in this CMD session.
set "OPENROUTER_MODEL=openai/gpt-6.3-astra"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Este necesar Node.js 22 sau mai nou.
  pause
  exit /b 1
)
if exist "node_modules\esbuild\package.json" (
  node build.mjs --dev --open
) else (
  node server.mjs --open
)
if errorlevel 1 pause
