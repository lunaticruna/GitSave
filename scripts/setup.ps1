# GitSave 环境检查与依赖安装（Windows PowerShell）
# 用法：powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $Parent -Parent)

Write-Host "==> 检查 Node.js" -ForegroundColor Cyan
try {
  $nodeVersion = (node --version).TrimStart("v")
  $major = [int]($nodeVersion.Split(".")[0])
  Write-Host "Node.js $nodeVersion"
  if ($major -lt 20) {
    Write-Host "需要 Node.js 20.19+ 或 22.12+，请先安装：https://nodejs.org/" -ForegroundColor Red
    exit 1
  }
} catch {
  Write-Host "没有找到 Node.js，请先安装：https://nodejs.org/" -ForegroundColor Red
  exit 1
}

Write-Host "==> 安装依赖" -ForegroundColor Cyan
npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "完成。启动：npm run dev  或  powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1" -ForegroundColor Green
Write-Host "端到端测试需要浏览器：会自动使用本机 Chrome / Edge；也可运行 npx playwright install chromium"
