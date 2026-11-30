import json
import math

corridor = json.load(open(r"D:\antigravity\Suzhou-Codex-Kit\data\osm\suzhou-corridor.geojson", encoding="utf-8"))
feats = {f["id"]: f for f in corridor["features"]}
print(f"Total features: {len(feats)}")

# Count categories
cats = {}
for f in corridor["features"]:
    p = f.get("properties", {})
    gt = f["geometry"]["type"]
    key = (gt, "building" in p or "building:part" in p, "water" in p or p.get("natural") == "water" or "waterway" in p, "highway" in p, "historic" in p or "barrier" in p)
    cats[key] = cats.get(key, 0) + 1
for k, v in sorted(cats.items(), key=lambda x: -x[1])[:12]:
    print("  cat", k, ":", v)

key_ids = [
    "way/441761566", "way/525823910", "way/441761562",
    "node/8034431020", "way/502015156", "way/502015159", "way/529003259",
    "way/536568422", "way/741784743",
    "way/933819302", "way/933819303", "way/933819304", "way/933819305",
    "relation/6819705", "node/7831309035"
]
print("\n=== KEY LANDMARKS ===")
for kid in key_ids:
    f = feats.get(kid)
    if not f:
        print("MISSING:", kid)
        continue
    g = f["geometry"]
    coords = g["coordinates"]
    print(kid, g["type"], f.get("properties"))
    if g["type"] == "Point":
        print("  coord:", coords)
    elif g["type"] == "LineString":
        print("  pts:", len(coords), coords[0], "->", coords[-1])
    elif g["type"] == "MultiPolygon":
        print("  polys:", len(coords), "first ring pts:", len(coords[0][0]), "holes:", len(coords[0])-1)
        if len(coords[0][0]) <= 15:
            print("  ring0:", coords[0][0])

# Also check features near Xiangmen (within ~80m of 120.6364609, 31.3136086)
print("\n=== NEAR XIANGMEN (~80m) ===")
xlon, xlat = 120.6364609, 31.3136086
def approx_dist(lon, lat):
    dx = (lon - xlon) * 111320 * math.cos(math.radians(xlat))
    dy = (lat - xlat) * 110860
    return math.hypot(dx, dy)

for f in corridor["features"]:
    g = f["geometry"]
    pts = []
    if g["type"] == "Point":
        pts = [g["coordinates"]]
    elif g["type"] == "LineString":
        pts = g["coordinates"]
    elif g["type"] == "MultiPolygon":
        pts = g["coordinates"][0][0]
    if any(approx_dist(pt[0], pt[1]) < 60 for pt in pts):
        print(" ", f["id"], g["type"], f.get("properties"))
