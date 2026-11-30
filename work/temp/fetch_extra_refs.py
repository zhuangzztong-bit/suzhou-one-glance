import re, urllib.request, urllib.parse
from pathlib import Path

REF_DIR = Path(r"D:\antigravity\Suzhou-Codex-Kit\work\reference\extra")
REF_DIR.mkdir(parents=True, exist_ok=True)
headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}

pages = {
    "P4_bridge": "https://dfzb.suzhou.gov.cn/dfzb/szdq/201811/93f014f81a794a7292a8b29a427149d0.shtml",
    "P1_pingjiang": "https://water.suzhou.gov.cn/slj/gsq/202512/f62cb034b64749a780f78ca7a50f824a.shtml",
    "P3_aerial": "https://zfcjj.suzhou.gov.cn/szszjj/szdayl/202603/3c66b395873c49c1800223c950af07be.shtml",
    "X3_morning": "https://www.suzhou.gov.cn/szsrmzf/tpxw/202502/860d5b425cac48f29dae7016b8a59451.shtml",
}

for tag, url in pages.items():
    try:
        req = urllib.request.Request(url, headers=headers)
        html = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", errors="ignore")
        imgs = re.findall(r'<img[^>]+src=["\']([^"\']+\.(?:jpg|jpeg|png))["\']', html, re.I)
        kept = []
        for idx, src in enumerate(imgs):
            full = urllib.parse.urljoin(url, src)
            if any(skip in full.lower() for skip in ["logo", "icon", "qrcode", "banner", "ghs", "jiucuo", "red.png"]):
                continue
            out = REF_DIR / f"{tag}_{idx}{Path(urllib.parse.urlparse(full).path).suffix.lower()}"
            try:
                data = urllib.request.urlopen(urllib.request.Request(full, headers=headers), timeout=15).read()
                if len(data) > 15000:
                    out.write_bytes(data)
                    kept.append((out.name, len(data)))
            except Exception as ex:
                pass
            if len(kept) >= 3:
                break
        print(f"{tag}: downloaded {kept}")
    except Exception as ex:
        print(f"{tag}: ERR {ex}")
