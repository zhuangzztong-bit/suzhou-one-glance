import subprocess, os

ff = r"D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe"
ffp = r"D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffprobe.exe"

for cwd in [r"D:\antigravity\Suzhou-Codex-Kit", r"C:\Windows"]:
    r = subprocess.run([ff, "-version"], cwd=cwd, capture_output=True, text=True)
    print("cwd=", cwd, "rc=", r.returncode, "hex=", hex(r.returncode & 0xFFFFFFFF), "out=", r.stdout[:100])

# Also test from cmd.exe /c cd /d D:\antigravity\Suzhou-Codex-Kit && ffmpeg -version
r2 = subprocess.run(["cmd.exe", "/c", "cd /d D:\\antigravity\\Suzhou-Codex-Kit && D:\\creator\\ffmpeg\\ffmpeg-master-latest-win64-gpl\\bin\\ffprobe.exe -v error -show_streams -of json output\\score.wav"], capture_output=True, text=True)
print("cmd /c rc=", r2.returncode, "out=", r2.stdout[:200], "err=", r2.stderr[:120])
