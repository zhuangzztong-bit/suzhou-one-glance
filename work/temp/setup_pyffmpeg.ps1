#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$dir = 'D:\antigravity\apps\pyffmpeg'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
python -m pip install --no-cache-dir --target $dir imageio-ffmpeg -i https://pypi.tuna.tsinghua.edu.cn/simple
$py = @'
import sys, subprocess
sys.path.insert(0, r"D:\antigravity\apps\pyffmpeg")
import imageio_ffmpeg
ff = imageio_ffmpeg.get_ffmpeg_exe()
print("FFMPEG_EXE=", ff)
r = subprocess.run([ff, "-version"], capture_output=True, text=True)
print("RC=", r.returncode, "HEX=", hex(r.returncode & 0xFFFFFFFF))
print(r.stdout[:300])
print(r.stderr[:200])
'@
$py | python -B -
