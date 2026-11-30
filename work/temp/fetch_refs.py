import json
import urllib.request
import urllib.parse
from pathlib import Path

ROOT = Path(r"D:\antigravity\Suzhou-Codex-Kit")
REF_DIR = ROOT / "work" / "reference"
REF_DIR.mkdir(parents=True, exist_ok=True)
sources = json.loads((ROOT / "data" / "sources.json").read_text(encoding="utf-8"))

headers = {"User-Agent": "SuzhouOneGlanceBuilder/1.0 (https://www.openstreetmap.org/copyright; educational reference check)"}

def fetch_url(url, out_path, timeout=20):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
        out_path.write_bytes(data)
        return resp.status, len(data), resp.headers.get("Content-Type", "")

results = []
for e in sources["entries"]:
    eid = e["id"]
    rec = {"id": eid, "subject": e["subject"], "license": e["license"], "status": "unchecked", "local": None}
    try:
        if e.get("previewUrl"):
            ext = Path(urllib.parse.urlparse(e["previewUrl"]).path).suffix or ".jpg"
            out = REF_DIR / f"{eid}{ext}"
            st, sz, ct = fetch_url(e["previewUrl"], out)
            rec["status"] = f"OK {st} ({sz}B {ct})"
            rec["local"] = str(out)
        elif "commons.wikimedia.org/wiki/File:" in e["page"]:
            # Query Wikimedia Commons API for thumb URL (1024px)
            fname = urllib.parse.unquote(e["page"].split("/wiki/File:", 1)[1])
            api_url = (
                "https://commons.wikimedia.org/w/api.php?action=query&titles="
                + urllib.parse.quote("File:" + fname)
                + "&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1024&format=json"
            )
            req = urllib.request.Request(api_url, headers=headers)
            with urllib.request.urlopen(req, timeout=20) as resp:
                info = json.loads(resp.read().decode("utf-8"))
            pages = info.get("query", {}).get("pages", {})
            page_obj = next(iter(pages.values()))
            ii = page_obj.get("imageinfo", [{}])[0]
            thumb = ii.get("thumburl") or ii.get("url")
            if thumb:
                out = REF_DIR / f"{eid}.jpg"
                st, sz, ct = fetch_url(thumb, out)
                rec["status"] = f"OK {st} ({sz}B {ct})"
                rec["local"] = str(out)
            else:
                rec["status"] = "NO_THUMB_URL"
        else:
            # Just check HTTP status of reference page
            req = urllib.request.Request(e["page"], headers=headers)
            with urllib.request.urlopen(req, timeout=15) as resp:
                html = resp.read(32768).decode("utf-8", errors="ignore")
                rec["status"] = f"PAGE_OK {resp.status} ({len(html)}B head)"
    except Exception as ex:
        rec["status"] = f"ERR: {type(ex).__name__}: {ex}"
    results.append(rec)
    print(f"{eid}: {rec['status']}")

(REF_DIR / "fetch_summary.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
