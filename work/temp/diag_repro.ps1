#requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
$ff = 'D:\antigravity\apps\ffmpeg\current\bin\ffmpeg.exe'

New-Item -ItemType Directory -Force -Path 'work/temp/mp4_decoded' | Out-Null
foreach ($f in @(0, 120, 450, 540, 750, 840, 899)) {
  $outImg = "work/temp/mp4_decoded/mp4_f$($f.ToString('0000')).png"
  $vf = "select=eq(n\,$f)"
  & $ff -hide_banner -loglevel error -y -i 'output/suzhou-one-glance.mp4' -vf $vf -fps_mode passthrough -frames:v 1 $outImg
}
Get-ChildItem 'work/temp/mp4_decoded' | Select-Object Name, Length

# Compare work/frames/frame_0840.png vs reports/stills/frame_0840.png vs work/repro/frame_0840.png!
Write-Host "=== SSIM frames vs stills on 840 ==="
& $ff -hide_banner -i 'work/frames/frame_0840.png' -i 'reports/stills/frame_0840.png' -lavfi '[0:v][1:v]ssim' -f null - 2>&1 | Select-String 'SSIM'
Write-Host "=== SSIM repro vs stills on 840 ==="
& $ff -hide_banner -i 'work/repro/frame_0840.png' -i 'reports/stills/frame_0840.png' -lavfi '[0:v][1:v]ssim' -f null - 2>&1 | Select-String 'SSIM'
Write-Host "=== File sizes & timestamps ==="
Get-Item 'work/frames/frame_0840.png','reports/stills/frame_0840.png','work/repro/frame_0840.png' | Select-Object FullName, Length, LastWriteTime
