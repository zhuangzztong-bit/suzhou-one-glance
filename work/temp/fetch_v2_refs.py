import json
import os
import re
import urllib.parse
import urllib.request

OUT_DIR = r"D:\antigravity\Suzhou-Codex-Kit\work\reference\v2"
os.makedirs(OUT_DIR, exist_ok=True)

HEADERS = {
    "User-Agent": "SuzhouOneGlanceRefResearch/2.0 (https://commons.wikimedia.org; educational 3D reference)"
}

def api_get(params):
    qs = urllib.parse.urlencode(params)
    url = f"https://commons.wikimedia.org/w/api.php?{qs}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

def search_commons(query, limit=12):
    data = api_get({
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrnamespace": 6,
        "gsrsearch": query,
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|extmetadata|mime",
        "iiurlwidth": 1400,
    })
    pages = data.get("query", {}).get("pages", {})
    out = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        if not ii:
            continue
        mime = ii.get("mime", "")
        if mime not in ("image/jpeg", "image/png"):
            continue
        w = ii.get("width", 0)
        h = ii.get("height", 0)
        if w < 1000 or h < 600:
            continue
        meta = ii.get("extmetadata", {})
        def clean(k):
            v = meta.get(k, {}).get("value", "")
            return re.sub(r"<[^>]+>", "", str(v)).strip()
        out.append({
            "title": p.get("title", ""),
            "width": w,
            "height": h,
            "aspect": round(w / max(1, h), 2),
            "thumburl": ii.get("thumburl") or ii.get("url"),
            "url": ii.get("url"),
            "descriptionurl": ii.get("descriptionurl"),
            "artist": clean("Artist")[:120],
            "license": clean("LicenseShortName")[:80],
            "date": clean("DateTimeOriginal")[:40] or clean("DateTime")[:40],
        })
    # prefer landscape high-res photos
    out.sort(key=lambda x: (1 if 1.25 <= x["aspect"] <= 2.4 else 0, x["width"]), reverse=True)
    return out

queries = {
    "pingjiang_canal": "Pingjiang Road Suzhou canal bridge",
    "pingjiang_night": "Pingjiang Road Suzhou evening OR night OR sunset OR boat",
    "pingjiang_roofs": "Suzhou old town roofs OR Pingjiang historic",
    "xiangmen": "Xiangmen Suzhou gate",
    "xiangmen_moat": "Suzhou city wall moat gate",
    "gate_orient": "Gate of the Orient Suzhou Jinji Lake",
    "suzhou_center": "Suzhou Center Jinji Lake skyline sunset OR twilight OR night",
}

catalog = {}
for k, q in queries.items():
    try:
        res = search_commons(q, limit=12)
        catalog[k] = res
        print(f"=== {k} ({len(res)} results) ===")
        for i, item in enumerate(res[:5]):
            print(f"  [{i}] {item['title']} ({item['width']}x{item['height']}, {item['license']}) -> {item['artist']}")
    except Exception as e:
        print(f"ERROR {k}: {e}")
        catalog[k] = []

with open(os.path.join(OUT_DIR, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, ensure_ascii=False, indent=2)
print("Saved catalog.json")
