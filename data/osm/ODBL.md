# 随包 OSM 数据

`suzhou-corridor.geojson` 取用 OpenStreetMap 的江苏数据，规模为 7,866 个对象，其中 5,314 个 MultiPolygon、2,550 条 LineString、2 个 Point。范围是西南角 `120.624°E, 31.307°N` 至东北角 `120.704°E, 31.332°N`。保留入选对象完整几何，个别形状可跨出选取边界。道路、水面、建筑和两处点分别可按 `properties` 和 OSM ID 筛选。

- © OpenStreetMap contributors。此 GeoJSON 依据 `Open Database License 1.0` 提供。资料包中同时提供可读、可编辑的数据副本。[OSM 版权及许可](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- 源于 Geofabrik 江苏快照。原始 OSM 基线为 `2026-11-27T21:21:21Z`，即北京时间 `2026-11-28 05:21:21`。下载的 `jiangsu-latest.osm.pbf` 已对上当期 MD5，与固定日期文件 `jiangsu-261127.osm.pbf` 的公开 MD5 一致。
- 原始 PBF SHA-256 为 `e831e76db61a75ce169667d4c7f3983fff85ad1bdbfb2371983e5ef65c5beab0`。原始 PBF MD5 为 `20ad1f03d1fbe57c0360f849a9a67389`。[固定日期提取包](https://download.geofabrik.de/asia/china/jiangsu/jiangsu-261127.osm.pbf) · [固定日期 MD5](https://download.geofabrik.de/asia/china/jiangsu/jiangsu-261127.osm.pbf.md5)
- GeoJSON 用 `scripts/extract_osm.py` 裁选，保留原始 OSM 对象类型、ID、版本及常用标签。公开共享这份数据时随附署名、许可和来源。视频使用数据时按 `GEOGRAPHY.md` 放地图署名。

## 复跑方式

`scripts/extract_osm.py` 由 Python 3.11 或更新版本运行。本包制作时使用 Pyosmium `4.3.2`。把 PBF 放在项目 `work/osm/`，下载完成后验哈希。以下命令从项目根目录执行。

~~~powershell
New-Item -ItemType Directory -Force -Path "work/osm","work/temp" | Out-Null
$env:TEMP = (Resolve-Path -LiteralPath "work/temp").Path
$env:TMP = $env:TEMP
python -m venv "work/osm-venv"
& "./work/osm-venv/Scripts/python.exe" -m pip --disable-pip-version-check --no-cache-dir install "osmium==4.3.2"
& "./work/osm-venv/Scripts/python.exe" -B "./scripts/extract_osm.py" "work/osm/jiangsu-261127.osm.pbf" "work/osm/suzhou-corridor.geojson"
~~~

刷新数据时核对源文件时间、质量和关键地物 ID。脚本以独占写入保留已有文件。用文字或几何对照的基准样本见 [路线说明](../../GEOGRAPHY.md)。
