#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$binDir = 'D:\antigravity\apps\ffmpeg\current\bin'
New-Item -ItemType Directory -Force -Path $binDir | Out-Null

# 1. Place verified ffmpeg.exe
Copy-Item -LiteralPath 'D:\antigravity\apps\pyffmpeg\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe' -Destination (Join-Path $binDir 'ffmpeg.exe') -Force

# 2. Install ffprobe-static into D:\antigravity\apps\ffprobe-pkg via npm (fast!)
$pkgDir = 'D:\antigravity\apps\ffprobe-pkg'
New-Item -ItemType Directory -Force -Path $pkgDir | Out-Null
Push-Location $pkgDir
try {
  '{"name":"ffprobe-helper","private":true}' | Set-Content -LiteralPath 'package.json' -Encoding UTF8
  $env:npm_config_cache = 'D:\antigravity\Suzhou-Codex-Kit\work\npm-cache'
  npm install --no-audit --no-fund ffprobe-static --registry=https://registry.npmmirror.com
} finally {
  Pop-Location
}
$ffpSrc = Get-ChildItem $pkgDir -Filter 'ffprobe.exe' -Recurse | Select-Object -First 1
if (!$ffpSrc) { throw "ffprobe.exe not found in $pkgDir" }
Copy-Item -LiteralPath $ffpSrc.FullName -Destination (Join-Path $binDir 'ffprobe.exe') -Force

Write-Host "=== Testing BOTH ffmpeg.exe & ffprobe.exe in $binDir ==="
& (Join-Path $binDir 'ffmpeg.exe') -version | Select-Object -First 1
Write-Host "FFMPEG_EXIT=$LASTEXITCODE"
& (Join-Path $binDir 'ffprobe.exe') -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "FFPROBE_EXIT=$LASTEXITCODE"
