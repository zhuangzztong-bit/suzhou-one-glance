import json
import math

cam = json.load(open(r"D:\antigravity\Suzhou-Codex-Kit\reports\camera.json", encoding="utf-8"))
frames = cam["frames"]
max_step = (0, 0)
max_ang = (0, 0)
max_fov_delta = (0, 0)

def qdot(a, b):
    return abs(a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3])

for i in range(1, len(frames)):
    p0, p1 = frames[i-1]["position"], frames[i]["position"]
    step = math.dist(p0, p1)
    if step > max_step[0]:
        max_step = (step, i)
    d = min(1.0, qdot(frames[i-1]["quaternion"], frames[i]["quaternion"]))
    ang = math.degrees(2 * math.acos(d))
    if ang > max_ang[0]:
        max_ang = (ang, i)
    fd = abs(frames[i]["fovDeg"] - frames[i-1]["fovDeg"])
    if fd > max_fov_delta[0]:
        max_fov_delta = (fd, i)

print(f"Frames: {len(frames)} | minClearance: {cam['sweep240Hz']['minClearanceM']}m | violations: {cam['sweep240Hz']['violationCount']}")
print(f"Max step/frame: {max_step[0]:.2f} m at f{max_step[1]}")
print(f"Max yaw/pitch ang/frame: {max_ang[0]:.3f} deg at f{max_ang[1]}")
print(f"Max fov delta/frame: {max_fov_delta[0]:.3f} deg at f{max_fov_delta[1]}")
print("Perspective:", json.dumps(cam["perspectiveMetrics"], indent=2))
