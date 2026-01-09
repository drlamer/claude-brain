# Claude Brain - Quick Update Script
# Run this after making changes: .\update.ps1

Write-Host "Building Claude Brain..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Packaging..." -ForegroundColor Cyan
npm run package
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "Installing..." -ForegroundColor Cyan
code --install-extension "claude-brain-0.1.0.vsix" --force

Write-Host ""
Write-Host "Done! Reload VS Code (Ctrl+Shift+P -> Reload Window)" -ForegroundColor Green
