@echo off
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramW6432%\nodejs;%LocalAppData%\Programs\nodejs;%APPDATA%\npm"
call npm install
if errorlevel 1 goto end
call npm run build:win
:end
pause
