#requires -Version 7.0
[Environment]::CurrentDirectory = 'D:\antigravity\Suzhou-Codex-Kit'
Set-Location 'D:\antigravity\Suzhou-Codex-Kit'
& 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffprobe.exe' -v error -show_streams -show_format -of json 'D:\antigravity\Suzhou-Codex-Kit\output\score.wav'
Write-Host "FFPROBE_EXIT=$LASTEXITCODE"
& 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe' -version | Select-Object -First 2
Write-Host "FFMPEG_EXIT=$LASTEXITCODE"
