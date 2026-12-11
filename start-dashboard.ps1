$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$bun = Get-Command bun.exe -ErrorAction SilentlyContinue
if (-not $bun) { $bun = Get-Item -LiteralPath "$env:USERPROFILE\.bun\bin\bun.exe" -ErrorAction SilentlyContinue }
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { $node = Get-Item -LiteralPath 'F:\nodejs\node-v22.14.0-win-x64\node.exe' -ErrorAction SilentlyContinue }

$runtime = if ($bun) { if ($bun.Source) { $bun.Source } else { $bun.FullName } }
elseif ($node) { if ($node.Source) { $node.Source } else { $node.FullName } }
else { throw 'Không tìm thấy Bun hoặc Node.js trên máy.' }

$port = if ($env:NEWS_DASHBOARD_PORT) { $env:NEWS_DASHBOARD_PORT } else { 3200 }
$url = "http://127.0.0.1:$port"

$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listener) {
    Write-Host "AI News Intelligence Dashboard đang chạy sẵn tại $url"
    Start-Process $url
    exit 0
}

Write-Host "Đang khởi động AI News Intelligence Dashboard tại $url ..."
Start-Job -ScriptBlock {
    param($u)
    Start-Sleep -Seconds 2
    Start-Process $u
} -ArgumentList $url | Out-Null

& $runtime 'src/server.js'
