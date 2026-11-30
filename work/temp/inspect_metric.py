import json
import math

# Pure-Python UTM Zone 51N (EPSG:32651) projection matching WGS84 ellipsoid
def wgs84_to_utm51n(lon_deg, lat_deg):
    a = 6378137.0
    f = 1.0 / 298.257223563
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    k0 = 0.9996
    lon0 = math.radians(123.0)  # Zone 51N central meridian
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    N = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
    T = math.tan(lat) ** 2
    C = ep2 * math.cos(lat) ** 2
    A = math.cos(lat) * (lon - lon0)
    M = a * (
        (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * lat
        - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * lat)
        + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * lat)
        - (35 * e2**3 / 3072) * math.sin(6 * lat)
    )
    E = 500000.0 + k0 * N * (
        A + (1 - T + C) * A**3 / 6 + (5 - 18 * T + T**2 + 72 * C - 58 * ep2) * A**5 / 120
    )
    N_coord = k0 * (
        M
        + N
        * math.tan(lat)
        * (
            A**2 / 2
            + (5 - T + 9 * C + 4 * C**2) * A**4 / 24
            + (61 - 58 * T + T**2 + 600 * C - 330 * ep2) * A**6 / 720
        )
    )
    return E, N_coord

E0, N0 = wgs84_to_utm51n(120.635, 31.314)
def to_world(lon, lat):
    e, n = wgs84_to_utm51n(lon, lat)
    return (e - E0, -(n - N0))  # (X=East, Z=South)

anchors = json.load(open(r"D:\antigravity\Suzhou-Codex-Kit\data\anchors.geojson", encoding="utf-8"))
print("=== ANCHORS IN WORLD (X=East, Z=South) ===")
aw = {}
for f in anchors["features"]:
    lon, lat = f["geometry"]["coordinates"]
    x, z = to_world(lon, lat)
    aw[f["id"]] = (x, z)
    print(f"  {f['id']} ({f['properties']['subject']}): X={x:.2f}, Z={z:.2f}")

def dist2(a, b):
    return math.hypot(a[0]-b[0], a[1]-b[1])
print(f"  P->X = {dist2(aw['P'], aw['X']):.1f} m, X->G = {dist2(aw['X'], aw['G']):.1f} m, G->L = {dist2(aw['G'], aw['L']):.1f} m")

corridor = json.load(open(r"D:\antigravity\Suzhou-Codex-Kit\data\osm\suzhou-corridor.geojson", encoding="utf-8"))
feats = {f["id"]: f for f in corridor["features"]}

print("\n=== PINGJIANG BRIDGE & RIVER ===")
bpts = [to_world(*c) for c in feats["way/441761566"]["geometry"]["coordinates"]]
print("  Bridge way/441761566:", [(round(x,2), round(z,2)) for x, z in bpts], "len=", round(dist2(bpts[0], bpts[1]), 2))

print("\n=== XIANGMEN FOOTPRINT & FOOTWAYS ===")
x_ring = [to_world(*c) for c in feats["way/502015156"]["geometry"]["coordinates"][0][0]]
print("  Tower way/502015156:", [(round(x,2), round(z,2)) for x, z in x_ring])
# Edge lengths and orientations of Xiangmen tower
for i in range(4):
    dx = x_ring[i+1][0] - x_ring[i][0]
    dz = x_ring[i+1][1] - x_ring[i][1]
    L = math.hypot(dx, dz)
    ang = math.degrees(math.atan2(-dz, dx)) # East=0, North=+90
    print(f"    edge {i}: len={L:.2f}m, bearing_from_East_CCW_to_North={ang:.2f} deg")
cx = sum(p[0] for p in x_ring[:4])/4
cz = sum(p[1] for p in x_ring[:4])/4
print(f"  Tower centroid: X={cx:.2f}, Z={cz:.2f} (anchor X={aw['X'][0]:.2f}, {aw['X'][1]:.2f}, delta=({cx-aw['X'][0]:.2f}, {cz-aw['X'][1]:.2f}))")

for wid in ["way/502015159", "way/502015157", "way/1277834188", "way/1297594910", "way/1297594915", "way/502015155"]:
    f = feats.get(wid)
    if not f: continue
    g = f["geometry"]
    coords = g["coordinates"] if g["type"] == "LineString" else g["coordinates"][0][0]
    wpts = [to_world(*c) for c in coords]
    print(f"  {wid} ({g['type']}):", [(round(x,2), round(z,2)) for x, z in wpts[:6]])

print("\n=== GATE OF THE ORIENT PARTS ===")
for wid in ["way/933819302", "way/933819303", "way/933819304", "way/933819305"]:
    ring = [to_world(*c) for c in feats[wid]["geometry"]["coordinates"][0][0]]
    xs = [p[0] for p in ring[:-1]]
    zs = [p[1] for p in ring[:-1]]
    print(f"  {wid}: props={feats[wid]['properties']} cx={sum(xs)/len(xs):.2f} cz={sum(zs)/len(zs):.2f} dX={max(xs)-min(xs):.1f} dZ={max(zs)-min(zs):.1f}")
    if len(ring) <= 6:
        for i in range(len(ring)-1):
            dx = ring[i+1][0] - ring[i][0]
            dz = ring[i+1][1] - ring[i][1]
            print(f"    edge {i}: len={math.hypot(dx,dz):.2f}m, ang_E_to_N={math.degrees(math.atan2(-dz,dx)):.2f} deg")
