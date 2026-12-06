@echo off
setlocal
chcp 65001 >nul
title Soul of Waifu (dev)
cd /d "%~dp0"

where pnpm >nul 2>nul
if errorlevel 1 (
  echo [SoW] pnpm not found. Install Node.js LTS + "npm i -g pnpm" first.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [SoW] First run: installing frontend deps...
  call pnpm install
  if errorlevel 1 (
    echo [SoW] pnpm install failed.
    pause
    exit /b 1
  )
)

echo [SoW] Starting Tauri dev (frontend :1420 + Rust backend)...
rem Portable layout: dev writes live next to the repo (app/, logs/, Backups/),
rem never in %APPDATA%. Installed builds do the opposite; see path_resolver.rs.
set SOW_PORTABLE=1
set NO_PROXY=localhost,127.0.0.1,::1
set no_proxy=localhost,127.0.0.1,::1
call pnpm tauri dev --no-dev-server-wait
pause
