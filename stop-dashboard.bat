@echo off
chcp 65001 >nul
echo Dang dung AI News Intelligence Dashboard (port 3200)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$conns = Get-NetTCPConnection -LocalPort 3200 -State Listen -ErrorAction SilentlyContinue; " ^
  "foreach ($c in $conns) { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue; Write-Host 'Da dung PID:' $c.OwningProcess }"
echo Hoan tat!
pause
