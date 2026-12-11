@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "TARGET_VBS=%~dp0start-dashboard-background.vbs"
set "SHORTCUT_PATH=%STARTUP_DIR%\AI-News-Intelligence.lnk"
set "DESKTOP_SHORTCUT=%USERPROFILE%\Desktop\AI News Intelligence.lnk"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$s1 = $ws.CreateShortcut('%SHORTCUT_PATH%'); $s1.TargetPath = 'wscript.exe'; $s1.Arguments = '\"%TARGET_VBS%\"'; $s1.WorkingDirectory = '%~dp0'; $s1.Save(); " ^
  "$s2 = $ws.CreateShortcut('%DESKTOP_SHORTCUT%'); $s2.TargetPath = 'http://127.0.0.1:3200'; $s2.Save();"

echo.
echo [OK] Da cai dat tu dong khoi dong cung Windows!
echo  - Startup: %SHORTCUT_PATH%
echo  - Desktop shortcut: %DESKTOP_SHORTCUT%
echo.
echo Dang bat chay nen ngay bay gio...
wscript.exe "%TARGET_VBS%"
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:3200
echo Hoan tat! Tu gio ban chi can mo http://127.0.0.1:3200 bat cu luc nao.
pause
