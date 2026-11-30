#requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
node ./tools/render.mjs --mode=stills --scale=1 --samples=4
node ./tools/render.mjs --mode=repro
foreach ($f in @('0000','0450','0840')) {
  $a = (Get-FileHash "reports/stills/frame_$f.png" -Algorithm SHA256).Hash
  $b = (Get-FileHash "work/repro/frame_$f.png" -Algorithm SHA256).Hash
  Write-Host "frame_$f exactMatch=$($a -eq $b)"
}
