import json, urllib.request, struct, subprocess

# 1. Inspect PE import DLL names of D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe
# 2. Fetch latest BtbN release asset URLs (gpl, non-master, win64)
req = urllib.request.Request(
    "https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/latest",
    headers={"User-Agent": "SuzhouOneGlance/1.0"}
)
with urllib.request.urlopen(req, timeout=15) as r:
    rel = json.loads(r.read().decode("utf-8"))
assets = [a["browser_download_url"] for a in rel.get("assets", []) if "win64-gpl" in a["name"] and a["name"].endswith(".zip")]
print("BtbN win64-gpl assets:")
for u in assets[:10]:
    print(" ", u)
