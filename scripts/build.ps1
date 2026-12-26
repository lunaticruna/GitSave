# GitSave 生产构建并本地预览（Windows PowerShell）
# 用法：powershell -ExecutionPolicy Bypass -File .\scripts\build.ps1 [-Serve]

param([switch]$Serve)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $Parent -Parent)

Write-Host "==> 类型检查 + 生产构建" -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "构建产物在 dist\，可部署到任意静态托管（GitHub Pages 见 .github\workflows\deploy.yml）" -ForegroundColor Green

if ($Serve) {
  Write-Host "==> 本地预览" -ForegroundColor Cyan
  npm run preview
}
