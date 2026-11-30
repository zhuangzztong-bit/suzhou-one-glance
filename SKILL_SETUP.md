# perspective-illusion 安装和校验

按源仓库 `dotslashsimran/simcraft` 的 `skills/video/perspective-illusion` 制作。锁定提交 `58224d131814572224537fb516b8c5d33dd5fa67`。锁文件记录下载地址、文件哈希和依赖版本。安装在本项目 `.agents/skills/perspective-illusion/`，上游缓存写入 D 盘工程的 `work/upstream/`。

[原始技能文件](https://github.com/dotslashsimran/simcraft/blob/58224d131814572224537fb516b8c5d33dd5fa67/skills/video/perspective-illusion/SKILL.md) · [模板目录](https://github.com/dotslashsimran/simcraft/tree/58224d131814572224537fb516b8c5d33dd5fa67/skills/video/perspective-illusion/templates) · [MIT 许可证](https://github.com/dotslashsimran/simcraft/blob/58224d131814572224537fb516b8c5d33dd5fa67/LICENSE) · [Codex 技能目录](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills)

## 项目内安装

从项目根目录运行。用 Git、Node、npm、FFmpeg、FFprobe 和 PowerShell 7 检查环境。资料校验、原声音轨和地图提取脚本使用 Python 3.11 或更新版本。上游模板使用 `three@0.170.0` 与 `playwright@1.60.0`。

~~~powershell
$PSVersionTable.PSVersion
git --version
node --version
npm --version
python --version
ffmpeg -version
ffprobe -version
pwsh -NoProfile -File "./scripts/Setup-PerspectiveIllusion.ps1"
Get-Content -LiteralPath "./.agents/skills/perspective-illusion/SKILL.md" -TotalCount 8
~~~

脚本会确认上游 URL 和指定提交、完整提取技能文件并核对锁文件内 SHA-256。若已存在同名技能，先核对哈希，同一版本可直接复用。内容不同则保留，并把核对失败和文件路径报给制作任务。需要采用锁定版本时可在干净的 D 盘项目目录继续，或从已核验的上游缓存直接读取。新会话可显式选用 `$perspective-illusion`。当前会话可直接读取项目中的技能及模板继续制作。迁移或复制源码时随工程保留 MIT 声明。

## 在 Windows 做一次模板烟测

把模板放进一个空的 D 盘临时目录。原模板的快渲染命令默认时长、画幅、后端参数是上游演示用设置。这里直接验证浏览器接口，用项目自带脚本调用实际渲染函数。

~~~powershell
$project = (Get-Location).Path
$skill = Join-Path $project '.agents/skills/perspective-illusion'
$smoke = Join-Path $project 'work/upstream/smoke'
$cache = Join-Path $project 'work/npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $project 'work/browser'
$env:npm_config_cache = $cache
$env:TEMP = Join-Path $project 'work/temp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $smoke,$env:TEMP | Out-Null
Copy-Item -Path (Join-Path $skill 'templates/*') -Destination $smoke -Recurse
Copy-Item -LiteralPath './scripts/smoke_upstream.mjs' -Destination $smoke
Push-Location -LiteralPath $smoke
try {
    '{"name":"suzhou-upstream-smoke","private":true,"type":"module"}' | Set-Content -LiteralPath 'package.json' -Encoding UTF8
    npm install --ignore-scripts --save-exact --no-audit --no-fund three@0.170.0 playwright@1.60.0
    if ($LASTEXITCODE -ne 0) { throw '模板依赖安装失败' }
    npx --no-install playwright install chromium
    if ($LASTEXITCODE -ne 0) { throw 'Chromium 安装失败' }
    node ./smoke_upstream.mjs
    if ($LASTEXITCODE -ne 0) { throw '浏览器烟测失败' }
} finally {
    Pop-Location
}
~~~

也可在运行 `node ./smoke_upstream.mjs` 前，把 `CHROMIUM_EXECUTABLE_PATH` 指向机器已安装的 Chrome/Chromium 可执行文件。WebGL 初始化失败时，先查看具体控制台、显卡和后端状态。可以设 `WEBGL_SOFTWARE=1` 重跑低分辨率烟测。脚本应输出 WebGL2、实际 renderer、canvas 内部分辨率与探针点数，并保存 `smoke-upstream.png`。自行打开截图检查有实际图像。正式渲染结合机器可用的 GPU 后端与样帧耗时。

## 适配苏州分镜

- 阅读 `SKILL.md`、`reference.md` 与 `templates/scramble_night.html`。重用颜色、法线与深度、纯色、阴影遮罩、末端合成和多采样钩子。`street_plus.html` 补充较干净的光色表达。保留上游来源及许可证。
- 从模板抽取技术部分，创建苏州的建筑、水、相机和声音。用 `TIMELINE.json` 定义片首至片尾的时间。替换默认循环、16:9、10 秒设置、演示对象和 `--use-angle=metal`。Windows 上先验证默认 ANGLE 或可用显卡后端。
- 原 `render_fast.mjs` 的 `--to=15` 只调时长。输出尺寸还涉及 HTML/CSS、camera aspect、render targets、Playwright viewport、FFmpeg 参数。按 `TECHNICAL_SPEC.md` 全链同步。这次拍摄从首帧到末帧，独立采样时钳制在片长范围。
- 可用 `scripts/blink_map.py` 和安装脚本带出的 `motion_check.py` 辅助复查。前者需 NumPy 和 Pillow。后者默认只抽帧与查较长冻帧，项目验收还需要读回真实帧数、时间戳及逐段画面。
- 网络不可用时先从缓存查锁定提交。确实缺上游时，可以用规范中的四层管线搭建白模继续。按实际情况记录技能安装与适配证据，在成片验收中保留缺项。
