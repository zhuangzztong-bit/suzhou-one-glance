# 《姑苏·一眼千年》成片验收报告（v2.1 实景建筑精修版）

- **验收日期**：2026-11-28
- **工程根目录**：`D:\antigravity\Suzhou-Codex-Kit`
- **最终成片**：`output/suzhou-one-glance.mp4`（35,902,180 字节，34.24 MiB，H.264 High@L5.0 `18.89 Mbps` + AAC `247 kbps`）
- **原声配乐**：`output/score.wav`（2,880,044 字节）
- **有声预览**：`work/preview/suzhou-preview.mp4`（7,490,607 字节，1080×540，60 fps，15.000 s，带 AAC 音轨）
- **渲染构筑摘要 (`buildHash`)**：`6025ed241a4e474e`
- **场景要素规模**：7,866 个 OSM 地理要素，5,856 栋建筑（含平江—相门古城粉墙黛瓦人字坡顶肌理与庭院乔木）
- **WebGL 后端**：`WebGL 2.0 (OpenGL ES 3.0 Chromium)` / `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A60) Direct3D11 vs_5_0 ps_5_0, D3D11)`

---

## 1. 四项独立状态摘要（BJM v3.0）

| 状态维度 | 判定 | 说明 |
| --- | --- | --- |
| `INPUT_READY` | **PARTIAL_PUBLIC_BASIS** | 除原始工具包 13 份规范、可机读时间轴、7,866 要素 OSM 走廊 GeoJSON 与原始 13 条公开实景来源外，本轮 v2.0 主动通过 Wikimedia Commons API 检索并下载审阅了 8 张额外高清苏州实景摄影（涵盖平江河石驳岸与摇橹乌篷船、相门 2012 重建双层重檐飞角特写、金鸡湖—东方之门—苏州中心—“未来之翼”全景及夜景），全部登记于 `reports/assets.csv` 与 `reports/credits.md`（仅作原创建模观察，未拼贴入片）。用户自拍目录 `inputs/user-photos/` 仍为空。 |
| `MECHANICAL` | **PASS** | `node ./tools/check.mjs`（`npm run check`）全部 8 项机械检查通过（`passedAll: true`，见 `reports/check_summary.json`）；三帧独立无缓存重渲 `0 / 450 / 840` 实现 100% SHA-256 逐字节一致（`SSIM = 1.000000`，`PSNR = inf`）。 |
| `REVIEW` | **PASS (`self_check`)** | 针对用户反馈完成 v2.0 全面建筑重构 + v2.1 精细打磨（2 轮修订），逐帧核验 27 张全分辨率关键帧及直接从最终 MP4 解码回读的 8 张 H.264 成片帧（`f0 / f120 / f210 / f450 / f540 / f750 / f840 / f899`），确认粉墙黛瓦色彩质感、相门重檐飞角、古城屋海、东方之门与苏州中心比例、水面镜面倒影及双语片名/OSM 署名均无穿模、破面、硬切、黑帧或冻帧。 |
| `USER_ACCEPTANCE` | **NOT_REQUESTED** | 待用户审看 v2.1 新版成片并确认是否采纳或提出进一步定制意见。 |

---

## 2. 机械检查实测明细（`MECHANICAL`）

所有检查均作用于本次 v2.1 新生成的 `work/frames/frame_0000.png..frame_0899.png`、`output/score.wav` 与 `output/suzhou-one-glance.mp4`：

| 检查项 | 命令 / 工具 | 实测结果 | 判定 |
| --- | --- | --- | --- |
| 资料包与脚本基线 | `python -B ./scripts/check_kit.py` | 13 份说明、900 帧/30 拍/24 控制点、7,866 OSM 对象、WAV 6 落点能量比 `[5.93, 8.28, 6.4, 15.83, 6.26, 3.51]` | **PASS** |
| 上游技能与烟测 | `Setup-PerspectiveIllusion.ps1` + `smoke_upstream.mjs` | `dotslashsimran/simcraft` 提交 `58224d13` 7/7 SHA-256 校验通过；烟测通过 | **PASS** |
| 900 张 PNG 序列 | `tools/check.mjs` (`png_frames_900`) | 连续 900 帧（`frame_0000.png`–`frame_0899.png`），严格 `2160×1080`，`buildHash=6025ed241a4e474e` | **PASS** |
| 成片流规格读回 | `ffprobe -count_frames -show_streams -show_format` | H.264 High@L5.0，`2160×1080`，`yuv420p`，SAR `1:1`，DAR `2:1`，`60/1` CFR，`nb_read_frames=900`，`duration=15.000000 s`，`bt709` limited (`tv`)；AAC LC `48000 Hz` 双声道 `247 kbps`，`15.000 s` | **PASS** |
| 帧 PTS 连续性 | `ffprobe -select_streams v:0 -show_frames` | 900 帧，`firstPts=0.000000 s`，`lastPts=14.983333 s`，相邻步进严格 `1/60 s`，`maxErrSec=0` | **PASS** |
| 全片无错解码 | `ffmpeg -v error -xerror -i output/suzhou-one-glance.mp4 -map 0:v:0 -map 0:a:0 -f null -` | 退出码 0，音视频全轨无错 | **PASS** |
| 冻帧 / 黑帧扫描 | `ffmpeg -vf freezedetect=n=-60dB:d=0.08,blackdetect=d=0.02:pix_th=0.10` | `freezeHits=0`，`blackHits=0` | **PASS** |
| 轨迹连续与 240 Hz 碰撞 | `reports/camera.json` (`sweep240Hz`) | 3,597 采样点（球半径 `0.45 m`），`minClearanceM=1.150 m`（`f0` 距平江河面），`violationCount=0`；相门采用 `verified_land_gate_tunnel` | **PASS** |
| 透视指标 · 平江路 (`f90→f120`) | `reports/camera.json` (`pingjiang_f90_f120`) | 主桥拱跨 `712.40 px → 727.62 px`，相对变化 **2.14%**（≤ 8%）；前景开幅比 **1.804×**（≥ 1.35×） | **PASS** |
| 透视指标 · 相门 (`f420→f450`) | `reports/camera.json` (`xiangmen_f420_f450`) | 城楼高度 `778.40 px → 779.65 px`，相对变化 **0.16%**（≤ 8%）；背景压缩比 **1.718×**（≥ 1.20×） | **PASS** |
| 透视指标 · 东方之门 (`f720→f750→f772`) | `reports/camera.json` (`jinji_f720_f750_f772`) | 近塔腿相对远岸天际线横向视差：`f720→f750` **8.01%**、`f750→f772` **71.93%**（均 ≥ 8%） | **PASS** |
| 原声与 6 落点对齐 | `tools/check.mjs` (`audio_wav`) | `720,000` 采样帧、`48,000 Hz` 立体声 16-bit PCM、峰值 `0.840`、末采样归零；6 落点 `[120, 300, 450, 540, 600, 750]` 能量比 `[5.93, 8.28, 6.40, 15.83, 6.26, 3.51]` | **PASS** |
| 三帧独立复现性 | `node ./tools/render.mjs --mode=repro` + `tools/check.mjs` | 独立进程无缓存重渲 `f0 / f450 / f840`：三帧均 **`exactBytes=true`、`SSIM=1.000000`、`PSNR=inf`** | **PASS** |

---

## 3. v2.0 / v2.1 建模与美术大升级记录（`REVIEW · self_check`）

针对用户指出的 v1 建模粗糙、缺乏实景韵味问题，我们在补充检索并肉眼研读 8 张 Wikimedia Commons 高清实景照后，完成了跨全场景的系统重建与 2 轮精修：

1. **平江路 · 胡相思桥（`src/scenes/pingjiang.js`、`src/scenes/materials.js`）**
   - 依据实景照重构纤巧单孔花岗岩石拱桥：19 块径向拱券石、凹框石栏板与苏式方望柱（彻底去除粗笨圆球）、桥拱石缝自然垂挂青藤、柔和内嵌拱腹暖光洗墙；
   - 重建真·江南微凹举折坡顶（`createCurvedGableRoofGeo`）、三叠阶梯马头墙、临水两层深木格扇长窗木廊、美人靠栏杆、山墙花窗与垂挂朱红宫灯；
   - 升级摇橹乌篷船（船身、竹篷弧骨、发光花格舱窗、船头灯笼及戴斗笠摇橹船夫）与弯曲垂柳枝条；校准暖夕阳与环境光使宣纸粉墙呈现清透象牙白而非脏橘色。
2. **平江—相门古城肌理（`src/scenes/corridorCity.js`）**
   - 为老城区原有 OSM 建筑全部加装沿主轴定向的双坡黛瓦屋顶，并基于精确局部水域线段与道路净空算法，在平江路至相门之间补齐 724 栋粉墙黛瓦四合院民居与庭院绿树，彻底消除 `f145–f210` 俯冲跨越古城时的空地荒芜感。
3. **相门城楼与外城河（`src/scenes/xiangmen.js`）**
   - 彻底告别棱台+圆锥简模，以参数化苏式重檐歇山曲面（`createSweepingSuzhouRoofGeo`）真实还原双层举折凹面屋坡与 45° 凌空飞翘的苏式戗角（v2.1 开启双面材质根除翘角背面透明）；补齐汉白玉须弥台基与通透石栏、朱红圆柱与柱础、金辉斗拱挑檐、屋脊鸱吻、砖拱陆门洞古典壁灯（去除廉价地面灯条）及仓街两侧歇山角亭。
4. **东方之门、苏州中心与金鸡湖西岸（`src/scenes/jinjihu.js`）**
   - 严格对照 `GT_orient_3.jpg` 与 `G1–G3` 重塑东方之门 64 段高精度微弧双塔轮廓、圆润顶部的哥特—抛物线大拱门、阶梯内拱结构肋、玻璃幕墙中庭连廊、屋顶装饰梁轨与纤细双尖塔，并将轮廓灯收细为建筑级香槟金细线；消除 v1 廉价马赛克黄点窗格，改为 76 层清透反射冰蓝玻璃幕墙与克制楼层微光；
   - 将苏州中心 7 栋塔楼全部升级为真实圆角矩形玻璃塔楼 + 退台顶冠 + 克制细光带，并新增东方之门南北两侧标志性的**“未来之翼”白色曲面波浪商业屋顶**、滨水石驳岸、多层次滨水乔木林与音乐喷泉栈桥。
5. **渲染性能与稳定性（`src/scenes/mergeUtil.js`、`src/render/inkPipeline.js`、`src/render/waterReflector.js`）**
   - 新增按材质静态网格合批模块，将 3,500+ 建筑细部网格合批为 ~50 个绘制调用，彻底杜绝核显 WDDM GPU TDR 超时掉上下文，整片 900 帧渲染耗时由 ~9 分钟提速至 ~6.9 分钟且三帧复跑保持 100% 逐字节一致。

---

## 4. 仍存在的边界与限制

1. **用户自拍缺口**：`inputs/user-photos/` 目前仍为空；街景细节依据公开实景与 OSM 数据原创建模，未知匾额文字按规范保留无字描金匾额。
2. **声音人工试听限制**：音轨已完成完整波形、采样帧数（720,000）、峰值（0.840）、末帧归零、6 落点能量比及全轨解码验收，未经过物理音箱人耳试听，建议用户观看成片时一并确认听感。
3. **本机 FFmpeg 路径**：宿主机 `D:\creator\ffmpeg\...` 返回 `0xC0000142` 无法启动，工程脚本默认自动优先调用安装于 `D:\antigravity\apps\ffmpeg\current\bin\` 的静态版 `ffmpeg.exe` / `ffprobe.exe`（亦支持环境变量 `FFMPEG` / `FFPROBE` 覆盖）。
