$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { $Host.UI.RawUI.WindowTitle = '打包《夜班 · 24H 便利店》桌面版 EXE' } catch {}

$Root = Split-Path -Parent $PSScriptRoot
$ExeDir = Join-Path $PSScriptRoot 'exe'
$OutExe = Join-Path $Root '夜班.exe'

if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    Write-Host '错误：未检测到 Go 编译器，无法打包 EXE。' -ForegroundColor Red
    exit 1
}

Push-Location $ExeDir
try {
    Write-Host '[1/2] 正在打包实拍贴图、商品包装、宁波电台、图标与高分屏清单...' -ForegroundColor Cyan
    & go run ./cmd/pack
    if ($LASTEXITCODE -ne 0) {
        Write-Host '错误：打包资源失败！' -ForegroundColor Red
        exit $LASTEXITCODE
    }

    Write-Host '[2/2] 正在编译单文件版 夜班.exe ...' -ForegroundColor Cyan
    $env:CGO_ENABLED = '0'
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    & go build -trimpath -ldflags='-H windowsgui -s -w' -o $OutExe .
    if ($LASTEXITCODE -ne 0) {
        Write-Host '错误：编译 夜班.exe 失败！' -ForegroundColor Red
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

$sizeMB = [Math]::Round((Get-Item $OutExe).Length / 1MB, 2)
Write-Host ''
Write-Host '====================================================' -ForegroundColor Green
Write-Host "  打包完成！已生成独立程序：$OutExe ($sizeMB MB)" -ForegroundColor Green
Write-Host '  直接双击即可原生暗黑窗口开玩，支持 F11 无边框全屏。' -ForegroundColor Green
Write-Host '  可直接发给朋友，无需安装 Node / Python / 额外 DLL。' -ForegroundColor Green
Write-Host '====================================================' -ForegroundColor Green
