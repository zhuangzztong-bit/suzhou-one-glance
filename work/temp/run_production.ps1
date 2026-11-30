#requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'

Write-Host "=== [1/4] Rendering 1080x540 60fps full-length preview with audio ==="
npm run preview
if ($LASTEXITCODE -ne 0) { throw "preview failed" }

Write-Host "=== [2/4] Rendering 900 full-res 2160x1080 PNG frames + encoding final MP4 ==="
npm run render
if ($LASTEXITCODE -ne 0) { throw "full render failed" }

Write-Host "=== [3/4] Running 3-frame independent determinism re-render (0, 450, 840) ==="
node ./tools/render.mjs --mode=repro
if ($LASTEXITCODE -ne 0) { throw "repro render failed" }

Write-Host "=== [4/4] Running full ACCEPTANCE.md mechanical check suite ==="
npm run check
if ($LASTEXITCODE -ne 0) { throw "check failed" }

Write-Host "=== ALL PRODUCTION & VERIFICATION STEPS PASSED ==="
