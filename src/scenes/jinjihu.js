import * as THREE from "three";
import { lonLatToWorldXZ } from "../geo/projection.js";

// Build a clean rounded-rectangle THREE.Shape centered at (0, 0) (matches real Suzhou Center towers in G3.jpg & GT_orient_3.jpg)
function createRoundedRectShape(w, d, r) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cr = Math.min(r, hw * 0.45, hd * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  s.closePath();
  return s;
}

// Build a sculptural multi-crown waterfront tree (replaces v1 bare sphere!)
function createLakesideTree(materials, scale = 1.0, seed = 0) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * scale, 0.46 * scale, 3.6 * scale, 6),
    materials.darkWood
  );
  trunk.position.y = 1.8 * scale;
  g.add(trunk);

  const offsets = [
    [0, 5.2, 0, 3.6, 2.2, 3.5],
    [-2.0, 4.3, 1.1, 2.6, 1.8, 2.5],
    [1.9, 4.4, -0.9, 2.7, 1.8, 2.6],
    [0.4, 6.2, 0.5, 2.3, 1.5, 2.2],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy, oz, rx, ry, rz] = offsets[i];
    const leafMat = (i + seed) % 2 === 0 ? materials.willowLeaf : materials.mossGreen;
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), leafMat);
    crown.position.set(ox * scale, oy * scale, oz * scale);
    crown.scale.set(rx * scale, ry * scale, rz * scale);
    crown.rotation.y = (seed * 1.1 + i * 0.8) % Math.PI;
    g.add(crown);
  }
  return g;
}

// Hero Scene G & L (v2.0): 东方之门 (Gate of the Orient 301.8m), Suzhou Center + "Future Wing" & Jinji Lake West
// Proportions & curtain-wall styling cross-verified against G1-G4 & Wikimedia Commons GT_orient_3.jpg
export function buildJinjiHero(materials, anchors, osmData, registries) {
  const group = new THREE.Group();
  group.name = "Hero_JinjiLake";
  const { GLOW, NOINK, COLLIDERS } = registries;

  const G = anchors.G;
  // Verified orientation from OSM way/933819303: +9.75 deg ENE
  const headingRad = (9.75 * Math.PI) / 180;

  const towerFrame = new THREE.Group();
  towerFrame.position.set(G.x, 0, G.z);
  towerFrame.rotation.y = headingRad; // Local +X -> Jinji Lake (ESE), Local +Z -> South Leg, Local -Z -> North Leg
  group.add(towerFrame);

  // =========================================================================
  // 1. GATE OF THE ORIENT (东方之门 · 301.8 m total height, 246 m arch apex)
  //    Faithful slender sculptural silhouette from GT_orient_3.jpg & G1/G2/G3:
  //    - Subtle graceful barrel swell at mid-height, slight taper toward top shoulders
  //    - Tall gothic-catenary pointed inner arch (~64 m base span) with stepped chamfered soffit
  //    - Recessed horizontal-louvered skybridge & sleek curved rooftop BMU rails + slender twin spires
  // =========================================================================
  const TOTAL_H = 301.8;
  const ARCH_APEX_Y = 246.0;
  const ARCH_BASE_HALF = 32.0; // slender 64 m clear arch base span matching GT_orient_3.jpg
  const OUTER_BASE_HALF = 84.5; // sleek overall width (~169 m, balanced slender proportion like GT_orient_3.jpg)
  const DEPTH_X = 48.0; // crisp architectural E-W slab thickness

  // Refined outer silhouette half-width vs height (subtle organic elegance, gentle shoulder curve)
  const outerHalfAt = (y) => {
    const t = Math.max(0, Math.min(1, y / TOTAL_H));
    // Gentle mid-waist poise (+1.8m around t=0.45) tapering smoothly toward top
    let w = OUTER_BASE_HALF + 1.8 * Math.sin(t * Math.PI) - 8.2 * Math.pow(t, 1.35);
    if (y > 286) {
      const s = (y - 286) / (TOTAL_H - 286);
      w -= 7.8 * (1 - Math.sqrt(Math.max(0, 1 - s * s)));
    }
    return w;
  };

  // Refined inner monumental rounded-parabolic arch half-width vs height (y in [0, 246])
  const innerHalfAt = (y) => {
    if (y >= ARCH_APEX_Y) return 0;
    const t = Math.max(0, y / ARCH_APEX_Y);
    // Smooth graceful rounded-apex gothic-parabolic curve verified against GT_orient_3.jpg & G1.jpg!
    return ARCH_BASE_HALF * Math.pow(1 - Math.pow(t, 2.08), 0.54);
  };

  // Build main Gate of the Orient monolith with 64-step smoothness
  const gateShape = new THREE.Shape();
  const steps = 64;
  gateShape.moveTo(outerHalfAt(0), 0);
  for (let i = 1; i <= steps; i++) {
    const y = (i / steps) * TOTAL_H;
    gateShape.lineTo(outerHalfAt(y), y);
  }
  // Smooth twin-shoulder crown with gentle central skybridge dip (GT_orient_3.jpg!)
  gateShape.lineTo(44, TOTAL_H + 0.2);
  gateShape.lineTo(26, TOTAL_H - 1.8);
  gateShape.lineTo(17, 294.5);
  gateShape.lineTo(-17, 294.5);
  gateShape.lineTo(-26, TOTAL_H - 1.8);
  gateShape.lineTo(-44, TOTAL_H + 0.2);

  for (let i = steps; i >= 0; i--) {
    const y = (i / steps) * TOTAL_H;
    gateShape.lineTo(-outerHalfAt(y), y);
  }
  // North inner arch up to apex
  gateShape.lineTo(-innerHalfAt(0), 0);
  for (let i = 1; i <= steps; i++) {
    const y = (i / steps) * ARCH_APEX_Y;
    gateShape.lineTo(-innerHalfAt(y), y);
  }
  // South inner arch down to base
  for (let i = steps - 1; i >= 0; i--) {
    const y = (i / steps) * ARCH_APEX_Y;
    gateShape.lineTo(innerHalfAt(y), y);
  }
  gateShape.closePath();

  const mainGeo = new THREE.ExtrudeGeometry(gateShape, {
    depth: DEPTH_X,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 1.5,
    bevelThickness: 1.8,
  });
  const uv = mainGeo.attributes.uv;
  const posAttr = mainGeo.attributes.position;
  const nrmAttr = mainGeo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const sx = posAttr.getX(i);
    const sy = posAttr.getY(i);
    const sz = posAttr.getZ(i);
    const ny = Math.abs(nrmAttr.getY(i));
    if (ny > 0.78 && sy > 280) {
      // Clean metallic roof top (map to dark mechanical crown region)
      uv.setXY(i, 0.02, 0.02);
    } else {
      // Map height cleanly to 76-floor curtain wall (V in [0, 1] covers full 302m tower height!)
      uv.setXY(i, (sx + sz) / 76.0, sy / 302.0);
    }
  }
  mainGeo.rotateY(Math.PI / 2);
  mainGeo.translate(-DEPTH_X * 0.5, 0, 0);

  const mainTowerMesh = new THREE.Mesh(mainGeo, materials.orientGlass);
  mainTowerMesh.castShadow = true;
  mainTowerMesh.receiveShadow = true;
  towerFrame.add(mainTowerMesh);

  // Recessed central skybridge curtain panel with crisp horizontal louvered facade (Y = 247..294)
  const bridgeCore = new THREE.Mesh(new THREE.BoxGeometry(DEPTH_X - 4.0, 46.0, 42.0), materials.orientDark);
  bridgeCore.position.set(0, 270.5, 0);
  towerFrame.add(bridgeCore);
  for (let y = 250; y <= 292; y += 3.5) {
    const louverBand = new THREE.Mesh(new THREE.BoxGeometry(DEPTH_X - 1.6, 0.65, 44.5), materials.orientTrim);
    louverBand.position.set(0, y, 0);
    towerFrame.add(louverBand);
  }

  // Stepped inner arch chamfered structural soffit & delicate vertical mullions (visible up close during f720..f772!)
  for (let y = 36; y <= 242; y += 9.5) {
    const zHalf = innerHalfAt(y);
    for (const sz of [-1, 1]) {
      // Outer recessed structural ring rib
      const rib = new THREE.Mesh(new THREE.BoxGeometry(DEPTH_X + 1.8, 0.75, 1.4), materials.orientTrim);
      rib.position.set(0, y, sz * (zHalf + 0.35));
      towerFrame.add(rib);
    }
  }
  // Vertical metallic spine ribs inside the arch soffit
  for (const sx of [-18, -6, 6, 18]) {
    const archCurvePts = [];
    for (let i = 0; i <= 32; i++) {
      const y = 34 + (i / 32) * (ARCH_APEX_Y - 34);
      archCurvePts.push(new THREE.Vector3(sx, y, -innerHalfAt(y) - 0.15));
    }
    for (let i = 31; i >= 0; i--) {
      const y = 34 + (i / 32) * (ARCH_APEX_Y - 34);
      archCurvePts.push(new THREE.Vector3(sx, y, innerHalfAt(y) + 0.15));
    }
    const spineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archCurvePts), 64, 0.42, 5, false);
    towerFrame.add(new THREE.Mesh(spineGeo, materials.orientTrim));
  }

  // Lower glazed atrium podium bridging the base of the twin legs (Y = 0..32 m, dark sleek glass + refined warm lobby strips)
  const atrium = new THREE.Mesh(new THREE.BoxGeometry(DEPTH_X * 0.86, 32.0, 68.0), materials.orientDark);
  atrium.position.set(0, 16.0, 0);
  atrium.castShadow = true;
  atrium.receiveShadow = true;
  towerFrame.add(atrium);
  for (const sx of [-1, 1]) {
    const lx = sx * (DEPTH_X * 0.43 + 0.25);
    // Fine vertical glass-atrium steel mullions
    for (let col = -28; col <= 28; col += 5.6) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.65, 30.0, 0.55), materials.orientTrim);
      mullion.position.set(lx + sx * 0.15, 15.5, col);
      towerFrame.add(mullion);
    }
    // Restrained warm champagne-gold lobby horizontal glazing bands
    for (const ly of [6.0, 14.5, 23.0]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 56.0), materials.cbdLightBand);
      strip.position.set(lx, ly, 0);
      towerFrame.add(strip);
      GLOW.push(strip);
      NOINK.push(strip);
    }
  }

  // Twin side lower podium plinths hugging North & South legs (leaving central arch portal completely unobstructed!)
  for (const sz of [-1, 1]) {
    const legPod = new THREE.Mesh(new THREE.BoxGeometry(76.0, 24.0, 58.0), materials.cbdPodium);
    legPod.position.set(0, 12.0, sz * 63.0);
    legPod.castShadow = true;
    legPod.receiveShadow = true;
    towerFrame.add(legPod);
    // Clean metallic cornice on podium
    const podRim = new THREE.Mesh(new THREE.BoxGeometry(77.2, 1.2, 59.2), materials.orientTrim);
    podRim.position.set(0, 24.2, sz * 63.0);
    towerFrame.add(podRim);
  }

  // Razor-crisp champagne-gold architectural perimeter LED lines (sleek & refined, NOT chunky neon!)
  function addContourTube(points3D, radius, mat) {
    const curve = new THREE.CatmullRomCurve3(points3D);
    const geo = new THREE.TubeGeometry(curve, 64, radius, 6, false);
    const mesh = new THREE.Mesh(geo, mat);
    towerFrame.add(mesh);
    GLOW.push(mesh);
    NOINK.push(mesh);
    return mesh;
  }

  for (const sx of [-1, 1]) {
    const xFace = sx * (DEPTH_X * 0.5 + 1.85);
    // Inner monumental arch glowing champagne line
    const archPts = [];
    for (let i = 0; i <= 30; i++) {
      const y = 32 + (i / 30) * (ARCH_APEX_Y - 32);
      archPts.push(new THREE.Vector3(xFace, y, -innerHalfAt(y)));
    }
    for (let i = 29; i >= 0; i--) {
      const y = 32 + (i / 30) * (ARCH_APEX_Y - 32);
      archPts.push(new THREE.Vector3(xFace, y, innerHalfAt(y)));
    }
    addContourTube(archPts, 0.42, materials.orientArchGlow);

    // Outer North & South curved silhouette razor-thin light lines
    for (const sz of [-1, 1]) {
      const outerPts = [];
      for (let i = 0; i <= 24; i++) {
        const y = 24 + (i / 24) * (TOTAL_H - 27);
        outerPts.push(new THREE.Vector3(xFace, y, sz * outerHalfAt(y)));
      }
      addContourTube(outerPts, 0.34, materials.orientArchGlow);
    }

    // Subtle crisp champagne-gold skybridge crown lines (matches G3.jpg night shimmer)
    for (const y of [252, 266, 280, 293]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 42.0), materials.orientArchGlow);
      rib.position.set(xFace, y, 0);
      towerFrame.add(rib);
      GLOW.push(rib);
      NOINK.push(rib);
    }
  }

  // Rooftop curved BMU crown rails & slender twin spires (distinctive signature visible in GT_orient_3.jpg!)
  for (const sz of [-1, 1]) {
    // Sleek rooftop structural crest
    const crest = new THREE.Mesh(new THREE.BoxGeometry(28.0, 2.6, 38.0), materials.orientTrim);
    crest.position.set(0, TOTAL_H + 1.2, sz * 50.0);
    towerFrame.add(crest);

    // Tapered slender spire mast
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.48, 24.0, 8), materials.orientTrim);
    spire.position.set(0, TOTAL_H + 13.0, sz * 64.0);
    towerFrame.add(spire);

    // Subtle warm-red aviation beacon
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 6), materials.redLanternGlow);
    beacon.position.set(0, TOTAL_H + 25.2, sz * 64.0);
    towerFrame.add(beacon);
    GLOW.push(beacon);
    NOINK.push(beacon);
  }

  // Register exact bounding collider for Gate of the Orient
  COLLIDERS.push({
    id: "gate_of_the_orient_north_leg",
    minX: G.x - 48,
    maxX: G.x + 48,
    minY: 0,
    maxY: TOTAL_H,
    minZ: G.z - 90,
    maxZ: G.z - 22,
  });
  COLLIDERS.push({
    id: "gate_of_the_orient_south_leg",
    minX: G.x - 48,
    maxX: G.x + 48,
    minY: 0,
    maxY: TOTAL_H,
    minZ: G.z + 22,
    maxZ: G.z + 90,
  });

  // =========================================================================
  // 2. HERO SUZHOU CENTER TOWERS (true rounded-corner glass towers matching GT_orient_3.jpg & G3.jpg!)
  // =========================================================================
  const suzhouCenterSpecs = [
    { id: "way/462717392", dx: -32.1, dz: -228.8, w: 44, d: 32, h: 107.8, warm: false }, // 苏州中心6号楼
    { id: "way/462717393", dx: 52.9, dz: 234.7, w: 44, d: 32, h: 107.8, warm: true },    // 苏州中心7号楼
    { id: "way/462717385", dx: -170.5, dz: -256.4, w: 46, d: 36, h: 160.3, warm: true }, // 苏州中心4号楼
    { id: "way/462717390", dx: -131.7, dz: 281.2, w: 50, d: 40, h: 221.6, warm: false }, // 苏州中心1号楼
    { id: "way/462717391", dx: -49.2, dz: 312.7, w: 46, d: 36, h: 194.7, warm: true },   // 苏州中心2号楼
    { id: "way/462717389", dx: 37.5, dz: 337.3, w: 44, d: 34, h: 170.4, warm: false },   // South tower
    { id: "way/462717384", dx: -76.1, dz: -331.6, w: 42, d: 34, h: 132.9, warm: false }, // 苏州中心5号楼
  ];

  for (const sp of suzhouCenterSpecs) {
    const tg = new THREE.Group();
    tg.position.set(G.x + sp.dx, 0, G.z + sp.dz);
    tg.rotation.y = headingRad;

    // Rounded-corner architectural shaft
    const shape = createRoundedRectShape(sp.w, sp.d, 6.5);
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: sp.h, bevelEnabled: false, curveSegments: 5 });
    bodyGeo.rotateX(-Math.PI / 2);
    const bUv = bodyGeo.attributes.uv;
    const bPos = bodyGeo.attributes.position;
    const bNrm = bodyGeo.attributes.normal;
    for (let i = 0; i < bUv.count; i++) {
      if (Math.abs(bNrm.getY(i)) > 0.7) {
        bUv.setXY(i, 0.01, 0.01);
      } else {
        bUv.setXY(i, (bPos.getX(i) + bPos.getZ(i)) / 42.0, bPos.getY(i) / 92.0);
      }
    }
    const body = new THREE.Mesh(bodyGeo, materials.cbdGlass);
    body.castShadow = true;
    body.receiveShadow = true;
    tg.add(body);

    // Subtle stepped architectural mechanical parapet crown
    const crownShape = createRoundedRectShape(sp.w * 0.88, sp.d * 0.88, 5.2);
    const crownGeo = new THREE.ExtrudeGeometry(crownShape, { depth: 4.5, bevelEnabled: false, curveSegments: 4 });
    crownGeo.rotateX(-Math.PI / 2);
    crownGeo.translate(0, sp.h, 0);
    tg.add(new THREE.Mesh(crownGeo, materials.orientDark));

    // Sleek ultra-thin horizontal LED crown & refuge-floor light ribbons (refined, restrained)
    const bandMat = sp.warm ? materials.cbdLightBand : materials.coolLightBand;
    const ringGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(sp.w + 0.55, sp.d + 0.55, 6.8), {
      depth: 0.65,
      bevelEnabled: false,
      curveSegments: 5,
    });
    ringGeo.rotateX(-Math.PI / 2);
    for (let y = 32; y <= sp.h - 14; y += 28) {
      const band = new THREE.Mesh(ringGeo, bandMat);
      band.position.y = y;
      tg.add(band);
      GLOW.push(band);
      NOINK.push(band);
    }
    // Crisp illuminated parapet halo
    const topHalo = new THREE.Mesh(ringGeo, bandMat);
    topHalo.position.y = sp.h - 1.2;
    topHalo.scale.set(1, 2.0, 1);
    tg.add(topHalo);
    GLOW.push(topHalo);
    NOINK.push(topHalo);

    group.add(tg);

    COLLIDERS.push({
      id: sp.id,
      minX: G.x + sp.dx - sp.w * 0.6,
      maxX: G.x + sp.dx + sp.w * 0.6,
      minY: 0,
      maxY: sp.h + 6,
      minZ: G.z + sp.dz - sp.d * 0.6,
      maxZ: G.z + sp.dz + sp.d * 0.6,
    });
  }

  // =========================================================================
  // 3. SUZHOU CENTER "FUTURE WING" (未来之翼 undulating curved mall canopy visible in GT_orient_3.jpg & G3.jpg!)
  //    Spans north & south of Gate of the Orient base toward the lakefront plaza
  // =========================================================================
  for (const sz of [-1, 1]) {
    const wingG = new THREE.Group();
    wingG.position.set(16.0, 0, sz * 155.0);
    // Low glazed commercial mall body
    const mallBase = new THREE.Mesh(new THREE.BoxGeometry(105, 16.0, 128), materials.cbdPodium);
    mallBase.position.y = 8.0;
    mallBase.receiveShadow = true;
    wingG.add(mallBase);
    // Sculptural undulating winged freeform roof canopy (silver-white curved shell!)
    const segX = 18, segZ = 14;
    const roofGeo = new THREE.PlaneGeometry(122, 146, segX, segZ);
    roofGeo.rotateX(-Math.PI / 2);
    const rp = roofGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const rx = rp.getX(i) / 61.0; // -1..1
      const rz = rp.getZ(i) / 73.0; // -1..1
      // Flowing wing-like double wave curving upward gently toward the lakeside edge
      const wave = 5.5 * Math.cos(rx * Math.PI * 0.52) * Math.cos(rz * Math.PI * 0.45) + 3.2 * Math.sin(rz * Math.PI) * (0.4 + 0.6 * Math.max(0, rx));
      rp.setY(i, 16.5 + wave);
    }
    roofGeo.computeVertexNormals();
    const wingRoof = new THREE.Mesh(roofGeo, materials.orientTrim);
    wingRoof.castShadow = true;
    wingRoof.receiveShadow = true;
    wingG.add(wingRoof);

    // Warm golden architectural eave light running along the lakeside edge of the wing
    const wingGlow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 132), materials.cbdLightBand);
    wingGlow.position.set(53.0, 15.8, 0);
    wingG.add(wingGlow);
    GLOW.push(wingGlow);
    NOINK.push(wingGlow);

    towerFrame.add(wingG);
  }

  // =========================================================================
  // 4. JINJI LAKE WEST SHORELINE PROMENADE, COPING, TREES, LAMPS & MUSIC FOUNTAIN PIER
  // =========================================================================
  const lakeFeat = osmData.landmarks["relation/6819705"];
  if (lakeFeat && lakeFeat.geometry?.coordinates?.[0]?.[0]) {
    const outerLonLat = lakeFeat.geometry.coordinates[0][0];
    const shorePts = [];
    for (const c of outerLonLat) {
      const [wx, wz] = lonLatToWorldXZ(c[0], c[1]);
      if (wx > 3950 && wx < 4550 && wz > -1050 && wz < 150) {
        shorePts.push([wx, wz]);
      }
    }
    let accum = 0;
    let treeIdx = 0;
    for (let i = 1; i < shorePts.length; i++) {
      const [x0, z0] = shorePts[i - 1];
      const [x1, z1] = shorePts[i];
      const seg = Math.hypot(x1 - x0, z1 - z0);
      if (seg > 120) continue;

      // Continuous clean stone waterfront quay wall segment
      const ang = Math.atan2(z1 - z0, x1 - x0);
      const quay = new THREE.Mesh(new THREE.BoxGeometry(seg + 0.6, 1.35, 3.4), materials.stone);
      quay.position.set((x0 + x1) * 0.5 - 1.5, 0.55, (z0 + z1) * 0.5);
      quay.rotation.y = -ang;
      quay.receiveShadow = true;
      group.add(quay);

      accum += seg;
      if (accum >= 22) {
        accum = 0;
        treeIdx++;
        // Slender dark waterfront lamp post + warm champagne luminaire
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 5.4, 6), materials.orientDark);
        post.position.set(x1 - 3.6, 2.7, z1);
        group.add(post);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 6), materials.lanternGlow);
        lamp.position.set(x1 - 3.6, 5.55, z1);
        group.add(lamp);
        GLOW.push(lamp);
        NOINK.push(lamp);

        // Multi-crown lakeside tree canopy (lush dark green park belt along Jinji Lake west shore like GT_orient_3.jpg!)
        const tScale = 1.25 + (treeIdx % 3) * 0.25;
        const tree = createLakesideTree(materials, tScale, treeIdx);
        tree.position.set(x1 - 15.0 - (treeIdx % 2) * 8.0, 0.2, z1);
        group.add(tree);
      }
    }
  }

  // Jinji Lake Music Fountain Pier (node/7831309035) with sleek timber deck & glowing lakeside beacons
  const fountainFeat = osmData.landmarks["node/7831309035"];
  if (fountainFeat) {
    const [fx, fz] = lonLatToWorldXZ(...fountainFeat.geometry.coordinates);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(64, 1.25, 14), materials.stoneLight);
    pier.position.set(fx - 26, 0.62, fz);
    pier.receiveShadow = true;
    group.add(pier);
    for (let k = -3; k <= 3; k++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), materials.cbdLightBand);
      dot.position.set(fx - 10 + k * 8.5, 1.65, fz + (k % 2 === 0 ? 5.6 : -5.6));
      group.add(dot);
      GLOW.push(dot);
      NOINK.push(dot);
    }
  }

  return group;
}
