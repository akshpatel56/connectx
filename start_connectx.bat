@echo off
title ConnectX Launcher
echo Starting ConnectX Backend (Django + Daphne ASGI on :8000)...
start "ConnectX Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\daphne.exe -b 127.0.0.1 -p 8000 connectx.asgi:application"

echo Starting ConnectX Frontend (React + Vite on :5173)...
start "ConnectX Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

timeout /t 3 /nobreak >nul
start http://localhost:5173
echo ConnectX is running at http://localhost:5173
