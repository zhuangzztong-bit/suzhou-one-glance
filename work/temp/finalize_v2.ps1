$ErrorActionPreference = "Stop"
Set-Location "D:\antigravity\Suzhou-Codex-Kit"
$ff = "D:\antigravity\apps\ffmpeg\current\bin\ffmpeg.exe"

Write-Host "=== 1. Encoding 1080x540 preview ==="
& $ff -hide_banner -y -framerate 60 -start_number 0 -i "work/frames/frame_%04d.png" -i "output/score.wav" `
  -map 0:v:0 -map 1:a:0 `
  -vf "scale=1080:540:flags=lanczos:in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1" `
  -c:v libx264 -preset fast -crf 20 -threads 8 -r 60 -fps_mode cfr -frames:v 900 `
  -c:a aac -b:a 192k -ar 48000 -ac 2 `
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -t 15 -movflags +faststart `
  "work/preview/suzhou-preview.mp4"

Write-Host "=== 2. Running deterministic repro (f0, f450, f840) ==="
node ./tools/render.mjs --mode=repro

Write-Host "=== 3. Running full 8-check acceptance suite ==="
node ./tools/check.mjs

Write-Host "=== 4. Decoding verification frames from final MP4 ==="
New-Item -ItemType Directory -Force "work/temp/decoded_v2" | Out-Null
& $ff -hide_banner -y -i "output/suzhou-one-glance.mp4" `
  -vf "select=eq(n\,0)+eq(n\,120)+eq(n\,210)+eq(n\,450)+eq(n\,540)+eq(n\,750)+eq(n\,840)+eq(n\,899)" `
  -fps_mode vfr "work/temp/decoded_v2/dec_%02d.png"

Write-Host "=== DONE ==="
Get-ChildItem "output/suzhou-one-glance.mp4", "work/preview/suzhou-preview.mp4", "output/score.wav" | Select-Object Name, Length, LastWriteTime
