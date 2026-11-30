# 路线与 OpenStreetMap

全片以真实位置建场。平江路的桥段在相门西北，镜头先从水面升起并转向东南。出相门后穿过外城河，再向东偏北接近金鸡湖西岸。地图实点之间约 `0.98 km + 3.68 km`，合计约 `4.66 km`。这是三处锚点分段直线距离。绕塔及起终机位另有行程，按虚拟镜头时长压缩速度。

## 有据可查的锚点

表中先经度后纬度，单位为度。`data/anchors.geojson` 使用同一顺序。P、X、G 是从地图核读的建模定位或推算，L 是镜头设计。工作点的小数位用于复建计算。

| 点 | 经度 E / 纬度 N | 取法及校验 |
| --- | --- | --- |
| P · 胡相思桥（胡厢使桥） | `120.62870675 / 31.31938965` | 取横跨第四直河的桥面中段。OSM 桥中段无桥名；用东西向桥、河东胡厢使巷、支流上的双桥和地方志比对后采用。平江路在主河东侧。看沿河向北的机位时，路与东岸临水建筑位于画面右侧，因局部弯折需复核。 [桥中段](https://www.openstreetmap.org/way/441761566) · [第四直河](https://www.openstreetmap.org/way/525823910) · [胡厢使巷](https://www.openstreetmap.org/way/441761562) · [古桥记录](https://dfzb.suzhou.gov.cn/dfzb/fzxh/200912/172b306a013345eda47bec40af6fd85b.shtml) |
| X · 相门城楼 | `120.6364609 / 31.3136086` | `historic=city_gate`。城门点在相门地铁站东北。城墙位于护城河以西，干将东路的相门桥位于城楼以南。门洞内轮廓、地面和通道两端需另测。 [城楼节点](https://www.openstreetmap.org/node/8034431020) · [城楼轮廓](https://www.openstreetmap.org/way/502015156) · [墙段](https://www.openstreetmap.org/way/502015159) · [相门桥](https://www.openstreetmap.org/way/536568422) · [外城河](https://www.openstreetmap.org/way/741784743) |
| G · 东方之门双塔中轴 | `120.674740775 / 31.31889075` | 连拱四角平面平均的位置，用于构图锁定，与站点或商业用地位置分开。轮廓、连拱与南北塔按对应图元导入。官方总高 301.8 m。 [建筑轮廓](https://www.openstreetmap.org/way/933819302) · [顶部连拱](https://www.openstreetmap.org/way/933819303) · [北塔](https://www.openstreetmap.org/way/933819304) · [南塔](https://www.openstreetmap.org/way/933819305) · [园区建筑数据](https://www.sipac.gov.cn/english/categoryreport/InfrastructureAndEcology/201201/t20120119_136099.htm) |
| L · 湖上构图参考 | `120.681000 / 31.319300` | 暂定虚拟机位邻域。真实水域以金鸡湖 multipolygon 及西岸为准。湖上回望西侧，拱楼在实际湖西岸，湖东建筑可作为独立远景。 [金鸡湖面](https://www.openstreetmap.org/relation/6819705) · [湖西喷泉点位](https://www.openstreetmap.org/node/7831309035) |

## 控制点的用法

1. 把 `TIMELINE.json` 中的 `offsetENU_m=[east,north,up]` 连到对应锚点。每个局部竖向基准先放到同一世界地面和水位模型。初次白模的低机位按附带水域轮廓取点。平江路对拱心的 `aimEastOffsetM` 作为微调种子，实际光轴还需对照拱底、水位、河弯与 `near` 校核。
2. 相门由城内向城外，沿陆门洞的实测几何进洞。可用墙段法线估出约东偏北 14–16° 的初始轨迹。`f515–f555` 的方向与开口中心按两端轮廓重定，`f540` 为通道中段的设计拍点，`y` 约在门洞地面上方数米。以可通行空间、连续碰撞检测和实景两面对照为准。缺少可确认的贯通几何或无法满足净空时，改用贴门外沿抬升、跨过相邻墙段外侧的开阔轨迹，同帧让真实门拱与视觉轴线对齐。保留相门城楼和方位，并记录该场穿越以备用机位呈现。
3. 出相门后借真实的外城河、干将东路、相门塘与街廓建立中段空间。地面有道路，镜头沿空中折线平滑上升。后段从东方之门西面读双塔，再取北侧塔外的安全弧线转至金鸡湖上空，镜头转向湖西。让近处北塔立面、湖岸线和对岸灯光分层。对附近高楼按可用高度和体量做净空检查，控制点按实景结果允许平滑微调。
4. 文件中上下文日期按 2026-11-28。实际项目每次更新 OSM 时保存读取时间、对象版本、ID 和缓存文件 SHA-256。模型的结构、现代装饰和竖向细节都需要视觉证据。

## 获取 OSM

**开工可直接读随包数据。** `data/osm/suzhou-corridor.geojson` 含 7,866 个路、水、建筑及地标要素。从 Geofabrik 江苏快照提取，OSM 基线为北京时间 2026-11-28 05:21:21。详细覆盖范围、数据许可、来源和复跑命令见 [数据说明](data/osm/ODBL.md)。

**按需用 Overpass 更新。** `data/osm/landmarks.overpassql` 按已核定位的 ID 提取近景地标和完整金鸡湖关系，`data/osm/corridor.overpassql` 按范围提取背景建筑、水和道路。一次下载后使用缓存。本资料包核对单个对象及小范围快照时已有响应，查询主站及备用端点曾超时。遇同样情况可沿用随包 GeoJSON 或从提取包更新。

~~~powershell
New-Item -ItemType Directory -Force -Path "work/osm" | Out-Null
$queryName = 'landmarks' # 下次用 corridor，文件分开存
$queryPath = "data/osm/$queryName.overpassql"
$partPath = "work/osm/$queryName.part.json"
$query = Get-Content -LiteralPath $queryPath -Raw -Encoding UTF8
Invoke-WebRequest -Uri 'https://overpass-api.de/api/interpreter' -Method Post -Body @{ data = $query } -TimeoutSec 85 -OutFile $partPath
$response = Get-Content -LiteralPath $partPath -Raw -Encoding UTF8 | ConvertFrom-Json -Depth 100
if ($response.remark -or -not $response.elements.Count) {
    throw "OSM 响应不完整：$($response.remark)"
}
Get-FileHash -LiteralPath $partPath -Algorithm SHA256
# 新下载确认后改名或者保存为带时间戳的快照
~~~

- 若需手动查看，把同一查询贴入 Overpass Turbo 并运行。一次暂时失败后可把 `Uri` 改为 `https://overpass.private.coffee/api/interpreter`。先检查 HTTP 响应、`remark`、各 ID、元素数和几何。大范围查询遇超时可分开平江路、相门、西岸三窗及走廊。查询边界是南纬度、西经度、北纬度、东经度的顺序，本地使用的是北纬东经的正值。
- 一次性调研可点击对象链接，或读取单个对象的 `/api/0.6/<node|way|relation>/<id>.json`。看 way 成员节点或者 relation 完整几何时用对象详情或适用的 `/full.json`。批量生产数据按服务使用政策使用 Overpass 或提取包。[Overpass QL](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL) · [Overpass Turbo](https://overpass-turbo.eu/) · [OSM API 使用政策](https://operations.osmfoundation.org/policies/api/)
- **离线后备。** 从 Geofabrik 江苏页下载 `jiangsu-latest.osm.pbf` 及当次对应的 `.md5` 到 `work/osm/`。校对下载后的 MD5 与发布文件。网络中断时可用同一固定日期文件续传，之后以哈希确认。优先以 OSMium CLI 裁切，环境无该 CLI 时可使用 Python 的 pyosmium 或 QGIS。保留方式与来源 ID。[Geofabrik 江苏下载页](https://download.geofabrik.de/asia/china/jiangsu.html) · [Osmium 手册](https://osmcode.org/osmium-tool/manual.html) · [pyosmium](https://docs.osmcode.org/pyosmium/latest/)

~~~powershell
osmium extract --strategy smart -S types=multipolygon --bbox=120.624,31.307,120.704,31.332 "work/osm/jiangsu-latest.osm.pbf" -o "work/osm/suzhou-corridor.osm.pbf"
osmium export -f geojson -o "work/osm/suzhou-corridor.geojson" "work/osm/suzhou-corridor.osm.pbf"
~~~

裁切与导出用不同路径，确认 GeoJSON 中保留所有湖边 outer/inner、命名路段和双塔件。线宽、桥高和水位在景中按测绘信息或有据估计补足。查询失败或缺少新数据时可用附带锚点与参考图做可复跑的草模，验收报告中标注地图验证范围。

## 数据转换与署名

- WGS84 原始经纬度投影到 `EPSG:32651`。取固定原点 `[120.635,31.314]` 投影后作为 `E0,N0`，统一得到 `[X,Y,Z]=[E-E0,H-H0,-(N-N0)]`。`H0` 为选定场景竖向基准。正 Z 向南。若只做白模可以用当地切平面近似，最终复核用米制投影。使用同一坐标基准比对所有资料。保留 GCJ-02 或 BD-09 底图的原始坐标出处，转换后才可做地物配准。
- Overpass JSON 可用 `osmtogeojson` 或等价转换器。组装湖面 `multipolygon` 的 outer/inner，保留岛屿和岸线；对头尾闭合 way 检查方向和自交。保留 `layer`、`bridge`、`building:part`、`min_height`、`height`、`building:levels` 等字段。楼层数只作估高，主地标另核外形。
- 成片及工程来源使用 `© OpenStreetMap contributors` 和 `https://www.openstreetmap.org/copyright`。片尾按美术规范留可读署名，同时放入 `reports/credits.md`。公开分发原始 OSM 或从其构成的数据库时按 ODbL 办理，保留数据来源、许可和所需的派生数据库获取方式。[OSM 版权页](https://www.openstreetmap.org/copyright) · [OSMF 署名指南](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
