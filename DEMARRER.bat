@echo off
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramW6432%\nodejs;%LocalAppData%\Programs\nodejs;%APPDATA%\npm"
if not exist server.js goto nozip
where node >nul 2>nul
if errorlevel 1 goto nonode
if exist node_modules\ws if exist node_modules\electron\dist\electron.exe goto run
echo Installation, patiente quelques minutes...
call npm install
if errorlevel 1 goto fail
:run
start "Serveur ARENA DUEL" cmd /k node server.js
timeout /t 3 >nul
call npm run launcher
if errorlevel 1 goto fail
exit /b
:nozip
echo Extrais d'abord TOUT le zip : clic droit puis Extraire tout.
goto fail
:nonode
echo Node.js est absent. Installe la version LTS depuis https://nodejs.org puis relance.
:fail
echo.
echo ECHEC. Fais une capture de cette fenetre.
pause
