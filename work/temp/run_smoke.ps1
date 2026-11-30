#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$project = 'D:\antigravity\Suzhou-Codex-Kit'
Set-Location $project

$skill = Join-Path $project '.agents/skills/perspective-illusion'
$smoke = Join-Path $project 'work/upstream/smoke'
$cache = Join-Path $project 'work/npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $project 'work/browser'
$env:npm_config_cache = $cache
$env:TEMP = Join-Path $project 'work/temp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $smoke,$cache,$env:TEMP,'work/reference' | Out-Null

# Detect local Chrome / Edge first
$chromeCandidates = @(
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
)
$foundBrowser = $chromeCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
Write-Host "Detected system browser: $foundBrowser"

Copy-Item -Path (Join-Path $skill 'templates/*') -Destination $smoke -Recurse -Force
Copy-Item -LiteralPath './scripts/smoke_upstream.mjs' -Destination $smoke -Force

Push-Location -LiteralPath $smoke
try {
  '{"name":"suzhou-upstream-smoke","private":true,"type":"module"}' | Set-Content -LiteralPath 'package.json' -Encoding UTF8
  npm install --ignore-scripts --save-exact --no-audit --no-fund three@0.170.0 playwright@1.60.0
  if ($LASTEXITCODE -ne 0) { throw '模板依赖安装失败' }
  if ($foundBrowser) {
    $env:CHROMIUM_EXECUTABLE_PATH = $foundBrowser
  } else {
    npx --no-install playwright install chromium
    if ($LASTEXITCODE -ne 0) { throw 'Chromium 安装失败' }
  }
  Write-Host "Running smoke_upstream.mjs..."
  node ./smoke_upstream.mjs
  if ($LASTEXITCODE -ne 0) { throw '浏览器烟测失败' }
} finally {
  Pop-Location
}
