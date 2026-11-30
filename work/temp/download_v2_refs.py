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
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))

def list_category(cat, limit=30):
    data = api_get({
        "action": "query",
        "format": "json",
        "generator": "categorymembers",
        "gcmtitle": f"Category:{cat}",
        "gcmtype": "file",
        "gcmlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|extmetadata|mime",
        "iiurlwidth": 1280,
    })
    pages = data.get("query", {}).get("pages", {})
    out = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        if not ii or ii.get("mime") not in ("image/jpeg", "image/png"):
            continue
        w, h = ii.get("width", 0), ii.get("height", 0)
        if w < 1000 or h < 650:
            continue
        meta = ii.get("extmetadata", {})
        def clean(k):
            return re.sub(r"<[^>]+>", "", str(meta.get(k, {}).get("value", ""))).strip()
        out.append({
            "title": p.get("title", ""),
            "width": w,
            "height": h,
            "thumburl": ii.get("thumburl") or ii.get("url"),
            "url": ii.get("url"),
            "descriptionurl": ii.get("descriptionurl"),
            "artist": clean("Artist")[:120],
            "license": clean("LicenseShortName")[:80],
            "date": clean("DateTimeOriginal")[:40] or clean("DateTime")[:40],
        })
    return out

def search_exact(query, limit=15):
    data = api_get({
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrnamespace": 6,
        "gsrsearch": query,
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|extmetadata|mime",
        "iiurlwidth": 1280,
    })
    pages = data.get("query", {}).get("pages", {})
    out = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        if not ii or ii.get("mime") not in ("image/jpeg", "image/png"):
            continue
        w, h = ii.get("width", 0), ii.get("height", 0)
        if w < 1000 or h < 650:
            continue
        meta = ii.get("extmetadata", {})
        def clean(k):
            return re.sub(r"<[^>]+>", "", str(meta.get(k, {}).get("value", ""))).strip()
        out.append({
            "title": p.get("title", ""),
            "width": w,
            "height": h,
            "thumburl": ii.get("thumburl") or ii.get("url"),
            "url": ii.get("url"),
            "descriptionurl": ii.get("descriptionurl"),
            "artist": clean("Artist")[:120],
            "license": clean("LicenseShortName")[:80],
            "date": clean("DateTimeOriginal")[:40] or clean("DateTime")[:40],
        })
    return out

def download(url, dest):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    with open(dest, "wb") as f:
        f.write(data)
    return len(data)

# Gather targeted categories & searches
pj_cat = list_category("Pingjiang_Road", 40)
gt_cat = list_category("Gate_of_the_Orient", 40)
jj_cat = list_category("Jinji_Lake", 40)
sc_cat = list_category("Suzhou_Center", 30)
xm_res = search_exact("Xiangmen Suzhou", 10)
pj_night = search_exact('"Pingjiang" Suzhou night OR dusk OR evening OR lantern', 12)
jj_night = search_exact('"Gate of the Orient" night OR dusk OR sunset OR twilight', 15)

print(f"Counts: Pingjiang={len(pj_cat)}, PJ_night={len(pj_night)}, Xiangmen={len(xm_res)}, Gate={len(gt_cat)}, Gate_night={len(jj_night)}, Jinji={len(jj_cat)}, SuzhouCenter={len(sc_cat)}")

def pick_best(items, keywords_pref=(), max_n=3, avoid=()):
    scored = []
    for it in items:
        t = it["title"].lower()
        if any(a in t for a in avoid):
            continue
        score = 0
        if 1.2 <= it["width"] / max(1, it["height"]) <= 2.3:
            score += 3
        for kw in keywords_pref:
            if kw in t:
                score += 5
        score += min(4, it["width"] / 1500.0)
        scored.append((score, it))
    scored.sort(key=lambda x: x[0], reverse=True)
    picked = []
    seen = set()
    for _, it in scored:
        if it["title"] in seen:
            continue
        seen.add(it["title"])
        picked.append(it)
        if len(picked) >= max_n:
            break
    return picked

selected = []
for tag, items, prefs, n in [
    ("PJ_canal", pj_cat, ("canal", "bridge", "boat", "river", "202", "2019", "2018", "evening", "sunset"), 3),
    ("PJ_night", pj_night, ("night", "evening", "lantern", "dusk", "canal"), 2),
    ("XM_gate", xm_res, ("xiangmen", "2017", "001", "002", "003", "004"), 3),
    ("GT_orient", gt_cat + jj_night, ("night", "sunset", "dusk", "twilight", "evening", "lake", "skyline", "suzhou center"), 4),
    ("SC_jinjihu", sc_cat + jj_cat, ("night", "sunset", "dusk", "skyline", "center", "wing", "reflection"), 3),
]:
    picks = pick_best(items, prefs, n, avoid=("map", "sign", "station", "metro", "interior", "logo"))
    for idx, p in enumerate(picks, 1):
        fname = f"{tag}_{idx}.jpg"
        dest = os.path.join(OUT_DIR, fname)
        try:
            sz = download(p["thumburl"], dest)
            p["local_file"] = fname
            p["tag"] = tag
            selected.append(p)
            print(f"  OK {fname} ({sz//1024} KB): {p['title']} | {p['artist']} | {p['license']}")
        except Exception as e:
            print(f"  FAIL {fname}: {e}")

with open(os.path.join(OUT_DIR, "selected_refs.json"), "w", encoding="utf-8") as f:
    json.dump(selected, f, ensure_ascii=False, indent=2)
print(f"Downloaded {len(selected)} high-res reference photos.")
