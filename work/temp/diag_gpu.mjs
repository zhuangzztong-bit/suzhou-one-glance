import { chromium } from "playwright";
import { existsSync } from "fs";
import { startStaticServer } from "../../tools/devServer.mjs";

const chromeCandidates = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];
const executablePath = chromeCandidates.find((p) => existsSync(p));
const srv = await startStaticServer("D:/antigravity/Suzhou-Codex-Kit", 0);
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1080, height: 540 } });
page.on("console", (m) => console.log(`[console ${m.type()}]`, m.text()));
page.on("pageerror", (e) => console.log(`[pageerror]`, e.message));

// Inspect individual scene modules BEFORE full render!
await page.goto(`http://127.0.0.1:${srv.port}/index.html?scale=0.5`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const diag = await page.evaluate(async () => {
  const gl = document.getElementById("gl").getContext("webgl2");
  return {
    exists: !!gl,
    lost: gl ? gl.isContextLost() : null,
    info: typeof window.__info === "function" ? window.__info() : null,
  };
});
console.log("Page diag:", diag);

// Now test loading scene builders individually in a fresh blank page to find which one triggers context loss!
const page2 = await browser.newPage({ viewport: { width: 640, height: 360 } });
page2.on("console", (m) => console.log(`[p2 ${m.type()}]`, m.text()));
page2.on("pageerror", (e) => console.log(`[p2 err]`, e.message));
await page2.goto(`http://127.0.0.1:${srv.port}/index.html?scale=0.25`, { waitUntil: "commit" });
await page2.setContent(`
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
<canvas id="c" width="512" height="256"></canvas>
`);
const res2 = await page2.evaluate(async () => {
  const THREE = await import("three");
  const { projectAnchors } = await import("/src/geo/projection.js");
  const { parseOsmCorridor } = await import("/src/geo/osmLoader.js");
  const { createSuzhouMaterials } = await import("/src/scenes/materials.js");
  const { buildPingjiangHero } = await import("/src/scenes/pingjiang.js");
  const { buildXiangmenHero } = await import("/src/scenes/xiangmen.js");
  const { buildJinjiHero } = await import("/src/scenes/jinjihu.js");
  const { buildCorridorCity } = await import("/src/scenes/corridorCity.js");

  const [anchorsGeo, osmGeo] = await Promise.all([
    fetch("/data/anchors.geojson").then((r) => r.json()),
    fetch("/data/osm/suzhou-corridor.geojson").then((r) => r.json()),
  ]);
  const anchors = projectAnchors(anchorsGeo);
  const osmData = parseOsmCorridor(osmGeo);
  const materials = createSuzhouMaterials();

  const canvas = document.getElementById("c");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const gl = renderer.getContext();
  const cam = new THREE.PerspectiveCamera(45, 2, 0.25, 5000);
  cam.position.set(0, 50, 100);
  cam.lookAt(0, 0, 0);

  const report = {};
  const builders = [
    ["pingjiang", () => buildPingjiangHero(materials, anchors, osmData, { GLOW: [], NOINK: [], TICK: [], COLLIDERS: [] })],
    ["xiangmen", () => buildXiangmenHero(materials, anchors, osmData, { GLOW: [], NOINK: [], TICK: [], COLLIDERS: [] })],
    ["jinjihu", () => buildJinjiHero(materials, anchors, osmData, { GLOW: [], NOINK: [], TICK: [], COLLIDERS: [] })],
    ["corridor", () => buildCorridorCity(materials, anchors, osmData, { GLOW: [], NOINK: [], TICK: [], COLLIDERS: [] }).group],
  ];

  for (const [name, fn] of builders) {
    const sc = new THREE.Scene();
    sc.add(new THREE.AmbientLight(0xffffff, 1));
    const g = fn();
    let meshes = 0, verts = 0, nans = 0, maxVerts = 0;
    g.traverse((o) => {
      if (o.isMesh && o.geometry) {
        meshes++;
        const pos = o.geometry.attributes.position;
        if (pos) {
          verts += pos.count;
          if (pos.count > maxVerts) maxVerts = pos.count;
          for (let i = 0; i < Math.min(pos.array.length, 5000); i++) {
            if (!Number.isFinite(pos.array[i])) { nans++; break; }
          }
        }
      }
    });
    sc.add(g);
    renderer.render(sc, cam);
    report[name] = { meshes, verts, maxVerts, nans, lost: gl.isContextLost(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  }
  return report;
});
console.log("Per-scene diag:", JSON.stringify(res2, null, 2));

await browser.close();
await srv.close();
