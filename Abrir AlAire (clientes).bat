@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Falta instalar: abre una terminal aqui y ejecuta  npm install
  pause
  exit /b 1
)
rem version de clientes: musica con Spotify
set SL_EDICION=clientes
start "" "node_modules\electron\dist\electron.exe" .
