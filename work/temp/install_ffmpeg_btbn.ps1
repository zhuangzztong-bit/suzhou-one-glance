#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$appDir = 'D:\antigravity\apps\ffmpeg'
$dlDir = 'D:\antigravity\downloads'
New-Item -ItemType Directory -Force -Path $appDir, $dlDir | Out-Null

# Check if Blender or Python or anything else already has ffmpeg/avcodec, and test fast download from GitHub BtbN release 7.1
Write-Host "=== Testing curl download of BtbN ffmpeg-n7.1-latest-win64-gpl-7.1.zip ==="
$zip71 = Join-Path $dlDir 'ffmpeg-n7.1-win64-gpl.zip'
curl.exe -L --fail --retry 2 --connect-timeout 15 --max-time 180 -o $zip71 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n7.1-latest-win64-gpl-7.1.zip'
if ($LASTEXITCODE -ne 0) { throw "curl failed with $LASTEXITCODE" }
Get-Item $zip71 | Select-Object FullName, Length
Expand-Archive -Path $zip71 -DestinationPath $appDir -Force
$ff = Get-ChildItem $appDir -Filter 'ffmpeg.exe' -Recurse | Select-Object -First 1
$ffp = Get-ChildItem $appDir -Filter 'ffprobe.exe' -Recurse | Select-Object -First 1
Write-Host "ffmpeg=$($ff.FullName)"
& $ff.FullName -version | Select-Object -First 2
Write-Host "FFMPEG_EXIT=$LASTEXITCODE"
& $ffp.FullName -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "FFPROBE_EXIT=$LASTEXITCODE"
