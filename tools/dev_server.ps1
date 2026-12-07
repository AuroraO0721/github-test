[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { $Host.UI.RawUI.WindowTitle = '夜班 · 24H 便利店 网页调试服务' } catch {}

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '正在启动本地网页调试服务（平时游玩直接双击根目录的 夜班.exe 即可）...' -ForegroundColor Cyan
Write-Host '游玩或调试期间请保持此窗口开启，关闭窗口即可停止服务。'
Write-Host ''

if (Get-Command node -ErrorAction SilentlyContinue) {
    Start-Job -ScriptBlock { Start-Sleep -Seconds 1; Start-Process 'http://localhost:8000/' } | Out-Null
    & node (Join-Path $PSScriptRoot 'serve.js') 8000
    exit $LASTEXITCODE
}

if (Get-Command py -ErrorAction SilentlyContinue) {
    Start-Job -ScriptBlock { Start-Sleep -Seconds 1; Start-Process 'http://localhost:8000/' } | Out-Null
    & py -m http.server 8000 --bind 127.0.0.1
    exit $LASTEXITCODE
}

if (Get-Command python -ErrorAction SilentlyContinue) {
    Start-Job -ScriptBlock { Start-Sleep -Seconds 1; Start-Process 'http://localhost:8000/' } | Out-Null
    & python -m http.server 8000 --bind 127.0.0.1
    exit $LASTEXITCODE
}

Write-Host '未检测到 Node.js 或 Python，改为直接打开 index.html ...' -ForegroundColor Yellow
Start-Process (Join-Path $Root 'index.html')
