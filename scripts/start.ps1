# GitSave 启动开发服务器（Windows PowerShell）
# 用法：powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $Parent -Parent)

if (-not (Test-Path "node_modules")) {
  Write-Host "还没有安装依赖，先运行 scripts\setup.ps1" -ForegroundColor Yellow
  exit 1
}

Write-Host "==> 启动开发服务器（Ctrl+C 停止）" -ForegroundColor Cyan
npm run dev
