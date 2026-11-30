import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();

function findTool(exeName, envVar) {
  if (envVar && process.env[envVar] && existsSync(process.env[envVar])) return process.env[envVar];
  const appBase = "D:\\antigravity\\apps\\ffmpeg";
  if (existsSync(appBase)) {
    for (const entry of readdirSync(appBase)) {
      const cand = join(appBase, entry, "bin", `${exeName}.exe`);
      if (existsSync(cand)) return cand;
    }
  }
  return exeName;
}

const FFMPEG = findTool("ffmpeg", "FFMPEG");
const FFPROBE = findTool("ffprobe", "FFPROBE");

async function runCmd(cmd, args) {
  const actual = cmd === "ffmpeg" ? FFMPEG : cmd === "ffprobe" ? FFPROBE : cmd;
  const { stdout, stderr } = await execFileAsync(actual, args, { maxBuffer: 32 * 1024 * 1024 });
  return { stdout, stderr };
}

function readPngHeader(buf) {
  // PNG signature + IHDR width/height
  if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    return null;
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function main() {
  const report = {
    checkedAt: new Date().toISOString(),
    checks: {},
    passedAll: true,
  };
  const fail = (key, reason, data = {}) => {
    report.checks[key] = { status: "FAIL", reason, ...data };
    report.passedAll = false;
  };
  const pass = (key, data = {}) => {
    report.checks[key] = { status: "PASS", ...data };
  };

  const mp4Path = resolve(ROOT, "output/suzhou-one-glance.mp4");
  const wavPath = resolve(ROOT, "output/score.wav");
  const framesDir = resolve(ROOT, "work/frames");
  const camJsonPath = resolve(ROOT, "reports/camera.json");

  // 1. Check 900 PNGs
  let pngCount = 0;
  let badPngs = [];
  for (let i = 0; i < 900; i++) {
    const p = resolve(framesDir, `frame_${String(i).padStart(4, "0")}.png`);
    if (!existsSync(p)) {
      badPngs.push(`missing:${i}`);
      continue;
    }
    const buf = await readFile(p);
    const hdr = readPngHeader(buf);
    if (!hdr || hdr.width !== 2160 || hdr.height !== 1080) {
      badPngs.push(`invalid:${i}`);
      continue;
    }
    pngCount++;
  }
  if (pngCount === 900 && badPngs.length === 0) {
    pass("png_frames_900", { count: 900, width: 2160, height: 1080 });
  } else {
    fail("png_frames_900", `Expected 900 valid 2160x1080 PNGs, got ${pngCount}`, { badSample: badPngs.slice(0, 10) });
  }

  // 2. Check MP4 via ffprobe (streams, format, nb_read_frames, PTS)
  if (!existsSync(mp4Path)) {
    fail("mp4_probe", "output/suzhou-one-glance.mp4 missing");
  } else {
    const { stdout: probeRaw } = await runCmd("ffprobe", [
      "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", mp4Path,
    ]);
    const probe = JSON.parse(probeRaw);
    const vStream = probe.streams.find((s) => s.codec_type === "video");
    const aStream = probe.streams.find((s) => s.codec_type === "audio");
    const mp4Stat = await stat(mp4Path);

    const vOk =
      vStream &&
      vStream.codec_name === "h264" &&
      vStream.width === 2160 &&
      vStream.height === 1080 &&
      vStream.pix_fmt === "yuv420p" &&
      vStream.sample_aspect_ratio === "1:1" &&
      vStream.display_aspect_ratio === "2:1" &&
      Number(vStream.nb_read_frames) === 900 &&
      vStream.r_frame_rate === "60/1";

    const aOk =
      aStream &&
      aStream.codec_name === "aac" &&
      Number(aStream.sample_rate) === 48000 &&
      Number(aStream.channels) === 2;

    if (vOk && aOk) {
      pass("mp4_probe", {
        bytes: mp4Stat.size,
        video: {
          codec: vStream.codec_name,
          width: vStream.width,
          height: vStream.height,
          pix_fmt: vStream.pix_fmt,
          sar: vStream.sample_aspect_ratio,
          dar: vStream.display_aspect_ratio,
          fps: vStream.r_frame_rate,
          nb_read_frames: Number(vStream.nb_read_frames),
          duration: Number(vStream.duration),
          color_space: vStream.color_space,
          color_range: vStream.color_range,
        },
        audio: {
          codec: aStream.codec_name,
          sample_rate: Number(aStream.sample_rate),
          channels: Number(aStream.channels),
          duration: Number(aStream.duration),
        },
      });
    } else {
      fail("mp4_probe", "Video or audio stream spec mismatch", { vStream, aStream });
    }

    // Check exact PTS sequence for all 900 video frames
    const { stdout: ptsRaw } = await runCmd("ffprobe", [
      "-v", "error", "-select_streams", "v:0",
      "-show_frames", "-show_entries", "frame=best_effort_timestamp_time",
      "-of", "csv=p=0", mp4Path,
    ]);
    const pts = ptsRaw.trim().split(/\r?\n/).filter(Boolean).map(Number);
    let maxPtsErr = 0;
    let dupPts = 0;
    for (let i = 0; i < pts.length; i++) {
      maxPtsErr = Math.max(maxPtsErr, Math.abs(pts[i] - i / 60));
      if (i > 0 && pts[i] <= pts[i - 1]) dupPts++;
    }
    if (pts.length === 900 && maxPtsErr < 0.001 && dupPts === 0) {
      pass("mp4_pts", { count: pts.length, firstPts: pts[0], lastPts: pts[pts.length - 1], maxErrSec: Number(maxPtsErr.toFixed(6)) });
    } else {
      fail("mp4_pts", "PTS spacing or count invalid", { count: pts.length, maxPtsErr, dupPts });
    }

    // Full decode integrity check (-xerror)
    try {
      await runCmd("ffmpeg", ["-v", "error", "-xerror", "-i", mp4Path, "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"]);
      pass("mp4_full_decode", { ok: true });
    } catch (e) {
      fail("mp4_full_decode", e.message);
    }

    // Freeze / Black candidate detection
    const { stderr: fbLog } = await runCmd("ffmpeg", [
      "-hide_banner", "-i", mp4Path,
      "-vf", "freezedetect=n=-60dB:d=0.08,blackdetect=d=0.02:pix_th=0.10",
      "-an", "-f", "null", "-",
    ]);
    const freezeHits = (fbLog.match(/freeze_start/g) || []).length;
    const blackHits = (fbLog.match(/black_start/g) || []).length;
    if (freezeHits === 0 && blackHits === 0) {
      pass("mp4_freeze_black", { freezeHits, blackHits });
    } else {
      fail("mp4_freeze_black", `Detected freeze=${freezeHits}, black=${blackHits}`, { logTail: fbLog.slice(-600) });
    }
  }

  // 3. Check camera.json trajectory, 240Hz clearance, and perspective targets
  if (!existsSync(camJsonPath)) {
    fail("camera_metrics", "reports/camera.json missing");
  } else {
    const cam = JSON.parse(await readFile(camJsonPath, "utf-8"));
    const pm = cam.perspectiveMetrics;
    const sw = cam.sweep240Hz;
    const pOk = pm.pingjiang_f90_f120.subjectRelChange <= 0.08 && pm.pingjiang_f90_f120.fgSpreadRatio >= 1.35;
    const xOk = pm.xiangmen_f420_f450.subjectRelChange <= 0.08 && pm.xiangmen_f420_f450.bgCompressionRatio >= 1.2;
    const gOk = Math.max(pm.jinji_f720_f750_f772.parallaxShiftFraction720to750, pm.jinji_f720_f750_f772.parallaxShiftFraction750to772) >= 0.08;
    const cOk = sw.violationCount === 0 && sw.minClearanceM >= sw.sphereRadiusM;
    if (pOk && xOk && gOk && cOk && cam.frames.length === 900) {
      pass("camera_metrics", { sweep240Hz: sw, perspectiveMetrics: pm, portalRoute: cam.portalRoute });
    } else {
      fail("camera_metrics", "Perspective or clearance threshold failed", { pOk, xOk, gOk, cOk, sweep240Hz: sw, perspectiveMetrics: pm });
    }
  }

  // 4. Check WAV score beat sync & 720,000 samples (via Python exact wave check)
  if (!existsSync(wavPath)) {
    fail("audio_wav", "output/score.wav missing");
  } else {
    const pyCheck = `
import json, math, wave, sys
from array import array
with wave.open(r"${wavPath}", "rb") as w:
    nf, sr, ch, sw = w.getnframes(), w.getframerate(), w.getnchannels(), w.getsampwidth()
    data = array("h", w.readframes(nf))
peak = max(abs(x) for x in data) / 32767.0
accents = [120, 300, 450, 540, 600, 750]
ratios = []
for f in accents:
    off = f * 800 * 2
    win = 384 * 2
    bef = math.sqrt(sum(v*v for v in data[off-win:off]) / win)
    aft = math.sqrt(sum(v*v for v in data[off:off+win]) / win)
    ratios.append(round(aft / max(bef, 1.0), 2))
print(json.dumps({"sampleFrames": nf, "sampleRate": sr, "channels": ch, "sampleWidth": sw, "peak": round(peak, 4), "endZero": not any(data[-2:]), "beatRatios": ratios}))
`;
    const { stdout: wavOut } = await runCmd("python", ["-B", "-c", pyCheck]);
    const wavInfo = JSON.parse(wavOut.trim());
    if (
      wavInfo.sampleFrames === 720000 &&
      wavInfo.sampleRate === 48000 &&
      wavInfo.channels === 2 &&
      wavInfo.peak > 0.4 &&
      wavInfo.peak < 0.98 &&
      wavInfo.beatRatios.every((r) => r > 1.05)
    ) {
      pass("audio_wav", wavInfo);
    } else {
      fail("audio_wav", "WAV spec or beat ratio failed", wavInfo);
    }
  }

  // 5. Check 3-frame reproducibility against work/repro/ if present
  const reproFrames = [0, 450, 840];
  const reproExists = reproFrames.every((f) => existsSync(resolve(ROOT, `work/repro/frame_${String(f).padStart(4, "0")}.png`)));
  if (reproExists) {
    const diffs = {};
    for (const f of reproFrames) {
      const a = resolve(ROOT, `work/frames/frame_${String(f).padStart(4, "0")}.png`);
      const b = resolve(ROOT, `work/repro/frame_${String(f).padStart(4, "0")}.png`);
      const { stderr } = await runCmd("ffmpeg", [
        "-hide_banner", "-i", a, "-i", b,
        "-lavfi", "[0:v]split[a1][a2];[1:v]split[b1][b2];[a1][b1]ssim;[a2][b2]psnr",
        "-f", "null", "-",
      ]);
      const bufA = await readFile(a);
      const bufB = await readFile(b);
      const exactBytes = bufA.equals(bufB);
      const ssimMatch = stderr.match(/All:([\d.]+)/);
      const psnrMatch = stderr.match(/average:([a-zA-Z0-9.]+)/);
      diffs[`frame_${String(f).padStart(4, "0")}`] = {
        exactBytes,
        ssim: ssimMatch ? Number(ssimMatch[1]) : null,
        psnr: psnrMatch ? psnrMatch[1] : null,
      };
    }
    const allHigh = Object.values(diffs).every((d) => d.ssim !== null && d.ssim >= 0.999);
    if (allHigh) pass("repro_3frames", diffs);
    else fail("repro_3frames", "Reproducibility SSIM < 0.999", diffs);
  } else {
    report.checks.repro_3frames = { status: "SKIPPED", reason: "Run node ./tools/render.mjs --mode=repro first" };
  }

  await writeFile(resolve(ROOT, "reports/check_summary.json"), JSON.stringify(report, null, 2), "utf-8");
  console.log(JSON.stringify(report, null, 2));
  if (!report.passedAll) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
