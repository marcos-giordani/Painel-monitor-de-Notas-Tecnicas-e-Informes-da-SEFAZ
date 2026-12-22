@echo off
rem Abre o Painel de NTs. Se o servidor ainda nao estiver rodando, inicia (janela minimizada).
cd /d "%~dp0"
powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1',8787)).Close(); exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Painel NT" /min cmd /c "node servidor.js"
  timeout /t 3 /nobreak >nul
)
start "" "http://localhost:8787"
