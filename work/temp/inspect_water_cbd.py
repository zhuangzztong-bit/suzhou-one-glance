import json
import math
import sys
sys.path.insert(0, r"D:\antigravity\Suzhou-Codex-Kit\work\temp")
from inspect_metric import to_world, aw, feats

# Inspect Pingjiang River (way/525823910) width & alignment between Z=-630 and Z=-490
river_ring = [to_world(*c) for c in feats["way/525823910"]["geometry"]["coordinates"][0][0]]
print("=== PINGJIANG RIVER SLICES (south of bridge P at X=-586.19, Z=-610.45) ===")
for z_target in [-620, -610.45, -598, -580, -550, -520, -500]:
    xs = []
    for i in range(len(river_ring) - 1):
        x1, z1 = river_ring[i]
        x2, z2 = river_ring[i+1]
        if (z1 <= z_target <= z2) or (z2 <= z_target <= z1):
            if abs(z2 - z1) > 1e-6:
                t = (z_target - z1) / (z2 - z1)
                xs.append(x1 + t * (x2 - x1))
    xs.sort()
    if len(xs) >= 2:
        w = xs[-1] - xs[0]
        mid = 0.5 * (xs[0] + xs[-1])
        print(f"  Z={z_target:7.2f}: west={xs[0]:7.2f}, east={xs[-1]:7.2f}, mid={mid:7.2f}, width={w:5.2f}m (dx from P={mid - aw['P'][0]:+.2f})")

# Inspect Jinji Lake (relation/6819705) west shoreline near G (Z = -700 .. -200)
lake_outer = [to_world(*c) for c in feats["relation/6819705"]["geometry"]["coordinates"][0][0]]
print("\n=== JINJI LAKE WEST SHORELINE NEAR G (G at X=3794.32, Z=-461.73) ===")
for z_target in [-700, -600, -520, -461.73, -400, -300, -200]:
    xs = []
    for i in range(len(lake_outer) - 1):
        x1, z1 = lake_outer[i]
        x2, z2 = lake_outer[i+1]
        if (z1 <= z_target <= z2) or (z2 <= z_target <= z1):
            if abs(z2 - z1) > 1e-6:
                t = (z_target - z1) / (z2 - z1)
                xs.append(x1 + t * (x2 - x1))
    xs.sort()
    if xs:
        print(f"  Z={z_target:7.2f}: west_shore_X={xs[0]:7.2f} (dist east of G = {xs[0] - aw['G'][0]:.1f}m), east_shore_X={xs[-1]:7.2f}")

# Inspect nearby tall buildings north/east/west of Gate of the Orient (within 400m of G)
print("\n=== BUILDINGS NEAR GATE OF THE ORIENT (within 350m of G) ===")
gx, gz = aw["G"]
nearby = []
for fid, f in feats.items():
    p = f.get("properties", {})
    if f["geometry"]["type"] != "MultiPolygon": continue
    if "building" not in p and "building:part" not in p: continue
    ring = [to_world(*c) for c in f["geometry"]["coordinates"][0][0]]
    cx = sum(pt[0] for pt in ring)/len(ring)
    cz = sum(pt[1] for pt in ring)/len(ring)
    d = math.hypot(cx - gx, cz - gz)
    if d < 350:
        nearby.append((d, fid, cx - gx, cz - gz, p.get("height"), p.get("building:levels"), p.get("name")))
for item in sorted(nearby)[:25]:
    print(f"  d={item[0]:5.1f}m {item[1]:14s} dX={item[2]:+6.1f} dZ={item[3]:+6.1f} h={item[4]} lv={item[5]} name={item[6]}")
