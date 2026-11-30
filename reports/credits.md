# 《姑苏·一眼千年》来源、许可与署名清单

本项目遵循 `REFERENCES.md`、`GEOGRAPHY.md`、`SKILL_SETUP.md`、`VISUAL_STYLE.md` 与 `ACCEPTANCE.md` 的版权与署名要求。所有入片画面均由本项目 Three.js 程序化几何、自制着色器与程序贴图生成，**未直接拼贴任何无再利用许可的实景照片**。

## 1. 地图与地理数据（OpenStreetMap）

- **数据来源**：`data/osm/suzhou-corridor.geojson`（提取自 Geofabrik 江苏快照 `jiangsu-261127.osm.pbf`，OSM 基线 `2026-11-27T21:21:21Z` / 北京时间 `2026-11-28 05:21:21`，共 7,866 个要素）。
- **版权与许可**：`© OpenStreetMap contributors`，依据 **Open Database License 1.0 (ODbL 1.0)** 使用。
- **许可链接**：<https://www.openstreetmap.org/copyright> · <https://opendatacommons.org/licenses/odbl/1-0/>
- **成片署名位置**：成片标题段（`f810–f899`，13.5–15.0 s）画面左下角双行常亮可读：
  - `© OpenStreetMap contributors`
  - `openstreetmap.org/copyright`
- **派生数据与复跑说明**：随工程保留可读 GeoJSON 副本与提取脚本（`data/osm/ODBL.md`、`scripts/extract_osm.py`）。

## 2. 上游渲染管线与技能模板

- **项目**：`dotslashsimran/simcraft` — `skills/video/perspective-illusion`
- **锁定提交**：`58224d131814572224537fb516b8c5d33dd5fa67`（安装于 `.agents/skills/perspective-illusion/`，7 项文件 SHA-256 全部校验通过）
- **许可**：MIT License（完整许可证副本随工程保留于 `.agents/skills/perspective-illusion/LICENSE` 及 `src/assets/UPSTREAM-SIMCRAFT-MIT-LICENSE.txt`）
- **适配与修改说明**：沿用并适配其四层水墨渲染管线（颜色/法线深度/纯色/太阳阴影遮罩）、世界空间阴影排线、`window.READY` / `render` / `probe` / `setJitter` / `renderMany` GPU 累积钩子；全部替换为苏州米制坐标世界、三段透视相机、平面水面镜像反射与 2160×1080 60fps 15 秒连续非循环管线。

## 3. 片名字体

- **字体文件**：`src/assets/fonts/NotoSerifSC-VF.ttf`（Google Noto Serif SC Variable，思源宋体字系）
- **许可**：SIL Open Font License 1.1（OFL-1.1），许可说明随工程附带于 `src/assets/fonts/OFL.txt`
- **用途**：离线渲染片名 `姑苏·一眼千年`、英文副标题 `SUZHOU · A GLIMPSE THROUGH TIME` 及 OSM 地图署名图层。

## 4. 配乐与音效

- **音频文件**：`output/score.wav`（由 `scripts/render_score.py` 依据 `TIMELINE.json` 再生，48,000 Hz 双声道 16-bit PCM，720,000 采样帧，15.000 s）
- **权利说明**：本项目原创程序合成导引配乐，允许本项目制作、修改与成片分发。

## 5. 实景照片参考（仅观察建模，未直接入片）

完整来源表见 [assets.csv](assets.csv) 与 [sources.json](../data/sources.json)。

- **平江路（P1–P4）**：苏州市水务局、濮建明／苏报融媒引力播（2026-05-02 拍摄）、苏州市住建局、苏州市地方志办。均标为 `reference-only`，仅用于核实胡相思桥单孔石拱、临水粉墙黛瓦、马头墙、拱洞灯光与摇橹船尺度。
- **相门（X1–X4）**：苏州市水务局、濮建明／引力播（2026-07-27 拍摄）、姑苏晚报／苏州市人民政府（2025-02-19 拍摄），以及 Wikimedia Commons `File:Xiangmen-20240505.jpg`（作者 `Shwangtianyuan`，2024-05-05，CC BY-SA 4.0，<https://creativecommons.org/licenses/by-sa/4.0/>，仅观察未嵌入）。用于核实 2012 年复建重檐歇山顶城楼、暖琥珀檐灯、陆门洞与水门洞并列关系及外城河石栏步道；未能百分百核清匾额文字，依项目规范使用无字描金匾额。
- **东方之门与金鸡湖（G1–G5）**：Wikimedia Commons `Gate_to_the_East_20260414_(1).jpg`、`Gate_to_the_East_20260414_(2).jpg`（作者 `DvTor8303`，2026-04-14，CC0 1.0）、`苏州金鸡湖西.jpg`（作者 `ZSYYYYYY`，2025-01-15，CC0 1.0），以及宋海鑫《湖岸门影黄昏》（苏州工业园区管委会展讯）、苏州市城市管理局灯光提升说明（`reference-only`）。用于核实 301.8 m 双塔收分曲线、246 m 尖拱门洞、屋顶塔尖、香槟金轮廓灯带与苏州中心横向灯带。
- **v2.0 扩充高清实景取证（Wikimedia Commons，仅用于观察建模与材质比例，未直接入片）**：
  - 平江路与摇橹船：`Riverside_of_Pingjiang_Road,_Gusu,_Suzhou,_Jiangsu,_China,_215000.jpg`（`song songroov`，2016-04-17，CC BY 3.0）、`Boat_in_a_river_of_Pingjiang_Road_(6650479139).jpg`（`kevinmcgill`，2012-01-04，CC BY-SA 2.0）。
  - 相门重檐飞角与城砖细节：`Xiangmen_Gate_Suzhou_November_2017_001.jpg` / `003.jpg` / `004.jpg`（`King of Hearts`，2017-11-26，CC BY-SA 4.0）。
  - 东方之门、苏州中心与“未来之翼”全景及夜景：`Jinji_Lake,_with_view_of_Gate_of_the_Orient.jpg`（`EricStoneChina`，2024-02-16，CC BY 4.0）、`Jinjihu_Lake_and_Gate_of_the_Orient_at_night.JPG`（`そらみみ`，2015-08-23，CC BY-SA 4.0）、`Gate_of_the_Orient_and_Global_188_at_night.JPG`（`Makecat`，2013-02-20，CC BY-SA 3.0）。

## 6. 第三方运行库（npm 锁定依赖）

- `three@0.170.0` — MIT License
- `playwright@1.60.0` — Apache-2.0 License
