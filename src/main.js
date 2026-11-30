import * as THREE from "three";
import { projectAnchors } from "./geo/projection.js";
import { parseOsmCorridor } from "./geo/osmLoader.js";
import { createCameraRig, PINGJIANG_BRIDGE, XIANGMEN_PORTAL } from "./camera/timeline.js";
import { createSuzhouMaterials } from "./scenes/materials.js";
import { buildPingjiangHero } from "./scenes/pingjiang.js";
import { buildXiangmenHero } from "./scenes/xiangmen.js";
import { buildJinjiHero } from "./scenes/jinjihu.js";
import { buildCorridorCity } from "./scenes/corridorCity.js";
import { mergeStaticGroupByMaterial } from "./scenes/mergeUtil.js";
import { createWaterReflector } from "./render/waterReflector.js";
import { createSkyDome, createInkPipeline } from "./render/inkPipeline.js";
import { createTitleOverlay } from "./render/overlay.js";

const params = new URLSearchParams(location.search);
const SCALE = Math.max(0.25, Math.min(1.5, parseFloat(params.get("scale") || "1") || 1));
const BASE_W = 2160;
const BASE_H = 1080;
const PW = Math.round(BASE_W * SCALE);
const PH = Math.round(BASE_H * SCALE);
const ASPECT = BASE_W / BASE_H; // exact 2.0 (18:9)

const frameEl = document.getElementById("frame");
frameEl.style.width = `${PW}px`;
frameEl.style.height = `${PH}px`;

const canvas = document.getElementById("gl");
canvas.width = PW;
canvas.height = PH;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(1);
renderer.setSize(PW, PH, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();

async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return res.json();
}

async function init() {
  const [timeline, anchorsGeo, osmGeo] = await Promise.all([
    loadJson("./TIMELINE.json"),
    loadJson("./data/anchors.geojson"),
    loadJson("./data/osm/suzhou-corridor.geojson"),
  ]);

  const anchors = projectAnchors(anchorsGeo);
  const osmData = parseOsmCorridor(osmGeo);
  const cameraRig = createCameraRig(timeline, anchors);
  const materials = createSuzhouMaterials();

  const registries = {
    GLOW: [],
    NOINK: [],
    TICK: [],
    COLLIDERS: [],
  };

  // Continuous Sky Dome (drives reflections on water & horizon atmosphere)
  const skyDome = createSkyDome();
  scene.add(skyDome.mesh);

  // Build unified single-world Suzhou scenes & merge static detail meshes by material (3500+ -> ~45 draw calls!)
  const pingjiangGroup = buildPingjiangHero(materials, anchors, osmData, registries);
  const xiangmenGroup = buildXiangmenHero(materials, anchors, osmData, registries);
  const jinjiGroup = buildJinjiHero(materials, anchors, osmData, registries);
  const corridor = buildCorridorCity(materials, anchors, osmData, registries);

  mergeStaticGroupByMaterial(pingjiangGroup, registries);
  mergeStaticGroupByMaterial(xiangmenGroup, registries);
  mergeStaticGroupByMaterial(jinjiGroup, registries);

  scene.add(corridor.group, pingjiangGroup, xiangmenGroup, jinjiGroup);

  // Planar mirror water reflector attached to the real OSM water surface
  const waterReflector = createWaterReflector(renderer, PW, PH);
  if (corridor.waterMesh) {
    corridor.waterMesh.material = waterReflector.material;
  }

  // Lighting: continuous sunset-to-blue-hour directional sun + twilight ambient fill
  const amb = new THREE.AmbientLight("#D8C9B6", 1.15);
  scene.add(amb);

  const sun = new THREE.DirectionalLight("#F5BE82", 1.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);

  // Single continuous PerspectiveCamera (exact 18:9 aspect = 2.0)
  const cam = new THREE.PerspectiveCamera(30, ASPECT, 0.25, 8500);

  // Offline Title & OSM Attribution overlay (loads bundled NotoSerifSC-VF.ttf!)
  const overlay = await createTitleOverlay(PW, PH, timeline);

  // Adapted 4-Pass Ink-and-Wash Illustration Pipeline
  const pipeline = createInkPipeline(renderer, PW, PH, overlay.texture);

  // Sub-pixel lens jitter state (in pixels)
  const jitterPx = [0, 0];
  window.setJitter = (jx, jy) => {
    jitterPx[0] = jx;
    jitterPx[1] = jy;
  };

  const sunDirVec = new THREE.Vector3();
  // Balanced sunset-to-blue-hour lighting: luminous warm-ivory Pingjiang white walls -> dramatic Xiangmen dusk -> clear Jinji Lake blue hour
  const warmAmbCol = new THREE.Color("#EAE4DA");
  const coolAmbCol = new THREE.Color("#5876A8");
  const warmSunCol = new THREE.Color("#FBE0BE");
  const coolSunCol = new THREE.Color("#B889A8");

  function updateWorldAtMs(ms) {
    const clampedMs = Math.max(0, Math.min((899 * 1000) / 60, ms));
    const st = cameraRig.evaluate(clampedMs);
    const tNorm = Math.max(0, Math.min(1, st.frame / 899));

    // Update camera pose & projection
    cam.position.copy(st.position);
    cam.quaternion.copy(st.quaternion);
    cam.fov = st.fovDeg;
    cam.aspect = ASPECT;
    cam.near = st.near;
    cam.far = st.far;
    cam.updateProjectionMatrix();

    // Apply sub-pixel jitter offset in NDC units (2 * px / size)
    cam.projectionMatrix.elements[8] += (jitterPx[0] * 2) / PW;
    cam.projectionMatrix.elements[9] += (jitterPx[1] * 2) / PH;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld(true);

    // Continuous Sunset -> Blue Hour lighting choreography (low west sun setting slowly as camera flies east)
    const dusk = THREE.MathUtils.smoothstep(tNorm, 0.12, 0.92);
    const sunElev = THREE.MathUtils.lerp(0.32, 0.075, dusk); // west sun sinks from ~18° to ~4°
    sunDirVec.set(-0.92, sunElev, 0.26).normalize();

    // Keep shadow frustum anchored tightly around the active hero landmark for crisp cast shadows!
    let focusCenter, shadowSpan;
    if (st.frame < 165) {
      focusCenter = cameraRig.subjectP;
      shadowSpan = 42;
    } else if (st.frame < 260) {
      focusCenter = cameraRig.subjectP;
      shadowSpan = 95;
    } else if (st.frame < 595) {
      focusCenter = cameraRig.subjectX;
      shadowSpan = 140;
    } else {
      focusCenter = cameraRig.subjectG;
      shadowSpan = 420;
    }

    sun.target.position.set(focusCenter.x, 0, focusCenter.z);
    sun.position.copy(sun.target.position).addScaledVector(sunDirVec, shadowSpan * 2.2);
    sun.shadow.camera.left = -shadowSpan;
    sun.shadow.camera.right = shadowSpan;
    sun.shadow.camera.top = shadowSpan;
    sun.shadow.camera.bottom = -shadowSpan;
    sun.shadow.camera.near = 1.0;
    sun.shadow.camera.far = shadowSpan * 5.2;
    sun.shadow.camera.updateProjectionMatrix();
    sun.target.updateMatrixWorld();

    sun.color.copy(warmSunCol).lerp(coolSunCol, dusk);
    sun.intensity = THREE.MathUtils.lerp(1.78, 0.72, dusk);
    amb.color.copy(warmAmbCol).lerp(coolAmbCol, dusk);
    amb.intensity = THREE.MathUtils.lerp(1.28, 0.94, dusk);

    // Sync sky dome and dynamic emissive materials
    skyDome.mesh.position.copy(cam.position);
    skyDome.mesh.updateMatrixWorld();
    skyDome.material.uniforms.uTNorm.value = tNorm;
    skyDome.material.uniforms.uSunDir.value.copy(sunDirVec);
    materials.updateForTime(tNorm);

    // Deterministic world animations (boat glide, ripples)
    for (const fn of registries.TICK) fn(clampedMs);

    return { st, tNorm };
  }

  function renderOneSample(ms, target = null) {
    const { st, tNorm } = updateWorldAtMs(ms);
    // Planar mirror reflection on Pingjiang River, Outer Moat, and Jinji Lake
    waterReflector.renderReflection(scene, cam, corridor.waterMesh, skyDome.mesh, tNorm, st.sec, sunDirVec);
    // 4-Pass Suzhou Ink-and-Wash render
    pipeline.renderFourPasses(scene, cam, sun, amb, registries, skyDome.mesh, tNorm, target);
    return st;
  }

  // Fixed world probe points across all 3 Suzhou landmarks (for motion-blur sizing & perspective verification!)
  const PROBE_POINTS = [
    // Pingjiang Bridge arch spring points & apex + foreground canal banks
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX - 2.15, 0.1, PINGJIANG_BRIDGE.centerZ),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX + 2.15, 0.1, PINGJIANG_BRIDGE.centerZ),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX, 2.6, PINGJIANG_BRIDGE.centerZ),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX - 5.2, 3.0, PINGJIANG_BRIDGE.centerZ + 18.0),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX + 5.2, 3.0, PINGJIANG_BRIDGE.centerZ + 18.0),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX - 4.0, 4.5, PINGJIANG_BRIDGE.centerZ - 42.0),
    new THREE.Vector3(PINGJIANG_BRIDGE.centerX + 4.0, 4.5, PINGJIANG_BRIDGE.centerZ - 42.0),
    // Xiangmen tower base, top ridge, and distant east-side background references
    new THREE.Vector3(XIANGMEN_PORTAL.centerX, 0.5, XIANGMEN_PORTAL.centerZ),
    new THREE.Vector3(XIANGMEN_PORTAL.centerX, 23.6, XIANGMEN_PORTAL.centerZ),
    new THREE.Vector3(XIANGMEN_PORTAL.centerX + 180 * XIANGMEN_PORTAL.dirX, 18, XIANGMEN_PORTAL.centerZ + 180 * XIANGMEN_PORTAL.dirZ + 48),
    new THREE.Vector3(XIANGMEN_PORTAL.centerX + 180 * XIANGMEN_PORTAL.dirX, 18, XIANGMEN_PORTAL.centerZ + 180 * XIANGMEN_PORTAL.dirZ - 48),
    new THREE.Vector3(XIANGMEN_PORTAL.centerX + 420 * XIANGMEN_PORTAL.dirX, 42, XIANGMEN_PORTAL.centerZ + 420 * XIANGMEN_PORTAL.dirZ + 65),
    // Gate of the Orient North/South legs, arch apex, and Jinji Lake / CBD skyline references
    new THREE.Vector3(anchors.G.x, 246, anchors.G.z),
    new THREE.Vector3(anchors.G.x - 10, 150, anchors.G.z - 62), // North Tower leg
    new THREE.Vector3(anchors.G.x + 10, 150, anchors.G.z + 62), // South Tower leg
    new THREE.Vector3(anchors.G.x + 2600, 120, anchors.G.z - 80), // Far East Bank skyline reference
    new THREE.Vector3(anchors.G.x - 131.7, 180, anchors.G.z + 281.2), // Suzhou Center Bldg 1
    new THREE.Vector3(anchors.G.x - 32.1, 100, anchors.G.z - 228.8), // Suzhou Center Bldg 6
  ];

  const projectPx = (pt) => {
    const q = pt.clone().project(cam);
    return [(q.x * 0.5 + 0.5) * BASE_W, (0.5 - q.y * 0.5) * BASE_H, q.z];
  };

  window.probe = (ms) => {
    const clampedMs = Math.max(0, Math.min((899 * 1000) / 60, ms));
    const st = cameraRig.evaluate(clampedMs);
    cam.position.copy(st.position);
    cam.quaternion.copy(st.quaternion);
    cam.fov = st.fovDeg;
    cam.aspect = ASPECT;
    cam.near = st.near;
    cam.far = st.far;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    return PROBE_POINTS.map((p) => {
      const q = p.clone().project(cam);
      return [q.x * (BASE_W * 0.5), q.y * (BASE_H * 0.5), q.z];
    });
  };

  window.render = (ms) => {
    const st = renderOneSample(ms, pipeline.accRT);
    pipeline.outMat.uniforms.uOverlayAlpha.value = overlay.alphaAtFrame(st.frame);
    renderer.setRenderTarget(null);
    renderer.render(pipeline.outScene, pipeline.postCam);
  };

  window.renderMany = (samples) => {
    if (!samples || !samples.length) return;
    renderer.setRenderTarget(pipeline.accRT);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    pipeline.accMat.uniforms.w.value = 1 / samples.length;

    let midFrame = 0;
    for (let i = 0; i < samples.length; i++) {
      const [ms, jx = 0, jy = 0] = samples[i];
      window.setJitter(jx, jy);
      const st = renderOneSample(ms, pipeline.frameRT);
      if (i === Math.floor(samples.length / 2)) midFrame = st.frame;
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(pipeline.accRT);
      renderer.render(pipeline.accScene, pipeline.postCam);
      renderer.autoClear = ac;
    }
    window.setJitter(0, 0);
    pipeline.outMat.uniforms.uOverlayAlpha.value = overlay.alphaAtFrame(midFrame);
    renderer.setRenderTarget(null);
    renderer.render(pipeline.outScene, pipeline.postCam);
  };

  // Compute exact minimum geometric clearance from camera position to all scene obstacles
  function computeClearance(pos) {
    let minClear = Math.max(0, pos.y); // clearance above water/ground plane (y=0)
    let nearestId = "ground_or_water";

    for (const c of registries.COLLIDERS) {
      if (c.type === "xiangmen_tunnel") {
        // Transform camera into Xiangmen gatehouse local frame
        const dx = pos.x - c.portal.centerX;
        const dz = pos.z - c.portal.centerZ;
        const lx = dx * c.portal.dirX + dz * c.portal.dirZ;      // along tunnel (-7..+7)
        const lz = dx * c.portal.wallDirX + dz * c.portal.wallDirZ; // across tunnel
        const halfLen = c.portal.lengthM * 0.5;
        if (Math.abs(lx) <= halfLen + 0.5 && Math.abs(lz) <= 12.0 && pos.y <= c.wallTopY) {
          // Inside or right next to the vaulted tunnel!
          const halfW = c.portal.archWidthM * 0.5;
          const springY = 2.7;
          let archClear;
          if (pos.y <= springY) {
            archClear = halfW - Math.abs(lz);
          } else {
            const rad = Math.hypot(lz, pos.y - springY);
            archClear = halfW - rad;
          }
          if (archClear < minClear) {
            minClear = archClear;
            nearestId = "xiangmen_vaulted_tunnel_wall";
          }
        }
        continue;
      }
      // Standard AABB signed distance
      const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const cy = Math.max(c.minY, Math.min(pos.y, c.maxY));
      const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const inside =
        pos.x >= c.minX && pos.x <= c.maxX &&
        pos.y >= c.minY && pos.y <= c.maxY &&
        pos.z >= c.minZ && pos.z <= c.maxZ;
      const d = inside
        ? -Math.min(
            pos.x - c.minX, c.maxX - pos.x,
            pos.y - c.minY, c.maxY - pos.y,
            pos.z - c.minZ, c.maxZ - pos.z
          )
        : Math.hypot(pos.x - cx, pos.y - cy, pos.z - cz);
      if (d < minClear) {
        minClear = d;
        nearestId = c.id;
      }
    }
    return { clearanceM: Number(minClear.toFixed(3)), nearestId };
  }

  // Diagnostic export for ACCEPTANCE.md: exports all 900 frames + 240Hz collision sweep + perspective measurements!
  window.exportCameraReport = () => {
    const frames = [];
    const accentSet = new Set(timeline.audio.primaryAccentFrames);

    // 1. Per-frame pose, clearance, and visual probe projections
    for (let f = 0; f < 900; f++) {
      const ms = (f * 1000) / 60;
      const st = cameraRig.evaluate(ms);
      cam.position.copy(st.position);
      cam.quaternion.copy(st.quaternion);
      cam.fov = st.fovDeg;
      cam.aspect = ASPECT;
      cam.near = st.near;
      cam.far = st.far;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);

      const { clearanceM, nearestId } = computeClearance(st.position);
      const probes = PROBE_POINTS.map((p) => projectPx(p));
      frames.push({
        frame: f,
        sec: Number((f / 60).toFixed(6)),
        segmentId: st.segmentId,
        isPrimaryAccent: accentSet.has(f),
        position: [Number(st.position.x.toFixed(3)), Number(st.position.y.toFixed(3)), Number(st.position.z.toFixed(3))],
        quaternion: [
          Number(st.quaternion.x.toFixed(6)),
          Number(st.quaternion.y.toFixed(6)),
          Number(st.quaternion.z.toFixed(6)),
          Number(st.quaternion.w.toFixed(6)),
        ],
        fovDeg: Number(st.fovDeg.toFixed(4)),
        near: Number(st.near.toFixed(3)),
        clearanceM,
        nearestObstacle: nearestId,
        probes: {
          pArchLeft: probes[0],
          pArchRight: probes[1],
          pArchTop: probes[2],
          pFgLeft: probes[3],
          pFgRight: probes[4],
          pBgLeft: probes[5],
          pBgRight: probes[6],
          xBase: probes[7],
          xTop: probes[8],
          xBgLeft: probes[9],
          xBgRight: probes[10],
          gApex: probes[12],
          gNorthLeg: probes[13],
          gSouthLeg: probes[14],
          gEastSkyline: probes[15],
        },
      });
    }

    // 2. 240 Hz continuous collision sweep across all 15 seconds (3,600 samples)
    let minSweepClearanceM = Infinity;
    let minSweepSample = null;
    const sweepViolations = [];
    const SPHERE_RADIUS = 0.45;
    for (let i = 0; i <= 3596; i++) {
      const ms = (i * 1000) / 240;
      const st = cameraRig.evaluate(ms);
      const cl = computeClearance(st.position);
      if (cl.clearanceM < minSweepClearanceM) {
        minSweepClearanceM = cl.clearanceM;
        minSweepSample = { frame: Number((i / 4).toFixed(2)), ...cl, pos: st.position.toArray().map((n) => Number(n.toFixed(2))) };
      }
      if (cl.clearanceM < SPHERE_RADIUS) {
        sweepViolations.push({ frame: Number((i / 4).toFixed(2)), ...cl });
      }
    }

    // 3. Perspective metrics matching ACCEPTANCE.md §4!
    const dist2D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const f90 = frames[90].probes;
    const f120 = frames[120].probes;
    const pArch90 = dist2D(f90.pArchLeft, f90.pArchRight);
    const pArch120 = dist2D(f120.pArchLeft, f120.pArchRight);
    const pFg90 = dist2D(f90.pFgLeft, f90.pFgRight);
    const pFg120 = dist2D(f120.pFgLeft, f120.pFgRight);

    const f420 = frames[420].probes;
    const f450 = frames[450].probes;
    const xHeight420 = dist2D(f420.xBase, f420.xTop);
    const xHeight450 = dist2D(f450.xBase, f450.xTop);
    const xBg420 = dist2D(f420.xBgLeft, f420.xBgRight);
    const xBg450 = dist2D(f450.xBgLeft, f450.xBgRight);

    const f720 = frames[720].probes;
    const f750 = frames[750].probes;
    const f772 = frames[772].probes;
    const gParallax720_750 = Math.abs((f750.gNorthLeg[0] - f750.gEastSkyline[0]) - (f720.gNorthLeg[0] - f720.gEastSkyline[0])) / BASE_W;
    const gParallax750_772 = Math.abs((f772.gNorthLeg[0] - f772.gEastSkyline[0]) - (f750.gNorthLeg[0] - f750.gEastSkyline[0])) / BASE_W;

    return {
      schemaVersion: 1,
      resolution: [BASE_W, BASE_H],
      fps: 60,
      frameCount: 900,
      portalRoute: "verified_land_gate_tunnel",
      osmFeaturesLoaded: osmData.totalFeatures,
      corridorBuildingsRendered: corridor.keptBuildings,
      fontLoaded: overlay.fontLoaded,
      sweep240Hz: {
        samples: 3597,
        sphereRadiusM: SPHERE_RADIUS,
        minClearanceM: minSweepClearanceM,
        minSample: minSweepSample,
        violationCount: sweepViolations.length,
        violations: sweepViolations.slice(0, 20),
      },
      perspectiveMetrics: {
        pingjiang_f90_f120: {
          archWidthPx90: Number(pArch90.toFixed(2)),
          archWidthPx120: Number(pArch120.toFixed(2)),
          subjectRelChange: Number((Math.abs(pArch120 - pArch90) / Math.max(1, pArch90)).toFixed(4)),
          fgSpreadRatio: Number((pFg120 / Math.max(1, pFg90)).toFixed(3)),
        },
        xiangmen_f420_f450: {
          towerHeightPx420: Number(xHeight420.toFixed(2)),
          towerHeightPx450: Number(xHeight450.toFixed(2)),
          subjectRelChange: Number((Math.abs(xHeight450 - xHeight420) / Math.max(1, xHeight420)).toFixed(4)),
          bgCompressionRatio: Number((xBg450 / Math.max(1, xBg420)).toFixed(3)),
        },
        jinji_f720_f750_f772: {
          parallaxShiftFraction720to750: Number(gParallax720_750.toFixed(4)),
          parallaxShiftFraction750to772: Number(gParallax750_772.toFixed(4)),
        },
      },
      frames,
    };
  };

  window.__info = () => {
    const gl = canvas.getContext("webgl2");
    const dbgExt = gl?.getExtension("WEBGL_debug_renderer_info");
    return {
      width: canvas.width,
      height: canvas.height,
      scale: SCALE,
      webgl: gl?.getParameter(gl.VERSION),
      renderer: dbgExt ? gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      osmFeatures: osmData.totalFeatures,
      buildings: corridor.keptBuildings,
      fontLoaded: overlay.fontLoaded,
    };
  };
  window.dbg = (v) => {
    pipeline.postMat.uniforms.dbg.value = v;
  };

  // Warm up shaders with frame 0 render before signaling READY
  window.render(0);
  window.READY = Promise.resolve();
}

window.READY = init();
