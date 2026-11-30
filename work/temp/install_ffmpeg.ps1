#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$appDir = 'D:\antigravity\apps\ffmpeg'
$dlDir = 'D:\antigravity\downloads'
New-Item -ItemType Directory -Force -Path $appDir, $dlDir | Out-Null
$zipPath = Join-Path $dlDir 'ffmpeg-release-essentials.zip'

if (!(Test-Path $zipPath)) {
  Write-Host "Downloading official gyan.dev ffmpeg-release-essentials.zip..."
  Invoke-WebRequest -Uri 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip' -OutFile $zipPath -TimeoutSec 180
}
Expand-Archive -Path $zipPath -DestinationPath $appDir -Force
$ff = Get-ChildItem $appDir -Filter 'ffmpeg.exe' -Recurse | Select-Object -First 1
$ffp = Get-ChildItem $appDir -Filter 'ffprobe.exe' -Recurse | Select-Object -First 1
Write-Host "Found ffmpeg: $($ff.FullName)"
Write-Host "Found ffprobe: $($ffp.FullName)"
& $ff.FullName -version | Select-Object -First 2
Write-Host "FFMPEG_EXIT=$LASTEXITCODE"
& $ffp.FullName -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "FFPROBE_EXIT=$LASTEXITCODE"
