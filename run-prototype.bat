@echo off
setlocal

REM ============================================================
REM  Webfos planner prototype launcher
REM   1) kill any process holding the port
REM   2) npm install
REM   3) npm run build
REM   4) npm run preview  (http://localhost:30032)
REM  (ASCII only: Korean text breaks cmd.exe batch parsing)
REM ============================================================

set "PORT=30032"
cd /d "%~dp0"

echo.
echo [1/4] Killing any process on port %PORT% ...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
    echo     - killing PID %%a
    taskkill /F /PID %%a >nul 2>&1
)

echo.
echo [2/4] Installing dependencies (npm install) ...
call npm install --no-fund --no-audit
if errorlevel 1 (
    echo [ERROR] npm install failed. Aborting.
    pause
    exit /b 1
)

echo.
echo [3/4] Building (npm run build) ...
call npm run build
if errorlevel 1 (
    echo [ERROR] build failed. Aborting.
    pause
    exit /b 1
)

echo.
echo [4/4] Starting preview server at http://localhost:%PORT%
echo     (press Ctrl+C in this window to stop)
echo.
call npm run preview -- --port %PORT% --host

endlocal
