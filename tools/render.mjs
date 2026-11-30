import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { startStaticServer } from "./devServer.mjs";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const getArg = (name, def) => {
  const found = args.find((a) => a.startsWith(`--${name}=`));
  return found ? found.split("=").slice(1).join("=") : def;
};

const MODE = getArg("mode", "stills"); // stills | preview | full | repro
const FROM_FRAME = Number(getArg("from", "0"));
const TO_FRAME = Number(getArg("to", "899"));
const FORCE = args.includes("--force");
const SCALE = MODE === "preview" ? 0.5 : Number(getArg("scale", MODE === "stills" ? "1" : "1"));
const MIN_SAMPLES = Number(getArg("samples", MODE === "preview" ? "2" : "4"));
const MAX_SAMPLES = Number(getArg("maxSamples", MODE === "preview" ? "4" : "8"));
const SHUTTER_FRAMES = Number(getArg("shutter", "0.5")); // 0.5 frame shutter per TECHNICAL_SPEC.md

const JIT4 = [
  [-0.375, -0.125],
  [0.125, -0.375],
  [0.375, 0.125],
  [-0.125, 0.375],
];

const CHROME_CANDIDATES = [
  process.env.CHROMIUM_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

async function computeSourceHash() {
  const h = createHash("sha256");
  const files = [
    "index.html",
    "TIMELINE.json",
    "data/anchors.geojson",
    "src/main.js",
    "src/geo/projection.js",
    "src/geo/osmLoader.js",
    "src/camera/timeline.js",
    "src/scenes/materials.js",
    "src/scenes/pingjiang.js",
    "src/scenes/xiangmen.js",
    "src/scenes/jinjihu.js",
    "src/scenes/corridorCity.js",
    "src/render/waterReflector.js",
    "src/render/inkPipeline.js",
    "src/render/overlay.js",
  ];
  for (const f of files) {
    const abs = resolve(ROOT, f);
    if (existsSync(abs)) {
      h.update(f);
      h.update(await readFile(abs));
    }
  }
  return h.digest("hex").slice(0, 16);
}

function findFfmpeg() {
  if (process.env.FFMPEG && existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  const appBase = "D:\\antigravity\\apps\\ffmpeg";
  if (existsSync(appBase)) {
    for (const entry of readdirSync(appBase)) {
      const cand = join(appBase, entry, "bin", "ffmpeg.exe");
      if (existsSync(cand)) return cand;
    }
  }
  return "ffmpeg";
}

function runFfmpeg(ffArgs) {
  return new Promise((resolvePromise, reject) => {
    const ff = spawn(findFfmpeg(), ffArgs, { stdio: "inherit" });
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`ffmpeg exited with code ${code}`));
    });
  });
}

function buildSampleList(frame, sampleCount) {
  const dtMs = 1000 / 60;
  const maxMs = (899 * 1000) / 60;
  const midMs = frame * dtMs;
  if (sampleCount <= 1) {
    return [[Math.max(0, Math.min(maxMs, midMs)), 0, 0]];
  }
  const halfSpan = dtMs * SHUTTER_FRAMES * 0.5;
  const list = [];
  for (let j = 0; j < sampleCount; j++) {
    const u = (j + 0.5) / sampleCount - 0.5;
    const t = Math.max(0, Math.min(maxMs, midMs + u * halfSpan * 2));
    const jit = JIT4[j % JIT4.length];
    list.push([t, jit[0], jit[1]]);
  }
  return list;
}

async function main() {
  const timeline = JSON.parse(await readFile(resolve(ROOT, "TIMELINE.json"), "utf-8"));
  const buildHash = await computeSourceHash();
  const width = Math.round(2160 * SCALE);
  const height = Math.round(1080 * SCALE);

  const srv = await startStaticServer(ROOT, 0);
  const executablePath = findChrome();
  const launchOpts = {
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args:
      process.env.WEBGL_SOFTWARE === "1"
        ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : ["--enable-webgl", "--ignore-gpu-blocklist"],
  };

  let browser;
  const errors = [];
  try {
    browser = await chromium.launch(launchOpts);
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (err) => {
      console.error("[pageerror]", err.message);
      errors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        console.error("[console.error]", msg.text());
        errors.push(msg.text());
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        const line = `HTTP ${res.status()} ${res.url()}`;
        console.error("[network]", line);
        errors.push(line);
      }
    });

    const url = `http://127.0.0.1:${srv.port}/index.html?scale=${SCALE}`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(
      () =>
        window.READY &&
        typeof window.render === "function" &&
        typeof window.renderMany === "function" &&
        typeof window.probe === "function" &&
        typeof window.setJitter === "function",
      undefined,
      { timeout: 90000 }
    );
    await page.evaluate(() => window.READY);

    const info = await page.evaluate(() => window.__info());
    console.log("[scene]", JSON.stringify({ ...info, buildHash, mode: MODE, samples: `${MIN_SAMPLES}-${MAX_SAMPLES}` }));
    if (errors.length) {
      throw new Error(`Browser initialization errors:\n${errors.join("\n")}`);
    }

    const frameLocator = page.locator("#frame");

    // Helper: estimate max screen pixel motion across one frame using window.probe
    async function adaptiveSamples(frame) {
      if (MIN_SAMPLES >= MAX_SAMPLES) return MIN_SAMPLES;
      const dtMs = 1000 / 60;
      const maxMs = (899 * 1000) / 60;
      const a = Math.max(0, frame * dtMs - dtMs * SHUTTER_FRAMES * 0.5);
      const b = Math.min(maxMs, frame * dtMs + dtMs * SHUTTER_FRAMES * 0.5);
      const pxMove = await page.evaluate(
        ([t0, t1]) => {
          const P = window.probe(t0);
          const Q = window.probe(t1);
          let m = 0;
          for (let i = 0; i < P.length; i++) {
            const u = P[i], v = Q[i];
            if (Math.abs(u[2]) < 1 && Math.abs(v[2]) < 1 && Math.abs(u[0]) < 1300 && Math.abs(v[0]) < 1300) {
              m = Math.max(m, Math.hypot(u[0] - v[0], u[1] - v[1]));
            }
          }
          return m;
        },
        [a, b]
      );
      return pxMove > 14 ? MAX_SAMPLES : MIN_SAMPLES;
    }

    if (MODE === "stills") {
      await mkdir(resolve(ROOT, "reports/stills"), { recursive: true });
      // Export full 900-frame camera & collision & perspective report!
      const camReport = await page.evaluate(() => window.exportCameraReport());
      await writeFile(resolve(ROOT, "reports/camera.json"), JSON.stringify(camReport, null, 2), "utf-8");
      console.log(
        "[camera]",
        JSON.stringify({
          minClearanceM: camReport.sweep240Hz.minClearanceM,
          minSample: camReport.sweep240Hz.minSample,
          violations: camReport.sweep240Hz.violationCount,
          perspective: camReport.perspectiveMetrics,
        })
      );

      // Include all inspection frames from TIMELINE.json + ACCEPTANCE.md (add f510 explicitly)
      const frameSet = new Set([...timeline.inspectionFrames, 510]);
      const framesToRender = [...frameSet].sort((a, b) => a - b);
      const tStart = Date.now();
      for (const f of framesToRender) {
        const samples = buildSampleList(f, MIN_SAMPLES);
        await page.evaluate((s) => window.renderMany(s), samples);
        const outFile = resolve(ROOT, `reports/stills/frame_${String(f).padStart(4, "0")}.png`);
        await frameLocator.screenshot({ path: outFile });
      }
      const elapsedSec = ((Date.now() - tStart) / 1000).toFixed(2);
      console.log(`[stills] Rendered ${framesToRender.length} stills (${width}x${height}) in ${elapsedSec}s (${(elapsedSec / framesToRender.length).toFixed(2)}s/frame)`);
    } else if (MODE === "repro") {
      const reproDir = resolve(ROOT, "work/repro");
      await mkdir(reproDir, { recursive: true });
      const reproFrames = [0, 450, 840];
      for (const f of reproFrames) {
        const k = await adaptiveSamples(f);
        const samples = buildSampleList(f, k);
        await page.evaluate((s) => window.renderMany(s), samples);
        const outFile = resolve(reproDir, `frame_${String(f).padStart(4, "0")}.png`);
        await frameLocator.screenshot({ path: outFile });
      }
      console.log(`[repro] Re-rendered frames ${reproFrames.join(", ")} cleanly to work/repro/`);
    } else if (MODE === "preview") {
      const prevDir = resolve(ROOT, "work/preview/frames");
      await mkdir(prevDir, { recursive: true });
      const tStart = Date.now();
      for (let f = 0; f < 900; f++) {
        const samples = buildSampleList(f, MIN_SAMPLES);
        await page.evaluate((s) => window.renderMany(s), samples);
        const outFile = resolve(prevDir, `frame_${String(f).padStart(4, "0")}.png`);
        await frameLocator.screenshot({ path: outFile });
        if (f % 100 === 0 || f === 899) {
          console.log(`[preview] frame ${f}/899 (${((Date.now() - tStart) / 1000).toFixed(1)}s)`);
        }
      }
      const outPrev = resolve(ROOT, "work/preview/suzhou-preview.mp4");
      const scoreWav = resolve(ROOT, "output/score.wav");
      await runFfmpeg([
        "-hide_banner", "-y",
        "-framerate", "60",
        "-start_number", "0",
        "-i", resolve(prevDir, "frame_%04d.png"),
        "-i", scoreWav,
        "-map", "0:v:0", "-map", "1:a:0",
        "-vf", "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1",
        "-c:v", "libx264", "-preset", "fast", "-crf", "20",
        "-r", "60", "-fps_mode", "cfr", "-frames:v", "900",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-t", "15", "-movflags", "+faststart",
        outPrev,
      ]);
      console.log(`[preview] Done: ${outPrev} in ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
    } else if (MODE === "full") {
      const framesDir = resolve(ROOT, "work/frames");
      await mkdir(framesDir, { recursive: true });
      const manifestPath = resolve(framesDir, "manifest.json");
      let manifest = { buildHash: "", width, height, minSamples: MIN_SAMPLES, maxSamples: MAX_SAMPLES, frames: {} };
      if (!FORCE && existsSync(manifestPath)) {
        try {
          const prev = JSON.parse(await readFile(manifestPath, "utf-8"));
          if (
            prev.buildHash === buildHash &&
            prev.width === width &&
            prev.height === height &&
            prev.minSamples === MIN_SAMPLES &&
            prev.maxSamples === MAX_SAMPLES
          ) {
            manifest = prev;
            console.log(`[full] Resuming buildHash=${buildHash} (${Object.keys(manifest.frames).length} cached frames)`);
          }
        } catch {
          // ignore corrupt manifest
        }
      }
      manifest.buildHash = buildHash;
      manifest.renderer = info.renderer;
      manifest.webgl = info.webgl;

      // Also refresh reports/camera.json for this exact buildHash
      const camReport = await page.evaluate(() => window.exportCameraReport());
      await mkdir(resolve(ROOT, "reports"), { recursive: true });
      await writeFile(resolve(ROOT, "reports/camera.json"), JSON.stringify(camReport, null, 2), "utf-8");

      const tStart = Date.now();
      let renderedCount = 0;
      let totalSampleRenders = 0;

      for (let f = FROM_FRAME; f <= TO_FRAME; f++) {
        const fname = `frame_${String(f).padStart(4, "0")}.png`;
        const outFile = resolve(framesDir, fname);
        if (!FORCE && manifest.frames[fname] === buildHash && existsSync(outFile)) {
          const st = await stat(outFile);
          if (st.size > 10000) continue;
        }
        const k = await adaptiveSamples(f);
        const samples = buildSampleList(f, k);
        await page.evaluate((s) => window.renderMany(s), samples);
        await frameLocator.screenshot({ path: outFile });
        manifest.frames[fname] = buildHash;
        renderedCount++;
        totalSampleRenders += k;

        if (renderedCount % 30 === 0 || f === TO_FRAME) {
          await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");
          const elapsed = (Date.now() - tStart) / 1000;
          const rate = renderedCount / Math.max(0.01, elapsed);
          const rem = (TO_FRAME - f) / Math.max(0.01, rate);
          console.log(
            `[full] frame ${f}/${TO_FRAME} (rendered=${renderedCount}, ${rate.toFixed(2)} fps, elapsed=${elapsed.toFixed(0)}s, eta=${rem.toFixed(0)}s)`
          );
        }
      }
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");

      // Refresh key stills directly from the authoritative full-res PNGs so reports/stills matches output 1:1
      await mkdir(resolve(ROOT, "reports/stills"), { recursive: true });
      const stillSet = new Set([...timeline.inspectionFrames, 510]);
      for (const sf of stillSet) {
        const src = resolve(framesDir, `frame_${String(sf).padStart(4, "0")}.png`);
        if (existsSync(src)) {
          const buf = await readFile(src);
          await writeFile(resolve(ROOT, `reports/stills/frame_${String(sf).padStart(4, "0")}.png`), buf);
        }
      }

      // Encode final MP4 using the EXACT TECHNICAL_SPEC.md FFmpeg pipeline if full 0..899 rendered
      if (FROM_FRAME === 0 && TO_FRAME === 899) {
        // Release Chromium GPU/RAM cleanly BEFORE spawning libx264 encoder!
        await browser?.close();
        browser = null;
        const existingPngs = (await readdir(framesDir)).filter((n) => /^frame_\d{4}\.png$/.test(n));
        if (existingPngs.length !== 900) {
          throw new Error(`Expected 900 PNGs in work/frames, found ${existingPngs.length}`);
        }
        const partMp4 = resolve(ROOT, "output/suzhou-one-glance.part.mp4");
        const finalMp4 = resolve(ROOT, "output/suzhou-one-glance.mp4");
        const scoreWav = resolve(ROOT, "output/score.wav");
        await runFfmpeg([
          "-hide_banner", "-y",
          "-framerate", "60",
          "-start_number", "0",
          "-i", resolve(framesDir, "frame_%04d.png"),
          "-i", scoreWav,
          "-map", "0:v:0", "-map", "1:a:0",
          "-vf", "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1",
          "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-threads", "8",
          "-r", "60", "-fps_mode", "cfr", "-frames:v", "900",
          "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
          "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
          "-t", "15", "-movflags", "+faststart",
          partMp4,
        ]);
        await rename(partMp4, finalMp4);
        console.log(
          `[full] Encoded ${finalMp4} (${renderedCount} rendered frames, ${totalSampleRenders} GPU sub-renders, total ${((Date.now() - tStart) / 1000).toFixed(1)}s)`
        );
      }
    }

    if (errors.length) {
      throw new Error(`Errors occurred during render:\n${errors.join("\n")}`);
    }
  } finally {
    await browser?.close();
    await srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
