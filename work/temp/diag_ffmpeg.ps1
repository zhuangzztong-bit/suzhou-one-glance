#requires -Version 7.0
Write-Host "=== DLLs in D:\ ==="
Get-ChildItem 'D:\' -Filter '*.dll' -ErrorAction SilentlyContinue | Select-Object Name, Length
Write-Host "=== ffmpeg bin contents ==="
Get-ChildItem 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin' -ErrorAction SilentlyContinue | Select-Object Name, Length
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
$env:PATH = 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin;C:\Windows\System32;C:\Windows'
& 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffprobe.exe' -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "CLEAN_PATH_FFPROBE_EXIT=$LASTEXITCODE"
