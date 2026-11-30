#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$appDir = 'D:\antigravity\apps\ffmpeg'
$dlDir = 'D:\antigravity\downloads'
New-Item -ItemType Directory -Force -Path $appDir, $dlDir | Out-Null
$zip81 = Join-Path $dlDir 'ffmpeg-n8.1-win64-gpl.zip'
Write-Host "Downloading ffmpeg-n8.1-latest-win64-gpl-8.1.zip..."
curl.exe -L --fail --retry 2 --connect-timeout 20 --max-time 240 -o $zip81 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/latest/ffmpeg-n8.1-latest-win64-gpl-8.1.zip'
if ($LASTEXITCODE -ne 0) { throw "curl failed with $LASTEXITCODE" }
Get-Item $zip81 | Select-Object FullName, Length
Expand-Archive -Path $zip81 -DestinationPath $appDir -Force
$ff = Get-ChildItem $appDir -Filter 'ffmpeg.exe' -Recurse | Select-Object -First 1
$ffp = Get-ChildItem $appDir -Filter 'ffprobe.exe' -Recurse | Select-Object -First 1
Write-Host "ffmpeg=$($ff.FullName)"
& $ff.FullName -version | Select-Object -First 2
Write-Host "FFMPEG_EXIT=$LASTEXITCODE"
& $ffp.FullName -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "FFPROBE_EXIT=$LASTEXITCODE"
