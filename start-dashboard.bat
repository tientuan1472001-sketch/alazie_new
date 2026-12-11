@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang khoi dong AI News Intelligence Dashboard tai http://127.0.0.1:3200 ...
start "" http://127.0.0.1:3200
if exist "%USERPROFILE%\.bun\bin\bun.exe" (
    "%USERPROFILE%\.bun\bin\bun.exe" run src\server.js
) else if exist "F:\nodejs\node-v22.14.0-win-x64\node.exe" (
    "F:\nodejs\node-v22.14.0-win-x64\node.exe" src\server.js
) else (
    bun run src\server.js
)
pause
