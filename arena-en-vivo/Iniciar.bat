@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js. Instalalo desde https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
:otra
node servidor.mjs
if %errorlevel%==2 pause & exit /b
echo Se cerro el juego. Lo vuelvo a abrir en 3 segundos...
set NO_ABRIR=1
ping -n 4 127.0.0.1 >nul
goto otra
