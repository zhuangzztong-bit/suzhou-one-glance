#requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
$ff = 'D:\antigravity\apps\ffmpeg\current\bin\ffmpeg.exe'

Write-Host "=== Running full npm run check ==="
npm run check
if ($LASTEXITCODE -ne 0) { throw "npm run check failed" }

Write-Host "=== Extracting decoded frames from output/suzhou-one-glance.mp4 ==="
New-Item -ItemType Directory -Force -Path 'work/temp/mp4_decoded' | Out-Null
foreach ($f in @(0, 120, 450, 540, 750, 840, 899)) {
  $outImg = "work/temp/mp4_decoded/mp4_f$($f.ToString('0000')).png"
  & $ff -hide_banner -loglevel error -y -i 'output/suzhou-one-glance.mp4' -vf "select=eq(n\,$f)" -fps_mode passthrough -frames:v 1 $outImg
}
Get-ChildItem 'work/temp/mp4_decoded' | Select-Object Name, Length

Write-Host "=== Checking optional upstream motion_check.py ==="
$mc = 'work/upstream/diagnostics-58224d131814/motion_check.py'
if (Test-Path $mc) {
  $env:PATH = "D:\antigravity\apps\ffmpeg\current\bin;$env:PATH"
  python -B $mc 'output/suzhou-one-glance.mp4' 2>&1 | Select-Object -First 30
}
