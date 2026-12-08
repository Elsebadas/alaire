@echo off
rem Prepara node_modules\electron\dist\AlAire.exe: una copia de electron.exe con el nombre y el logo de AlAire,
rem para que en la barra de tareas y en el Administrador de tareas salga «AlAire» y no «Electron».
rem Solo para abrir la app desde esta carpeta (la app instalada ya trae su AlAire.exe). Deja en EXE cuál usar.
set "D=node_modules\electron\dist"
set "EXE=%D%\electron.exe"
set "RC=node_modules\electron-winstaller\vendor\rcedit.exe"
fc /b "%D%\version" "%D%\alaire-version" >nul 2>&1
if errorlevel 1 if exist "%RC%" (
  copy /y "%D%\electron.exe" "%D%\AlAire.exe" >nul 2>&1 && "%RC%" "%D%\AlAire.exe" --set-icon "public\alaire.ico" --set-version-string FileDescription AlAire --set-version-string ProductName AlAire --set-version-string InternalName AlAire --set-version-string OriginalFilename AlAire.exe && copy /y "%D%\version" "%D%\alaire-version" >nul
)
if exist "%D%\AlAire.exe" if exist "%D%\alaire-version" set "EXE=%D%\AlAire.exe"
