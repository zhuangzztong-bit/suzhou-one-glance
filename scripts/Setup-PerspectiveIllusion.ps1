#requires -Version 7.0
[CmdletBinding()]
param(
    [string]$ProjectRoot = (Join-Path $PSScriptRoot '..')
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$project = (Resolve-Path -LiteralPath $ProjectRoot).ProviderPath
$lockPath = Join-Path $PSScriptRoot '../data/simcraft.lock.json'
$lock = Get-Content -LiteralPath $lockPath -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable
$pin = $lock.commit
$skillTarget = Join-Path $project '.agents/skills/perspective-illusion'
$upstream = Join-Path $project 'work/upstream'
$checkout = Join-Path $upstream 'simcraft'

function Assert-SkillHashes([string]$Folder) {
    foreach ($entry in $lock.sha256.GetEnumerator()) {
        $file = Join-Path $Folder $entry.Key
        $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
        if ($actual -ine $entry.Value) {
            throw "技能文件哈希不符 $file"
        }
    }
}

if (Test-Path -LiteralPath $skillTarget) {
    Assert-SkillHashes -Folder $skillTarget
    Write-Output "Verified $pin at $skillTarget"
    return
}

New-Item -ItemType Directory -Force -Path $upstream | Out-Null
if (-not (Test-Path -LiteralPath $checkout)) {
    git clone --quiet --filter=blob:none --no-checkout --depth 1 $lock.repository $checkout
    if ($LASTEXITCODE -ne 0) { throw 'GitHub 克隆失败。查看 Git 输出再重试。' }
}
$origin = git -C $checkout remote get-url origin
if ($LASTEXITCODE -ne 0 -or $origin -ne $lock.repository) {
    throw "上游缓存不是本项目锁定的仓库 $checkout"
}

git -C $checkout cat-file -e "$pin^{commit}" 2>$null
if ($LASTEXITCODE -ne 0) {
    git -C $checkout fetch --depth 1 origin $pin
    if ($LASTEXITCODE -ne 0) { throw "无法取得锁定提交 $pin" }
}
$foundCommit = git -C $checkout rev-parse "$pin^{commit}"
if ($LASTEXITCODE -ne 0 -or $foundCommit -ne $pin) {
    throw "校验提交失败 $pin"
}

$stage = Join-Path $upstream ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
$archive = Join-Path $stage 'skill.zip'
$payload = Join-Path $stage 'payload'
$motionPath = 'skills/video/vox-explainer/scripts/motion_check.py'
git -C $checkout archive --format=zip "--output=$archive" $pin -- LICENSE $lock.path $motionPath
if ($LASTEXITCODE -ne 0) { throw "提取技能文件失败 $pin" }
Expand-Archive -LiteralPath $archive -DestinationPath $payload

$skillSource = Join-Path $payload $lock.path
Copy-Item -LiteralPath (Join-Path $payload 'LICENSE') -Destination (Join-Path $skillSource 'LICENSE')
Assert-SkillHashes -Folder $skillSource

$diagnostics = Join-Path $upstream "diagnostics-$($pin.Substring(0, 12))"
New-Item -ItemType Directory -Force -Path $diagnostics | Out-Null
Copy-Item -LiteralPath (Join-Path $payload $motionPath) -Destination $diagnostics
$skillParent = Split-Path -Parent $skillTarget
New-Item -ItemType Directory -Force -Path $skillParent | Out-Null
$sourcePath = (Resolve-Path -LiteralPath $skillSource).ProviderPath
$targetParent = (Resolve-Path -LiteralPath $skillParent).ProviderPath
$projectPrefix = [IO.Path]::TrimEndingDirectorySeparator($project) + [IO.Path]::DirectorySeparatorChar
foreach ($candidate in @($sourcePath, $targetParent)) {
    if (-not $candidate.StartsWith($projectPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "路径超出项目范围 $candidate"
    }
}

[IO.Directory]::Move($sourcePath, $skillTarget)
Write-Output "Installed and verified $pin at $skillTarget"
Write-Output "Optional upstream diagnostic at $diagnostics"
