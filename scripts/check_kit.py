from __future__ import annotations

import json
import math
import re
import sys
import wave
from array import array
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


def require(test, message):
    if not test:
        raise ValueError(message)


def read(relative_path):
    return json.loads((ROOT / relative_path).read_text(encoding="utf-8"))


def contains_point(point, rings):
    x, y = point

    def inside(ring):
        state = False
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            if (y1 > y) != (y2 > y) and x < x1 + (x2 - x1) * (y - y1) / (y2 - y1):
                state = not state
        return state

    return inside(rings[0]) and not any(inside(ring) for ring in rings[1:])


def check_maps(timeline):
    points = {feature["id"]: feature["geometry"]["coordinates"] for feature in read("data/anchors.geojson")["features"]}
    require(set(points) == {"P", "X", "G", "L"}, "地标锚点缺失")
    require(points["P"][0] < points["X"][0] < points["G"][0] < points["L"][0], "东西方位错误")
    require(points["P"][1] > points["X"][1] and points["G"][1] > points["X"][1], "纬度顺序错误")
    for item in timeline["cameraKeys"]:
        require(item["anchor"] in points and item["aimAnchor"] in points, "机位使用未知锚点")
        require(1 < item["fovDeg"] <= 80, "草模 FOV 数值异常")

    corridor = read("data/osm/suzhou-corridor.geojson")
    features = {feature["id"]: feature for feature in corridor["features"]}
    ids = {
        "node/8034431020", "way/441761566", "way/525823910",
        "way/502015156", "way/536568422", "way/933819302",
        "way/933819303", "way/933819304", "way/933819305", "relation/6819705",
    }
    require(len(features) == len(corridor["features"]), "OSM 对象编号有重复")
    require(ids <= features.keys() and len(features) > 1000, "OSM 地物遗漏")
    require(features["node/8034431020"]["geometry"]["coordinates"] == points["X"], "相门锚点与快照不符")
    require(corridor["attribution"] == "© OpenStreetMap contributors" and corridor["license"] == "ODbL 1.0", "OSM 署名信息缺失")
    lake = features["relation/6819705"]["geometry"]["coordinates"]
    require(any(contains_point(points["L"], polygon) for polygon in lake), "终点参考不在金鸡湖水域")

    checked_keys = {0, 90, 120, 810, 840, 899}
    for item in (key for key in timeline["cameraKeys"] if key["frame"] in checked_keys):
        frame, anchor = item["frame"], item["anchor"]
        lon, lat = points[anchor]
        east, north, _ = item["offsetENU_m"]
        pos = lon + east / (111320 * math.cos(math.radians(lat))), lat + north / 110860
        water = features["way/525823910" if anchor == "P" else "relation/6819705"]["geometry"]["coordinates"]
        require(any(contains_point(pos, polygon) for polygon in water), f"帧 {frame} 的种子水平位置不在对应水域")
    print(f"OSM · {len(features)} 个唯一对象 · 10 个关键 OSM ID · 6 个机位对水面落点")


def check_audio(timeline):
    with wave.open(str(ROOT / timeline["audio"]["defaultGuide"]), "rb") as wav:
        require(wav.getnframes() == 720000, "导引曲采样帧数错误")
        require((wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (48000, 2, 2), "导引曲参数错误")
        samples = array("h", wav.readframes(wav.getnframes()))
    if sys.byteorder == "big":
        samples.byteswap()
    peak = max(map(abs, samples)) / 32767
    require(0.4 < peak < 0.98 and not any(samples[-2:]), "导引曲电平或结尾错误")
    ratios = []
    for frame in timeline["audio"]["primaryAccentFrames"]:
        offset = frame * 800 * 2
        window = 384 * 2
        before = math.sqrt(sum(value * value for value in samples[offset - window:offset]) / window)
        after = math.sqrt(sum(value * value for value in samples[offset:offset + window]) / window)
        ratio = after / max(before, 1.0)
        require(ratio > 1.05, f"帧 {frame} 附近未见主落点能量增长")
        ratios.append(round(ratio, 2))
    print(f"WAV · 15.000 s · 720000 采样帧 · 峰值 {peak:.3f} · 六个落点 8 ms 能量比 {ratios}")


def check_timeline():
    timeline = read("TIMELINE.json")
    video, audio = timeline["video"], timeline["audio"]
    require((video["width"], video["height"], video["fps"]) == (2160, 1080, 60), "画面规格错误")
    require((video["firstFrame"], video["lastFrame"], video["frameCount"], video["endFrameExclusive"]) == (0, 899, 900, 900), "帧编号错误")
    require(video["fps"] * video["durationSeconds"] == 900 and audio["sampleFrames"] == 48000 * 15, "时长规格错误")
    require(audio["beatFrames"] == list(range(0, 900, 30)) and audio["bpm"] == 120, "节拍表错误")
    require([(part["startFrame"], part["endFrameExclusive"]) for part in timeline["phases"]] == [(0, 300), (300, 600), (600, 900)], "分镜区间错误")
    keys = [key["frame"] for key in timeline["cameraKeys"]]
    require(keys == sorted(set(keys)) and keys[0] == 0 and keys[-1] == 899, "控制点不连续或乱序")
    require(audio["primaryAccentFrames"] == [120, 300, 450, 540, 600, 750], "主落点不一致")
    for event in timeline["events"]:
        require(event["frame"] in audio["beatFrames"], f"事件不在节拍格 {event['id']}")
        require(event["frame"] * 800 == event["sampleIndex"], f"事件采样位置错误 {event['id']}")
        require(math.isclose(event["frame"] / 60, event["seconds"]), f"事件秒数错误 {event['id']}")
    print(f"时间轴 · 900 帧 · 30 拍 · {len(keys)} 个机位控制点")
    return timeline


def check_sources():
    sources = read("data/sources.json")
    lower, upper = sources["recentWindowInclusive"]
    entries = sources["entries"]
    dates_confirmed = set()
    for entry in entries:
        require(entry["page"].startswith("https://") and entry["dateEvidence"], f"参考图信息不完整 {entry['id']}")
        if entry["capturedOn"] and lower <= entry["capturedOn"] <= upper:
            dates_confirmed.add(entry["subject"])
        if entry["license"] != "reference-only":
            require(entry.get("licenseUrl", "").startswith("https://creativecommons.org/"), f"参考图许可链接缺失 {entry['id']}")
    require(dates_confirmed == {"平江路", "相门", "东方之门与金鸡湖"}, "有场景缺少窗口内的拍摄日期证据")
    require(len({entry["id"] for entry in entries}) == len(entries), "参考图编号有重复")
    lock = read("data/simcraft.lock.json")
    require(re.fullmatch("[a-f0-9]{40}", lock["commit"]), "技能提交锁定缺失")
    require(all(re.fullmatch("[a-f0-9]{64}", digest) for digest in lock["sha256"].values()), "技能文件哈希格式错误")
    print(f"参考来源 · {len(entries)} 条 · 三段均有两年窗口内实景日期证据")


def check_paths():
    docs = {
        "README.md", "MASTER_PROMPT.md", "AGENTS.md", "GEOGRAPHY.md", "REFERENCES.md",
        "TECHNICAL_SPEC.md", "SKILL_SETUP.md", "VISUAL_STYLE.md", "STORYBOARD.md",
        "ACCEPTANCE.md", "AUDIO.md", "PACK_CHECK.md", "data/osm/ODBL.md",
    }
    scripts = {
        "scripts/Setup-PerspectiveIllusion.ps1", "scripts/smoke_upstream.mjs",
        "scripts/render_score.py", "scripts/extract_osm.py", "scripts/check_kit.py",
        "data/osm/corridor.overpassql", "data/osm/landmarks.overpassql",
    }
    for name in docs | scripts:
        require((ROOT / name).is_file(), f"缺少资料 {name}")
    for name in docs:
        doc = ROOT / name
        for link in re.findall(r"\[[^\]]+\]\(([^()\s]+)\)", doc.read_text(encoding="utf-8")):
            if "://" not in link and not link.startswith("#"):
                require((doc.parent / link.split("#", 1)[0]).is_file(), f"失效的包内链接 {name} → {link}")
    print(f"目录 · {len(docs)} 份说明 · 本地文档链接可用")


if __name__ == "__main__":
    check_paths()
    timeline = check_timeline()
    check_maps(timeline)
    check_sources()
    check_audio(timeline)
