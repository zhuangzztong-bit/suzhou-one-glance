#requires -Version 7.0
Write-Host "PATH entries:"
$env:PATH -split ';' | ForEach-Object { Write-Host "  $_" }
Write-Host "=== Testing ffmpeg via Start-Process with redirected output ==="
$p = Start-Process -FilePath 'D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe' -ArgumentList '-version' -WorkingDirectory 'D:\antigravity\Suzhou-Codex-Kit' -NoNewWindow -Wait -PassThru -RedirectStandardOutput 'D:\antigravity\Suzhou-Codex-Kit\work\temp\ff_out.txt' -RedirectStandardError 'D:\antigravity\Suzhou-Codex-Kit\work\temp\ff_err.txt'
Write-Host "Start-Process EXIT=$($p.ExitCode)"
Get-Content 'D:\antigravity\Suzhou-Codex-Kit\work\temp\ff_out.txt' -TotalCount 3 -ErrorAction SilentlyContinue
Get-Content 'D:\antigravity\Suzhou-Codex-Kit\work\temp\ff_err.txt' -TotalCount 5 -ErrorAction SilentlyContinue
Write-Host "=== Check other ffmpeg binaries ==="
@(
  'C:\Users\13025',
  'D:\Program Files',
  'D:\antigravity',
  'D:\CodexWork',
  'D:\runtime',
  'D:\creator'
) | ForEach-Object {
  if (Test-Path $_) {
    Get-ChildItem $_ -Filter 'ffmpeg.exe' -Recurse -Depth 5 -ErrorAction SilentlyContinue | Select-Object FullName, Length
  }
}
