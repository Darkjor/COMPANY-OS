@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js. Instalalo desde https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
node servidor.mjs
pause
