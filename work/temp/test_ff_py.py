import subprocess, sys

ff = r"D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe"
for flags_name, flags in [("default", 0), ("CREATE_NO_WINDOW", subprocess.CREATE_NO_WINDOW)]:
    r = subprocess.run([ff, "-version"], capture_output=True, text=True, creationflags=flags)
    print(flags_name, "rc=", r.returncode, "hex=", hex(r.returncode & 0xFFFFFFFF), "out=", r.stdout[:120], "err=", r.stderr[:120])
