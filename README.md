# 《姑苏·一眼千年》Three.js 制作资料包

版本 1.0 · 2026-11-28 · Windows / PowerShell 7

**15 秒 · 2160×1080 · 18:9 · 60 fps · 一镜到底**

平江路的石桥、相门的砖拱、东方之门的高空门洞，在同一条由古城飞向金鸡湖的轨迹上相继出现。光线从屋檐上的最后一束暖光过渡到湖西天际线的蓝调。

## 交给 Codex

1. 把 ZIP 解压到 D 盘。以包含本文件和 `AGENTS.md` 的文件夹为项目目录发起新聊天，例如 `D:\CodexWork\Suzhou-Codex-Kit`。
2. 发送下面这句话。已有苏州实拍时，也可以把照片放进项目的 `inputs/user-photos/`。

> 请按当前目录的 `MASTER_PROMPT.md` 执行《姑苏·一眼千年》。读取 `AGENTS.md` 和配套文件，直接完成 Three.js 工程、成片和验收。

当前以公开的苏州实景作暂定依据。包内提供图片原页和授权说明、可直接导入的 OSM 走廊 GeoJSON，以及一条 15 秒可再生导引曲。资料包的核对记录见 [PACK_CHECK.md](PACK_CHECK.md)。项目开工后，按验收文档生成成片证据。

| 文件 | 打开时看什么 |
| --- | --- |
| [MASTER_PROMPT.md](MASTER_PROMPT.md) | Codex 的总执行指令和默认决策 |
| [AGENTS.md](AGENTS.md) | 项目规则、返修和交付路径 |
| [STORYBOARD.md](STORYBOARD.md) · [TIMELINE.json](TIMELINE.json) | 分镜、三种透视效果、900 帧运镜、120 BPM 卡点 |
| [GEOGRAPHY.md](GEOGRAPHY.md) · [anchors.geojson](data/anchors.geojson) · [走廊数据](data/osm/suzhou-corridor.geojson) | 地理坐标、OSM 对象、实际走廊数据、更新和投影方式 |
| [REFERENCES.md](REFERENCES.md) · [sources.json](data/sources.json) | 照片、作者、日期、原页和授权规则 |
| [VISUAL_STYLE.md](VISUAL_STYLE.md) | 美术、材质、光色、片名 |
| [SKILL_SETUP.md](SKILL_SETUP.md) · [TECHNICAL_SPEC.md](TECHNICAL_SPEC.md) | 安装、渲染管线、目录和运行接口 |
| [ACCEPTANCE.md](ACCEPTANCE.md) | 预览、成片、证据和判定 |
| [AUDIO.md](AUDIO.md) | 原创导引配乐的节拍表和生成命令 |

## 技术路径（Architecture & Technical Path）
- **规格驱动工作流**：通过 `MASTER_PROMPT.md`、`STORYBOARD.md`、`TIMELINE.json`、`GEOGRAPHY.md` 与 `VISUAL_STYLE.md` 将分镜、运镜、120 BPM 节拍与视觉风格结构化，驱动 AI 严格按规格构建工程。
- **真实地理走廊与 3D 场景**：基于苏州平江路—相门—东方之门 OSM GeoJSON 走廊数据 (`data/osm/suzhou-corridor.geojson`) 与 `Three.js (0.170.0)` 构建一镜到底三维场景，光影从古城暖光过渡到金鸡湖蓝调天际线。
- **确定性离线渲染管线**：使用 `Playwright (1.60.0)` 驱动无头 Chromium 逐帧渲染 900 帧（2160×1080、60 fps 恒定帧率，`tools/render.mjs`），避免实时录屏掉帧。
- **程序化配乐与成片校验**：Python 脚本 (`scripts/render_score.py`) 合成 15 秒 120 BPM 导引配乐 `score.wav`，FFmpeg 封装 H.264 成片并通过 `tools/check.mjs` 自动探针校验（视频成片建议上传至 GitHub Releases）。
