@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Falta instalar: abre una terminal aqui y ejecuta  npm install
  pause
  exit /b 1
)
rem tu versión: música con ytm-rs (la de clientes usa Spotify)
set SL_EDICION=mio
start "" "node_modules\electron\dist\electron.exe" .
