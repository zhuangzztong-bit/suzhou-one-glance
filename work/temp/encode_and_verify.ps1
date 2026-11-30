#requires -Version 7.0
$ErrorActionPreference = 'Stop'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
$ff = 'D:\antigravity\apps\ffmpeg\current\bin\ffmpeg.exe'
$ffp = 'D:\antigravity\apps\ffmpeg\current\bin\ffprobe.exe'
$env:FFMPEG = $ff
$env:FFPROBE = $ffp

Write-Host "=== [1/4] Encoding final 2160x1080 60fps MP4 from 900 verified PNGs ==="
$partMp4 = 'output/suzhou-one-glance.part.mp4'
$finalMp4 = 'output/suzhou-one-glance.mp4'
if (Test-Path $partMp4) { Remove-Item -Force $partMp4 }
& $ff -hide_banner -y -framerate 60 -start_number 0 -i 'work/frames/frame_%04d.png' -i 'output/score.wav' -map 0:v:0 -map 1:a:0 -vf 'scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1' -c:v libx264 -preset slow -crf 16 -threads 8 -r 60 -fps_mode cfr -frames:v 900 -c:a aac -b:a 256k -ar 48000 -ac 2 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -t 15 -movflags +faststart $partMp4
if ($LASTEXITCODE -ne 0) { throw "final MP4 encode failed" }
Move-Item -Force $partMp4 $finalMp4

Write-Host "=== [2/4] Encoding 1080x540 60fps preview with audio ==="
New-Item -ItemType Directory -Force -Path 'work/preview' | Out-Null
& $ff -hide_banner -y -framerate 60 -start_number 0 -i 'work/frames/frame_%04d.png' -i 'output/score.wav' -map 0:v:0 -map 1:a:0 -vf 'scale=1080:540:flags=lanczos:in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1' -c:v libx264 -preset fast -crf 20 -threads 8 -r 60 -fps_mode cfr -frames:v 900 -c:a aac -b:a 192k -ar 48000 -ac 2 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -t 15 -movflags +faststart 'work/preview/suzhou-preview.mp4'
if ($LASTEXITCODE -ne 0) { throw "preview encode failed" }

Write-Host "=== [3/4] Running independent 3-frame repro render (0, 450, 840) ==="
node ./tools/render.mjs --mode=repro
if ($LASTEXITCODE -ne 0) { throw "repro render failed" }

Write-Host "=== [4/4] Running full ACCEPTANCE.md mechanical check suite (npm run check) ==="
npm run check
if ($LASTEXITCODE -ne 0) { throw "npm run check failed" }

Write-Host "=== Extracting decoded MP4 frames for final visual inspection ==="
New-Item -ItemType Directory -Force -Path 'work/temp/mp4_decoded_final' | Out-Null
foreach ($f in @(0, 120, 450, 540, 750, 840, 899)) {
  $outImg = "work/temp/mp4_decoded_final/mp4_f$($f.ToString('0000')).png"
  $vf = "select=eq(n\,$f)"
  & $ff -hide_banner -loglevel error -y -i 'output/suzhou-one-glance.mp4' -vf $vf -fps_mode passthrough -frames:v 1 $outImg
}
Get-ChildItem 'work/temp/mp4_decoded_final' | Select-Object Name, Length
Write-Host "=== ALL DONE ==="
