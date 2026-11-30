from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

import osmium


BBOX = (120.624, 31.307, 120.704, 31.332)
ROADS = {
    "primary", "secondary", "tertiary", "residential", "pedestrian",
    "living_street", "service", "footway", "steps",
}
KEEP_NODES = {8034431020, 7831309035}
REQUIRED = {
    "node/8034431020", "way/441761566", "way/525823910",
    "way/502015156", "way/933819302", "way/933819303",
    "way/933819304", "way/933819305", "relation/6819705",
}
TAG_KEYS = {
    "name", "name:zh", "name:en", "official_name", "building",
    "building:part", "building:levels", "height", "min_height",
    "roof:height", "roof:shape", "roof:levels", "roof:orientation",
    "water", "waterway", "natural", "bridge", "layer", "highway",
    "tunnel", "area", "historic", "barrier", "man_made", "surface",
    "leisure", "tourism",
}


def intersects(coords, bounds=BBOX):
    west, south, east, north = bounds
    lo_lon, lo_lat = float("inf"), float("inf")
    hi_lon, hi_lat = float("-inf"), float("-inf")
    for coord in coords:
        location = coord.location
        if not location.valid():
            continue
        lon, lat = location.lon, location.lat
        if west <= lon <= east and south <= lat <= north:
            return True
        lo_lon, hi_lon = min(lo_lon, lon), max(hi_lon, lon)
        lo_lat, hi_lat = min(lo_lat, lat), max(hi_lat, lat)
    return lo_lon <= east and lo_lat <= north and hi_lon >= west and hi_lat >= south


def kept_area(tags):
    return (
        tags.get("building", "no") != "no"
        or tags.get("building:part", "no") != "no"
        or tags.get("natural") == "water"
        or bool(tags.get("water"))
        or tags.get("barrier") == "city_wall"
        or tags.get("man_made") == "bridge"
        or tags.get("name") == "相门古城墙"
    )


def extract(pbf, target):
    factory = osmium.geom.GeoJSONFactory()
    with osmium.io.Reader(str(pbf)) as reader:
        timestamp = reader.header().get("osmosis_replication_timestamp") or None
    with pbf.open("rb") as source:
        source_hash = hashlib.file_digest(source, "sha256").hexdigest()

    processor = osmium.FileProcessor(str(pbf)).with_locations().with_areas()
    features = []
    counts = Counter()
    for obj in processor:
        tags = obj.tags
        if obj.is_area() and kept_area(tags):
            if not any(intersects(ring) for ring in obj.outer_rings()):
                continue
            osm_type = "way" if obj.from_way() else "relation"
            osm_id = obj.orig_id()
            geometry = factory.create_multipolygon(obj)
        elif obj.is_way() and (
            tags.get("highway") in ROADS or tags.get("waterway")
            or tags.get("barrier") == "city_wall" and not obj.is_closed()
        ):
            if not intersects(obj.nodes):
                continue
            osm_type, osm_id = "way", obj.id
            geometry = factory.create_linestring(obj)
        elif obj.is_node() and obj.id in KEEP_NODES:
            osm_type, osm_id = "node", obj.id
            geometry = factory.create_point(obj)
        else:
            continue

        parsed = json.loads(geometry)
        properties = {
            "osmType": osm_type,
            "osmId": osm_id,
            "osmVersion": obj.version,
            **{tag.k: tag.v for tag in tags if tag.k in TAG_KEYS},
        }
        features.append({
            "type": "Feature",
            "id": f"{osm_type}/{osm_id}",
            "geometry": parsed,
            "properties": properties,
        })
        counts[parsed["type"]] += 1

    missing = REQUIRED - {feature["id"] for feature in features}
    if missing:
        raise ValueError(f"OSM 关键对象缺失，请先核实对象历史或标签: {', '.join(sorted(missing))}")

    result = {
        "type": "FeatureCollection",
        "name": "Suzhou flight corridor (OpenStreetMap extract)",
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL 1.0",
        "licenseUrl": "https://www.openstreetmap.org/copyright",
        "source": {
            "provider": "Geofabrik",
            "downloadPage": "https://download.geofabrik.de/asia/china/jiangsu.html",
            "pbfFile": pbf.name,
            "pbfSha256": source_hash,
            "osmSnapshotTime": timestamp,
            "selectionBounds": list(BBOX),
            "note": "Features intersect the selection bounds by their bounding boxes. Geometries may extend outside the selection. GeoJSON coordinates are longitude, latitude.",
        },
        "features": features,
    }
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("x", encoding="utf-8", newline="\n") as file:
        json.dump(result, file, ensure_ascii=False, separators=(",", ":"))
        file.write("\n")
    print(json.dumps({"featureCount": len(features), "geometryCounts": counts, "source": result["source"]}, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="提取本项目所需的 OSM 路、水体和建筑 GeoJSON。")
    parser.add_argument("pbf", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    extract(args.pbf, args.output)
