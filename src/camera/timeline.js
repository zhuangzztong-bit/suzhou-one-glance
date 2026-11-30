import * as THREE from "three";

// Verified Xiangmen gatehouse geometry (from OSM way/502015156 in EPSG:32651)
// Centroid: (133.28, 0, 47.26), east-bound normal: +11.30 deg from +X toward -Z
export const XIANGMEN_PORTAL = {
  centerX: 133.28,
  centerZ: 47.26,
  groundY: 0.0,
  dirX: 0.98061,   // cos(11.30 deg)
  dirZ: -0.19595,  // -sin(11.30 deg)  (north is -Z)
  wallDirX: 0.19595,
  wallDirZ: 0.98061,
  lengthM: 14.01,
  wallSpanM: 20.36,
  archWidthM: 6.2,
  archHeightM: 5.8,
  headingRad: (11.3 * Math.PI) / 180,
};

// Verified Pingjiang River canal midpoint at Hu Xiangsi Bridge (way/525823910 at Z=-610.45)
export const PINGJIANG_BRIDGE = {
  centerX: -588.44, // true canal center (-591.45..-585.44)
  centerZ: -610.45,
  waterY: 0.0,
  deckApexY: 2.35,
  archClearHeightY: 1.95,
  archSpanM: 5.6,
};

// Monotone cubic Hermite (Fritsch-Carlson) for C1 continuity with zero overshoot
function buildFritschCarlson(times, values) {
  const n = times.length;
  const d = new Array(n - 1);
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    d[i] = (values[i + 1] - values[i]) / (times[i + 1] - times[i]);
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const h0 = times[i] - times[i - 1];
      const h1 = times[i + 1] - times[i];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const alpha = m[i] / d[i];
    const beta = m[i + 1] / d[i];
    const h = alpha * alpha + beta * beta;
    if (h > 9) {
      const tau = 3 / Math.sqrt(h);
      m[i] = tau * alpha * d[i];
      m[i + 1] = tau * beta * d[i];
    }
  }
  return m;
}

// Catmull-Rom / centripetal-weighted C1 Hermite for smooth 3D flight paths (allows smooth reversals/arcs)
function buildSmoothSlopes(times, values, zeroAtIndices = new Set()) {
  const n = times.length;
  const m = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (zeroAtIndices.has(i)) {
      m[i] = 0;
      continue;
    }
    if (i === 0) {
      m[i] = (values[1] - values[0]) / (times[1] - times[0]);
    } else if (i === n - 1) {
      m[i] = (values[n - 1] - values[n - 2]) / (times[n - 1] - times[n - 2]);
    } else {
      const dt0 = times[i] - times[i - 1];
      const dt1 = times[i + 1] - times[i];
      const s0 = (values[i] - values[i - 1]) / dt0;
      const s1 = (values[i + 1] - values[i]) / dt1;
      // Weighted tangent by adjacent span length to prevent wild loops when dt varies
      const w0 = dt1 / (dt0 + dt1);
      const w1 = dt0 / (dt0 + dt1);
      m[i] = w0 * s0 + w1 * s1;
    }
  }
  return m;
}

function evalHermite(times, values, slopes, t) {
  if (t <= times[0]) return values[0];
  const last = times.length - 1;
  if (t >= times[last]) return values[last];
  let k = 0;
  while (k < last - 1 && t >= times[k + 1]) k++;
  const h = times[k + 1] - times[k];
  const u = (t - times[k]) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * values[k] + h10 * h * slopes[k] + h01 * values[k + 1] + h11 * h * slopes[k + 1];
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createCameraRig(timeline, anchors) {
  const P = anchors.P;
  const X = anchors.X;
  const G = anchors.G;

  // Helper to place a point along Xiangmen verified +11.30° land-gate portal axis
  const xmAxis = (alongM, yM, lateralM = 0) => [
    XIANGMEN_PORTAL.centerX + alongM * XIANGMEN_PORTAL.dirX + lateralM * XIANGMEN_PORTAL.wallDirX,
    yM,
    XIANGMEN_PORTAL.centerZ + alongM * XIANGMEN_PORTAL.dirZ + lateralM * XIANGMEN_PORTAL.wallDirZ,
  ];

  // Helper to convert TIMELINE ENU offset around anchor to world [X, Y, Z]
  const enu = (anchor, east, north, up) => [anchor.x + east, up, anchor.z - north];

  // Refined camera keyframes anchored to TIMELINE.json, aligned to verified OSM canal, Xiangmen portal, and Gate of the Orient clearance
  // Every primary beat frame (120, 300, 450, 540, 600, 750) and key frame preserved identically!
  const keyDefs = [
    // --- PHASE 1: PINGJIANG ROAD (0..299) ---
    {
      frame: 0,
      pos: enu(P, 20.6, -110.0, 1.15),
      aim: [PINGJIANG_BRIDGE.centerX, 1.85, PINGJIANG_BRIDGE.centerZ],
      fovDeg: 3.30,
      near: 0.25,
    },
    {
      frame: 90,
      pos: enu(P, 16.5, -96.5, 1.18),
      aim: [PINGJIANG_BRIDGE.centerX, 1.85, PINGJIANG_BRIDGE.centerZ],
      fovDeg: 3.72,
      near: 0.25,
    },
    {
      frame: 120, // BEAT 1 (2.0s): Pingjiang dolly-zoom reveal complete (d ≈ 12.2m, K = 3.2m -> fov ≈ 29.4°)
      pos: [PINGJIANG_BRIDGE.centerX + 0.5, 1.55, PINGJIANG_BRIDGE.centerZ + 12.2],
      aim: [PINGJIANG_BRIDGE.centerX, 1.85, PINGJIANG_BRIDGE.centerZ],
      fovDeg: 29.4,
      near: 0.22,
    },
    {
      frame: 145, // Smooth rise out of canal clearing bridge & eaves, gradually panning east-southeast
      pos: enu(P, 9.0, -7.0, 13.0),
      aim: enu(P, 18.0, 32.0, 4.0),
      fovDeg: 38.0,
      near: 0.35,
    },
    {
      frame: 210, // Glide over Dai-tile rooftops turning SE toward Xiangmen
      pos: enu(P, 224.0, -96.0, 72.0),
      aim: xmAxis(0, 13.0),
      fovDeg: 33.0,
      near: 0.8,
    },
    {
      frame: 270, // High oblique approach over old town toward Xiangmen
      pos: xmAxis(-340.0, 86.0, -18.0),
      aim: xmAxis(0, 12.5),
      fovDeg: 16.0,
      near: 1.0,
    },
    // --- PHASE 2: XIANGMEN (300..599) ---
    {
      frame: 300, // BEAT 2 (5.0s): Xiangmen long-shot readable
      pos: xmAxis(-218.0, 26.0, -6.0),
      aim: xmAxis(0, 11.8),
      fovDeg: 8.4,
      near: 0.8,
    },
    {
      frame: 375, // Reading double eaves, brick wall, and inner plaza
      pos: xmAxis(-96.0, 14.0, -2.0),
      aim: xmAxis(0, 11.5),
      fovDeg: 21.0,
      near: 0.5,
    },
    {
      frame: 420, // Reverse dolly-zoom start (d = 56m, K = 16m -> fov ≈ 31.9°)
      pos: xmAxis(-56.0, 9.2, 0.0),
      aim: xmAxis(0, 11.5),
      fovDeg: 31.9,
      near: 0.4,
    },
    {
      frame: 450, // BEAT 3 (7.5s): Reverse dolly-zoom peak compression (d = 124m, K = 16m -> fov ≈ 14.7°)
      pos: xmAxis(-124.0, 13.2, 0.0),
      aim: xmAxis(0, 11.5),
      fovDeg: 14.7,
      near: 0.5,
      zeroPosSlope: true, // clean smooth turnaround from pullback to push-in
    },
    {
      frame: 480, // Diving smoothly back forward toward the vaulted land gate
      pos: xmAxis(-52.0, 7.2, 0.0),
      aim: xmAxis(10.0, 4.2),
      fovDeg: 29.0,
      near: 0.35,
    },
    {
      frame: 515, // Entering verified land-gate approach axis, looking straight through arch
      pos: xmAxis(-15.5, 2.9, 0.0),
      aim: xmAxis(95.0, 3.6),
      fovDeg: 44.0,
      near: 0.25,
    },
    {
      frame: 540, // BEAT 4 (9.0s): Exact midpoint inside vaulted brick land-gate tunnel
      pos: xmAxis(0.0, 2.75, 0.0),
      aim: xmAxis(140.0, 5.2),
      fovDeg: 50.0,
      near: 0.22,
    },
    {
      frame: 555, // Exiting east arch smoothly over Outer Moat
      pos: xmAxis(34.0, 8.2, 0.0),
      aim: xmAxis(220.0, 22.0),
      fovDeg: 47.0,
      near: 0.35,
    },
    // --- PHASE 3: CROSS-CITY & GATE OF THE ORIENT / JINJI LAKE (600..899) ---
    {
      frame: 600, // BEAT 5 (10.0s): Cross-city release east of Outer Moat
      pos: enu(X, 145.0, 36.0, 88.0),
      aim: enu(G, 0, 0, 150.0),
      fovDeg: 32.0,
      near: 1.0,
    },
    {
      frame: 633, // Mid-corridor parallax over Ganjiang East Rd & modern blocks
      pos: enu(X, 650.0, 141.0, 178.0),
      aim: enu(G, 0, 0, 150.0),
      fovDeg: 26.0,
      near: 1.5,
    },
    {
      frame: 690, // ENE climb, revealing Jinji Lake West skyline ahead
      pos: enu(X, 1550.0, 360.0, 198.0),
      aim: enu(G, 0, 0, 150.0),
      fovDeg: 20.0,
      near: 1.5,
    },
    {
      frame: 720, // Long view from west (1.46 km) elevated cleanly above foreground blocks, framing twin towers & arch
      pos: enu(G, -1460.0, -35.0, 205.0),
      aim: enu(G, 0, 0, 152.0),
      fovDeg: 15.8,
      near: 1.5,
    },
    {
      frame: 750, // BEAT 6 (12.5s): Strong axial push + northward lateral shift reveal of Gate of the Orient arch
      pos: enu(G, -395.0, 68.0, 152.0),
      aim: enu(G, 0, 0, 150.0),
      fovDeg: 50.0,
      near: 1.2,
    },
    {
      frame: 772, // Safe north-side orbit outside North Tower (clears Suzhou Center Bldg 6/4 cleanly)
      pos: enu(G, -110.0, 195.0, 174.0),
      aim: enu(G, 0, 0, 140.0),
      fovDeg: 54.0,
      near: 1.0,
    },
    {
      frame: 797, // Crossing shoreline over Jinji Lake west promenade turning back WSW
      pos: enu(G, 260.0, 228.0, 128.0),
      aim: enu(G, 0, 0, 112.0),
      fovDeg: 50.0,
      near: 1.0,
    },
    {
      frame: 810, // Over Jinji Lake water: full west shoreline, open water reflections & title fade-in starts
      pos: enu(G, 620.0, 185.0, 68.0),
      aim: enu(G, 0, 0, 82.0),
      fovDeg: 43.0,
      near: 1.0,
    },
    {
      frame: 840, // Lake coda: title full opacity over open gleaming Jinji Lake water + full inverted reflections
      pos: enu(G, 725.0, 112.0, 50.0),
      aim: enu(G, 0, 0, 78.0),
      fovDeg: 40.0,
      near: 1.0,
    },
    {
      frame: 899, // Final frame: still gliding east & gently descending over shimmering Jinji Lake
      pos: enu(G, 855.0, 38.0, 36.0),
      aim: enu(G, 0, 0, 74.0),
      fovDeg: 37.5,
      near: 1.0,
    },
  ];

  const times = keyDefs.map((k) => k.frame / 60.0);
  const posZeroSet = new Set();
  keyDefs.forEach((k, idx) => {
    if (k.zeroPosSlope) posZeroSet.add(idx);
  });

  // Position X/Z: smooth C1 Hermite; Position Y: monotone Fritsch-Carlson so altitude NEVER dips into water/ground!
  const pxVals = keyDefs.map((k) => k.pos[0]);
  const pyVals = keyDefs.map((k) => k.pos[1]);
  const pzVals = keyDefs.map((k) => k.pos[2]);

  const pxSlopes = buildSmoothSlopes(times, pxVals, posZeroSet);
  const pySlopes = buildFritschCarlson(times, pyVals);
  const pzSlopes = buildSmoothSlopes(times, pzVals, posZeroSet);

  // Enforce strict straight-line alignment through the Xiangmen land-gate tunnel (indices for f515, f540, f555)
  const idx515 = keyDefs.findIndex((k) => k.frame === 515);
  const idx540 = keyDefs.findIndex((k) => k.frame === 540);
  const idx555 = keyDefs.findIndex((k) => k.frame === 555);
  if (idx515 > 0 && idx540 > 0 && idx555 > 0) {
    // At f540, tangent points strictly along XIANGMEN_PORTAL.dir so trajectory never drifts laterally inside the brick tunnel!
    const speed540 = (34.0 - -15.5) / (times[idx555] - times[idx515]);
    pxSlopes[idx540] = speed540 * XIANGMEN_PORTAL.dirX;
    pzSlopes[idx540] = speed540 * XIANGMEN_PORTAL.dirZ;
    pySlopes[idx540] = 0.25;
  }

  // Aim target curves: monotone Fritsch-Carlson so gaze never overshoots or whips
  const axVals = keyDefs.map((k) => k.aim[0]);
  const ayVals = keyDefs.map((k) => k.aim[1]);
  const azVals = keyDefs.map((k) => k.aim[2]);
  const axSlopes = buildFritschCarlson(times, axVals);
  const aySlopes = buildFritschCarlson(times, ayVals);
  const azSlopes = buildFritschCarlson(times, azVals);

  // Log-FOV and near curves: Fritsch-Carlson
  const logFovVals = keyDefs.map((k) => Math.log(k.fovDeg));
  const logFovSlopes = buildFritschCarlson(times, logFovVals);
  const nearVals = keyDefs.map((k) => k.near);
  const nearSlopes = buildFritschCarlson(times, nearVals);

  // World positions of the two fixed-framing subjects for analytical dolly-zoom FOV lock
  const subjectP = new THREE.Vector3(PINGJIANG_BRIDGE.centerX, 1.85, PINGJIANG_BRIDGE.centerZ);
  const subjectX = new THREE.Vector3(XIANGMEN_PORTAL.centerX, 11.5, XIANGMEN_PORTAL.centerZ);

  const tmpPos = new THREE.Vector3();
  const tmpAim = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpToTarget = new THREE.Vector3();

  // Compute exact K values at the start of each fixedFramingInterval so edges join C0 continuously!
  function rawStateAtSec(sec) {
    const t = Math.max(0, Math.min(899 / 60, sec));
    const x = evalHermite(times, pxVals, pxSlopes, t);
    const y = evalHermite(times, pyVals, pySlopes, t);
    const z = evalHermite(times, pzVals, pzSlopes, t);
    const ax = evalHermite(times, axVals, axSlopes, t);
    const ay = evalHermite(times, ayVals, aySlopes, t);
    const az = evalHermite(times, azVals, azSlopes, t);
    const baseFov = Math.exp(evalHermite(times, logFovVals, logFovSlopes, t));
    const near = Math.max(0.18, evalHermite(times, nearVals, nearSlopes, t));
    return { x, y, z, ax, ay, az, baseFov, near, t };
  }

  function evaluate(ms) {
    const clampedMs = Math.max(0, Math.min((899 * 1000) / 60, ms));
    const sec = clampedMs / 1000;
    const frameFloat = sec * 60;
    const raw = rawStateAtSec(sec);

    tmpPos.set(raw.x, raw.y, raw.z);
    tmpAim.set(raw.ax, raw.ay, raw.az);
    tmpFwd.copy(tmpAim).sub(tmpPos).normalize();
    tmpMat.lookAt(tmpPos, tmpAim, tmpUp);
    tmpQuat.setFromRotationMatrix(tmpMat);

    // Apply exact dolly-zoom K/d lock inside the two fixedFramingIntervals (with soft 6-frame edge blend)
    let fovDeg = raw.baseFov;

    // Interval 1: Pingjiang Road f90..f120 (K = 3.2 m)
    if (frameFloat >= 84 && frameFloat <= 126) {
      const wIn = smoothstep(84, 90, frameFloat);
      const wOut = 1.0 - smoothstep(120, 126, frameFloat);
      const w = wIn * wOut;
      tmpToTarget.copy(subjectP).sub(tmpPos);
      const d = Math.max(raw.near + 0.5, tmpToTarget.dot(tmpFwd));
      const lockFov = THREE.MathUtils.radToDeg(2 * Math.atan(3.2 / d));
      fovDeg = Math.exp(THREE.MathUtils.lerp(Math.log(fovDeg), Math.log(lockFov), w));
    }

    // Interval 2: Xiangmen Reverse Dolly-Zoom f420..f450 (K = 16.0 m)
    if (frameFloat >= 414 && frameFloat <= 456) {
      const wIn = smoothstep(414, 420, frameFloat);
      const wOut = 1.0 - smoothstep(450, 456, frameFloat);
      const w = wIn * wOut;
      tmpToTarget.copy(subjectX).sub(tmpPos);
      const d = Math.max(raw.near + 1.0, tmpToTarget.dot(tmpFwd));
      const lockFov = THREE.MathUtils.radToDeg(2 * Math.atan(16.0 / d));
      fovDeg = Math.exp(THREE.MathUtils.lerp(Math.log(fovDeg), Math.log(lockFov), w));
    }

    const segmentId = frameFloat < 300 ? "pingjiang" : frameFloat < 600 ? "xiangmen" : "jinji";
    const far = segmentId === "pingjiang" && frameFloat < 140 ? 2800 : 8500;

    return {
      ms: clampedMs,
      sec,
      frame: frameFloat,
      segmentId,
      position: tmpPos.clone(),
      aim: tmpAim.clone(),
      forward: tmpFwd.clone(),
      quaternion: tmpQuat.clone(),
      fovDeg,
      near: raw.near,
      far,
    };
  }

  return {
    evaluate,
    keyDefs,
    subjectP,
    subjectX,
    subjectG: new THREE.Vector3(G.x, 150, G.z),
  };
}
