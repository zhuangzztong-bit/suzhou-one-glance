import * as THREE from "three";
import { PINGJIANG_BRIDGE } from "../camera/timeline.js";
import { makeRng } from "./materials.js";

// Helper: Curved Jiangnan pitched roof with authentic subtle concave sag (举折) & upturned eave ends!
function createCurvedGableRoofGeo(spanLength, slopeDepth, ridgeHeight) {
  const segX = 10; // along ridge
  const segS = 8;  // down each slope
  const positions = [];
  const uvs = [];
  const indices = [];

  for (const side of [-1, 1]) {
    const baseVert = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0..1 along ridge length
      const x = (u - 0.5) * spanLength;
      // Gentle Jiangnan upturned roof end flare near u=0 and u=1
      const endFlare = Math.pow(Math.abs(u - 0.5) * 2.0, 3.0) * 0.28;
      for (let is = 0; is <= segS; is++) {
        const v = is / segS; // 0 = ridge, 1 = eave overhang
        const z = side * v * (slopeDepth * 0.5);
        // Concave Suzhou roof sag: y drops steeply from ridge then flattens gently at eave!
        const y = ridgeHeight * Math.pow(1 - v, 1.38) + endFlare * Math.pow(v, 0.6);
        positions.push(x, y, z);
        uvs.push(u * (spanLength / 2.2), v * (slopeDepth / 2.4));
      }
    }
    const stride = segS + 1;
    for (let ix = 0; ix < segX; ix++) {
      for (let is = 0; is < segS; is++) {
        const a = baseVert + ix * stride + is;
        const b = baseVert + (ix + 1) * stride + is;
        const c = baseVert + (ix + 1) * stride + (is + 1);
        const d = baseVert + ix * stride + (is + 1);
        if (side > 0) {
          indices.push(a, d, c, a, c, b);
        } else {
          indices.push(a, b, c, a, c, d);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Hero Scene P v2.0: 姑苏平江路 · 胡相思桥 (grounded in P4_bridge_1/2.jpg, P1_pingjiang_1.png & P2.jpg!)
export function buildPingjiangHero(materials, anchors, osmData, registries) {
  const group = new THREE.Group();
  group.name = "Hero_Pingjiang";
  const { GLOW, NOINK, TICK, COLLIDERS } = registries;
  const rng = makeRng(20260502);

  const bx = PINGJIANG_BRIDGE.centerX; // -588.44
  const bz = PINGJIANG_BRIDGE.centerZ; // -610.45

  const addBox = (parent, w, h, d, mat, x, y, z, ry = 0, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. GRACEFUL SLENDER SUZHOU STONE ARCH BRIDGE: 胡相思桥 (matching P4_bridge_1.jpg!)
  //    Thin graceful stone arch crown, individual radial voussoir blocks, carved stone panels +
  //    chamfered square newel posts (NO bowling-ball spheres!), trailing haunch ivy, delicate arch wash!
  // =========================================================================
  function buildStoneArchBridge(cx, cz, span = 6.2, bridgeWidth = 3.1, archR = 2.28, deckApex = 2.66, addDetail = true) {
    const bg = new THREE.Group();
    bg.position.set(cx, 0, cz);

    const halfSpan = span * 0.5 + 1.9;
    // Slender humped stone bridge body — flush with Y=0.0 so zero underwater ghost outlines!
    const shape = new THREE.Shape();
    shape.moveTo(-halfSpan, 0.0);
    shape.lineTo(-halfSpan, 1.18);
    shape.quadraticCurveTo(-span * 0.24, deckApex + 0.08, 0, deckApex);
    shape.quadraticCurveTo(span * 0.24, deckApex + 0.08, halfSpan, 1.18);
    shape.lineTo(halfSpan, 0.0);
    // True open graceful semicircular arch opening
    shape.lineTo(archR, 0.0);
    shape.absarc(0, 0.0, archR, 0, Math.PI, false);
    shape.lineTo(-archR, 0.0);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: bridgeWidth,
      bevelEnabled: false,
      curveSegments: 36,
    });
    const uv = extrudeGeo.attributes.uv;
    const pos = extrudeGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (pos.getX(i) + pos.getZ(i)) / 2.6, pos.getY(i) / 2.6);
    }
    extrudeGeo.translate(0, 0, -bridgeWidth * 0.5);
    const body = new THREE.Mesh(extrudeGeo, materials.stone);
    body.castShadow = true;
    body.receiveShadow = true;
    bg.add(body);

    // Individual radial granite voussoir blocks (径向拱券石, visible on P4_bridge_1.jpg & P2.jpg!)
    const numVoussoirs = 19;
    for (let i = 0; i < numVoussoirs; i++) {
      const ang = ((i + 0.5) / numVoussoirs) * Math.PI;
      const rMid = archR + 0.14;
      const vx = Math.cos(ang) * rMid;
      const vy = Math.sin(ang) * rMid;
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.28, bridgeWidth + 0.14),
        i % 2 === 0 ? materials.stoneLight : materials.stone
      );
      block.position.set(vx, vy, 0);
      block.rotation.z = ang - Math.PI / 2;
      block.castShadow = true;
      block.receiveShadow = true;
      bg.add(block);
    }

    // Subtle warm recessed arch soffit wash (thin delicate line, NOT a bulky neon tube!)
    if (addDetail) {
      const washShape = new THREE.Shape();
      washShape.absarc(0, 0.0, archR + 0.01, 0.10, Math.PI - 0.10, false);
      washShape.absarc(0, 0.0, archR - 0.045, Math.PI - 0.10, 0.10, true);
      washShape.closePath();
      const wGeo = new THREE.ExtrudeGeometry(washShape, { depth: 0.08, bevelEnabled: false, curveSegments: 32 });
      const southWash = new THREE.Mesh(wGeo, materials.archSoftWash);
      southWash.position.z = bridgeWidth * 0.5 - 0.16;
      bg.add(southWash);
      GLOW.push(southWash);
      NOINK.push(southWash);
    }

    // Refined Suzhou granite parapets (低矮清雅石栏板) + chamfered square pillar caps (方望柱, P4_bridge_1.jpg!)
    const yAt = (u) => 1.18 + (deckApex - 1.18) * (1 - u * u * 0.92);
    const segs = 10;
    for (const side of [-1, 1]) {
      const pz = side * (bridgeWidth * 0.5 - 0.13);
      for (let i = 0; i < segs; i++) {
        const t0 = -0.96 + (1.92 * i) / segs;
        const t1 = -0.96 + (1.92 * (i + 1)) / segs;
        const tm = 0.5 * (t0 + t1);
        const x0 = t0 * halfSpan;
        const x1 = t1 * halfSpan;
        const xm = tm * halfSpan;
        const y0 = yAt(t0);
        const y1 = yAt(t1);
        const ym = 0.5 * (y0 + y1);
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        const ang = Math.atan2(y1 - y0, x1 - x0);

        // Recessed stone parapet panel
        const slab = new THREE.Mesh(new THREE.BoxGeometry(segLen - 0.04, 0.52, 0.16), materials.stoneLight);
        slab.position.set(xm, ym + 0.26, pz);
        slab.rotation.z = ang;
        slab.castShadow = true;
        slab.receiveShadow = true;
        bg.add(slab);

        // Coping handrail beam (寻杖扶手)
        const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.04, 0.11, 0.24), materials.stoneDark);
        rail.position.set(xm, ym + 0.56, pz);
        rail.rotation.z = ang;
        bg.add(rail);
      }
      // Square chamfered Suzhou stone newel posts (望柱 — crisp rectangular stone pillars with flat cap per P4_bridge_1.jpg!)
      for (const u of [-0.94, -0.47, 0.0, 0.47, 0.94]) {
        const px = u * halfSpan;
        const py = yAt(u);
        addBox(bg, 0.24, 0.78, 0.24, materials.stoneLight, px, py + 0.39, pz);
        addBox(bg, 0.28, 0.08, 0.28, materials.stoneDark, px, py + 0.80, pz);
        addBox(bg, 0.18, 0.10, 0.18, materials.stoneLight, px, py + 0.88, pz);
      }
    }

    // Delicate natural trailing ivy vines hanging gently from stone crevices (organic, non-geometric!)
    if (addDetail) {
      const vineRoots = [
        [-2.28, 1.48, bridgeWidth * 0.5 + 0.04, 0.52],
        [-1.85, 1.84, bridgeWidth * 0.5 + 0.04, 0.42],
        [2.05, 1.62, bridgeWidth * 0.5 + 0.04, 0.48],
      ];
      for (const [vx, vy, vz, len] of vineRoots) {
        // Vertical slender drooping vine tendrils hugging the stonework
        for (let s = 0; s < 3; s++) {
          const sx = vx + (s - 1) * 0.11;
          const slen = len * (0.7 + (s % 2) * 0.35);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.006, slen, 4), materials.mossGreen);
          stem.position.set(sx, vy - slen * 0.5, vz);
          bg.add(stem);
          for (let j = 0; j < 4; j++) {
            const lf = new THREE.Mesh(
              new THREE.BoxGeometry(0.09, 0.055, 0.025),
              (s + j) % 2 === 0 ? materials.mossGreen : materials.willowLeaf
            );
            lf.position.set(sx + ((j % 2) * 2 - 1) * 0.04, vy - (j + 0.6) * (slen / 4.2), vz + 0.015);
            lf.rotation.z = ((j % 2) * 2 - 1) * 0.45;
            bg.add(lf);
          }
        }
      }
    }

    COLLIDERS.push({
      id: `bridge_deck_${Math.round(cz)}`,
      minX: cx - halfSpan,
      maxX: cx + halfSpan,
      minY: deckApex - 0.35,
      maxY: deckApex + 1.0,
      minZ: cz - bridgeWidth * 0.5,
      maxZ: cz + bridgeWidth * 0.5,
    });

    group.add(bg);
    return bg;
  }

  // Main Hero Bridge: Hu Xiangsi Bridge at P
  buildStoneArchBridge(bx, bz, 6.4, 3.15, 2.28, 2.66, true);
  // Secondary old stone arch bridge 44 m north for layered telephoto depth
  buildStoneArchBridge(bx - 6.8, bz - 44.0, 5.8, 2.8, 1.95, 2.38, true);

  // =========================================================================
  // 2. RIVER CURVE, SMOOTH GRANITE EMBANKMENTS & OPEN STONE BALUSTRADES (P1 & P4!)
  // =========================================================================
  function riverCenterX(z) {
    const pts = [
      [-670, -597.5], [-640, -593.0], [-620, -589.83], [-610.45, -588.44],
      [-598, -588.04], [-580, -586.74], [-550, -578.94], [-520, -572.27],
      [-500, -566.07], [-485, -562.0],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      if (z >= pts[i][0] && z <= pts[i + 1][0]) {
        const u = (z - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + u * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return z < -670 ? -597.5 : -562.0;
  }

  function riverHalfWidth(z) {
    const pts = [
      [-670, 3.0], [-620, 2.8], [-610.45, 3.1], [-598, 4.2],
      [-580, 5.2], [-550, 6.7], [-520, 6.3], [-500, 4.4], [-485, 4.4],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      if (z >= pts[i][0] && z <= pts[i + 1][0]) {
        const u = (z - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + u * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return 4.0;
  }

  // Smooth continuous granite stone embankment & stone pavement deck (starts cleanly at Y=0.0!)
  function buildContinuousEmbankment(side) {
    const zSamples = [];
    for (let z = -492; z >= -668; z -= 4) zSamples.push(z);
    const positions = [];
    const normals = [];
    const uvs = [];
    const pushQuad = (a, b, c, d, n, u0, u1) => {
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let k = 0; k < 6; k++) normals.push(...n);
      uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    };
    const wDeck = side > 0 ? 4.4 : 2.6;
    const hTop = 0.82;
    const hBot = 0.0;
    for (let i = 0; i < zSamples.length - 1; i++) {
      const z0 = zSamples[i], z1 = zSamples[i + 1];
      const x0 = riverCenterX(z0) + side * (riverHalfWidth(z0) + 0.12);
      const x1 = riverCenterX(z1) + side * (riverHalfWidth(z1) + 0.12);
      const xo0 = x0 + side * wDeck;
      const xo1 = x1 + side * wDeck;
      const u0 = i * 0.55, u1 = (i + 1) * 0.55;
      if (side > 0) {
        pushQuad([x0, hBot, z0], [x1, hBot, z1], [x1, hTop, z1], [x0, hTop, z0], [-1, 0, 0], u0, u1);
        pushQuad([x0, hTop, z0], [x1, hTop, z1], [xo1, hTop, z1], [xo0, hTop, z0], [0, 1, 0], u0, u1);
      } else {
        pushQuad([x1, hBot, z1], [x0, hBot, z0], [x0, hTop, z0], [x1, hTop, z1], [1, 0, 0], u0, u1);
        pushQuad([xo0, hTop, z0], [xo1, hTop, z1], [x1, hTop, z1], [x0, hTop, z0], [0, 1, 0], u0, u1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const mesh = new THREE.Mesh(g, materials.stone);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);

    // Open traditional granite canal balustrade (通透石栏杆, matching P1_pingjiang_1.png & P4_bridge_1.jpg!)
    if (side > 0) {
      for (let z = -504; z >= -656; z -= 3.2) {
        if (Math.abs(z - bz) < 4.5 || Math.abs(z - (bz - 44)) < 4.5) continue;
        // Leave openings at water steps
        if (Math.abs((z + 550) % 26) < 3.5) continue;
        const bx1 = riverCenterX(z) + side * (riverHalfWidth(z) + 0.32);
        const bx2 = riverCenterX(z - 3.2) + side * (riverHalfWidth(z - 3.2) + 0.32);
        const midX = 0.5 * (bx1 + bx2);
        const midZ = z - 1.6;
        const yaw = -Math.atan2(bx2 - bx1, -3.2);
        // Stone rail post
        addBox(group, 0.18, 0.62, 0.18, materials.stoneLight, bx1, hTop + 0.31, z, yaw);
        // Horizontal stone rail beam (raised with open air beneath!)
        addBox(group, 0.16, 0.14, 3.25, materials.stoneLight, midX, hTop + 0.56, midZ, yaw);
      }
    }
  }
  buildContinuousEmbankment(-1);
  buildContinuousEmbankment(1);

  // =========================================================================
  // 3. AUTHENTIC PINGJIANG ROAD WATERSIDE ARCHITECTURE (matching P1_pingjiang_1.png!)
  //    - West bank: Crisp Xuan-white lime walls + stepped horse-head gables (马头墙) + Dai-tile curved roofs
  //    - East bank: Two-story dark timber galleries (临水木廊) + tall carved lattice windows + overhanging scalloped eaves + red cylindrical silk lanterns!
  // =========================================================================
  function buildSuzhouHouse(x, z, w, d, h, yaw, sideSign, seedIdx) {
    const hg = new THREE.Group();
    hg.position.set(x, 0.78, z);
    hg.rotation.y = yaw;

    const isTimberGallery = sideSign > 0 || seedIdx % 3 === 1;
    const wallMat = seedIdx % 3 === 0 ? materials.whiteWallWarm : materials.whiteWall;

    // Main stucco masonry core
    addBox(hg, w, h, d, wallMat, 0, h * 0.5, 0);

    // Sweeping concave curved Dai-tile pitched roof (真·江南微凹举折坡顶!)
    const roofH = Math.min(2.15, d * 0.36);
    const roofGeo = createCurvedGableRoofGeo(w + 0.75, d + 1.35, roofH);
    const roof = new THREE.Mesh(roofGeo, materials.daiTile);
    roof.position.set(0, h - 0.05, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    hg.add(roof);

    // Crisp tiled main ridge & delicate upturned Jiangnan ridge ends (翘尾正脊)
    addBox(hg, w + 0.82, 0.24, 0.22, materials.daiTilePlain, 0, h + roofH + 0.06, 0);
    for (const s of [-1, 1]) {
      const tip = addBox(hg, 0.36, 0.34, 0.18, materials.daiTilePlain, s * (w * 0.5 + 0.42), h + roofH + 0.24, 0);
      tip.rotation.z = s * 0.52;
    }

    // Authentic Suzhou stepped horse-head gable walls (马头墙) capping both gable ends!
    for (const s of [-1, 1]) {
      const gx = s * (w * 0.5 + 0.13);
      addBox(hg, 0.26, h + roofH * 0.48, d + 0.24, materials.whiteWallPlain, gx, (h + roofH * 0.48) * 0.5, 0);
      addBox(hg, 0.34, 0.15, d + 0.44, materials.daiTilePlain, gx, h + roofH * 0.48 + 0.07, 0);
      addBox(hg, 0.26, roofH * 0.45, d * 0.62, materials.whiteWallPlain, gx, h + roofH * 0.65, 0);
      addBox(hg, 0.34, 0.15, d * 0.72, materials.daiTilePlain, gx, h + roofH * 0.89, 0);
      addBox(hg, 0.26, roofH * 0.35, d * 0.26, materials.whiteWallPlain, gx, h + roofH * 1.06, 0);
      addBox(hg, 0.36, 0.14, d * 0.34, materials.daiTilePlain, gx, h + roofH * 1.24, 0);
      // Traditional small Suzhou wooden lattice gable window & overhanging tile hood + corner silk lantern (visible along canal sightline!)
      const gwX = gx + s * 0.14;
      addBox(hg, 0.10, 1.32, 1.18, materials.darkWood, gwX, h * 0.66, d * 0.14);
      const gwPane = addBox(hg, 0.08, 1.06, 0.94, materials.latticeLit, gwX + s * 0.03, h * 0.66, d * 0.14, 0, false);
      GLOW.push(gwPane);
      const gwHood = addBox(hg, 0.42, 0.10, 1.40, materials.daiTilePlain, gwX + s * 0.16, h * 0.66 + 0.72, d * 0.14);
      gwHood.rotation.z = -s * 0.28;
      // Red silk lantern hanging beside the canal-side corner of the gable!
      const glX = gwX + s * 0.24;
      const glZ = d * 0.38;
      const glY = h * 0.50;
      const glBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 10), materials.redLanternGlow);
      glBody.position.set(glX, glY, glZ);
      hg.add(glBody);
      GLOW.push(glBody);
      NOINK.push(glBody);
      const glCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 8), materials.darkWood);
      glCap.position.set(glX, glY + 0.19, glZ);
      hg.add(glCap);
    }

    // Canal-facing facade (local +Z faces the river!)
    const faceZ = d * 0.5;
    if (isTimberGallery) {
      // Iconic Pingjiang 2-story dark timber riverside gallery (P1_pingjiang_1.png right bank!)
      // Lower floor timber verandah + carved railing (美人靠) + overhanging mid-story tiled eave!
      addBox(hg, w - 0.2, 0.22, 0.65, materials.darkWood, 0, h * 0.50, faceZ + 0.25);
      // Mid-story projecting Dai-tile pent eave (腰檐)
      const pent = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.16, 1.15), materials.daiTile);
      pent.position.set(0, h * 0.51, faceZ + 0.46);
      pent.rotation.x = 0.26;
      pent.castShadow = true;
      hg.add(pent);

      // Continuous row of tall carved wooden floor-to-ceiling lattice windows (格扇长窗) on BOTH floors!
      const bays = Math.max(3, Math.floor(w / 1.45));
      for (let b = 0; b < bays; b++) {
        const bxLocal = -w * 0.41 + (b / Math.max(1, bays - 1)) * (w * 0.82);
        // Timber bay column
        addBox(hg, 0.14, h, 0.18, materials.darkWood, bxLocal - 0.62, h * 0.5, faceZ + 0.08);
        // Upper floor tall carved lattice screen
        const upPane = addBox(hg, 1.08, h * 0.38, 0.08, materials.latticeLit, bxLocal, h * 0.74, faceZ + 0.07, 0, false);
        GLOW.push(upPane);
        // Lower floor tall carved lattice doors + wooden balustrade (美人靠)
        const lowPane = addBox(hg, 1.08, h * 0.39, 0.08, materials.latticeLit, bxLocal, h * 0.24, faceZ + 0.07, 0, false);
        GLOW.push(lowPane);
      }
      // Carved dark-wood balustrade rail along lower porch
      addBox(hg, w - 0.3, 0.09, 0.14, materials.darkWood, 0, 1.05, faceZ + 0.32);
      addBox(hg, w - 0.3, 0.08, 0.12, materials.darkWood, 0, 0.42, faceZ + 0.32);
      for (let xBal = -w * 0.44; xBal <= w * 0.44; xBal += 0.55) {
        addBox(hg, 0.07, 0.66, 0.07, materials.darkWood, xBal, 0.74, faceZ + 0.32);
      }
    } else {
      // Poetic Xuan-white stucco canal wall with recessed dark-wood lattice windows & arched doorway (P1 left bank!)
      addBox(hg, w + 0.16, 0.18, d + 0.16, materials.darkWood, 0, h - 0.12, 0);
      const bays = Math.max(2, Math.floor(w / 2.6));
      for (let b = 0; b < bays; b++) {
        const bxLocal = -w * 0.32 + (b / Math.max(1, bays - 1)) * (w * 0.64);
        addBox(hg, 1.28, 1.48, 0.14, materials.darkWood, bxLocal, h * 0.72, faceZ + 0.04);
        const winPane = addBox(hg, 1.04, 1.22, 0.08, materials.latticeLit, bxLocal, h * 0.72, faceZ + 0.08, 0, false);
        GLOW.push(winPane);
        // Small wooden awning hood above window
        const hood = addBox(hg, 1.46, 0.10, 0.42, materials.daiTilePlain, bxLocal, h * 0.72 + 0.80, faceZ + 0.18);
        hood.rotation.x = 0.24;
      }
    }

    // Traditional cylindrical glowing red-vermilion Pingjiang silk lanterns hanging under eaves (P1_pingjiang_1.png!)
    const lanternCount = isTimberGallery ? 3 : 2;
    for (let li = 0; li < lanternCount; li++) {
      const lx = -w * 0.36 + (li / Math.max(1, lanternCount - 1)) * (w * 0.72);
      const ly = isTimberGallery ? h * 0.51 - 0.48 : h - 0.58;
      const lz = faceZ + (isTimberGallery ? 0.88 : 0.52);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), materials.darkWood);
      cord.position.set(lx, ly + 0.32, lz);
      hg.add(cord);
      // Cylindrical red silk lantern body + dark wooden top/bottom caps + delicate tassel!
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12), materials.redLanternGlow);
      body.position.set(lx, ly, lz);
      hg.add(body);
      GLOW.push(body);
      NOINK.push(body);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 10), materials.darkWood);
      capTop.position.set(lx, ly + 0.18, lz);
      hg.add(capTop);
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.04, 10), materials.darkWood);
      capBot.position.set(lx, ly - 0.18, lz);
      hg.add(capBot);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.008, 0.22, 6), materials.redWood);
      tassel.position.set(lx, ly - 0.31, lz);
      hg.add(tassel);
    }

    // Unlettered traditional lacquered plaque (无字匾额)
    if (seedIdx % 2 === 0) {
      addBox(hg, 1.32, 0.48, 0.10, materials.plaqueBlack, 0, h * 0.50 - 0.32, faceZ + 0.16);
      addBox(hg, 1.18, 0.36, 0.06, materials.goldTrim, 0, h * 0.50 - 0.32, faceZ + 0.20, 0, false);
      addBox(hg, 1.08, 0.26, 0.08, materials.plaqueBlack, 0, h * 0.50 - 0.32, faceZ + 0.21, 0, false);
    }

    group.add(hg);
  }

  // =========================================================================
  // 4. GRACEFUL SUZHOU WEEPING WILLOWS (弯曲古干 + 水墨叶团 + 垂挂细柳丝帘幕!)
  // =========================================================================
  function buildWeepingWillow(x, z, leanDirX, scale = 1.0) {
    const wg = new THREE.Group();
    wg.position.set(x, 0.78, z);

    // Gracefully curving dark-wood trunk leaning gently over the canal
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanDirX * 0.45 * scale, 1.3 * scale, 0.1 * scale),
      new THREE.Vector3(leanDirX * 1.15 * scale, 2.75 * scale, -0.15 * scale),
    ]);
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.16 * scale, 7, false);
    const trunk = new THREE.Mesh(trunkGeo, materials.darkWood);
    trunk.castShadow = true;
    wg.add(trunk);

    // 3 spreading upper branches + layered ink-wash foliage tufts + hanging willow curtains!
    const branchTips = [
      [leanDirX * 1.6 * scale, 3.6 * scale, -0.8 * scale],
      [leanDirX * 1.9 * scale, 3.3 * scale, 0.65 * scale],
      [leanDirX * 0.7 * scale, 4.1 * scale, 0.15 * scale],
    ];
    for (let bi = 0; bi < branchTips.length; bi++) {
      const [tx, ty, tz] = branchTips[bi];
      // Multi-lobe faceted organic canopy cluster (far more painterly than smooth spheres!)
      for (let k = 0; k < 3; k++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry((0.72 + (k % 2) * 0.22) * scale, 1),
          (bi + k) % 2 === 0 ? materials.willowLeaf : materials.willowLeafLight
        );
        puff.scale.set(1.25, 0.72, 1.15);
        puff.position.set(tx + (k - 1) * 0.55 * scale, ty + (k % 2) * 0.35 * scale, tz + ((k % 3) - 1) * 0.4 * scale);
        puff.castShadow = true;
        wg.add(puff);
      }
      // Graceful curved weeping willow fronds (垂柳丝) draping gently in the evening breeze
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2 + bi * 0.5;
        const fx = tx + Math.cos(ang) * 0.72 * scale;
        const fz = tz + Math.sin(ang) * 0.72 * scale;
        const frondLen = (1.35 + (f % 3) * 0.42) * scale;
        const fCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(fx, ty - 0.1 * scale, fz),
          new THREE.Vector3(fx + leanDirX * 0.16 * scale, ty - frondLen * 0.48, fz + Math.sin(ang) * 0.14 * scale),
          new THREE.Vector3(fx + leanDirX * 0.28 * scale, ty - frondLen, fz + Math.sin(ang) * 0.20 * scale),
        ]);
        const frond = new THREE.Mesh(
          new THREE.TubeGeometry(fCurve, 7, 0.012 * scale, 4, false),
          materials.willowTendril
        );
        wg.add(frond);
      }
    }
    group.add(wg);
  }

  // Place water steps, Pingjiang houses, and weeping willows along both banks from Z = -498 to -662
  const zList = [];
  for (let z = -498; z >= -662; z -= 8.6) zList.push(z);

  zList.forEach((z, idx) => {
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const dx = riverCenterX(z - 4) - riverCenterX(z + 4);
    const canalAngle = Math.atan2(dx, -8);

    for (const side of [-1, 1]) {
      // Stone water steps (河埠头石阶)
      if (Math.abs(z - bz) > 5.5 && idx % 3 === 1 && z > -628 && z < -535) {
        for (let st = 0; st < 4; st++) {
          addBox(
            group,
            0.34,
            0.18,
            2.4,
            materials.stoneLight,
            cx + side * (hw - 0.10 - st * 0.22),
            0.66 - st * 0.16,
            z,
            -canalAngle
          );
        }
      }

      if (Math.abs(z - bz) < 4.5 || Math.abs(z - (bz - 44.0)) < 4.5) continue;

      // West bank houses sit right at water edge (真·枕河人家); East bank sits cleanly behind Pingjiang stone promenade!
      const setback = side > 0 ? hw + 4.2 : hw + 2.85;
      const houseW = 7.4 + (idx % 3) * 0.4;
      const houseD = 5.4 + ((idx + (side > 0 ? 1 : 0)) % 2) * 1.0;
      const houseH = 5.4 + ((idx * 3 + (side > 0 ? 2 : 0)) % 3) * 0.75;
      const hx = cx + side * (setback + houseD * 0.3);
      const yaw = (side < 0 ? Math.PI / 2 : -Math.PI / 2) - canalAngle;

      buildSuzhouHouse(hx, z, houseW, houseD, houseH, yaw, side, idx * 2 + (side > 0 ? 1 : 0));

      // Graceful overhanging weeping willow along East Pingjiang Road (keeping telephoto arch center 100% open!)
      if (side > 0 && idx % 4 === 2 && Math.abs(z - bz) > 10 && z < -535) {
        buildWeepingWillow(cx + hw + 2.9, z + 3.2, -1, 0.88 + (idx % 2) * 0.18);
      }
    }
  });

  // =========================================================================
  // 5. POETIC JIANGNAN SCULLING AWNING BOAT (摇橹船 + 乌篷竹骨 + 戴斗笠船夫, matching P2 & P4_bridge_1/2!)
  // =========================================================================
  const boat = new THREE.Group();
  boat.name = "Hero_AwningBoat";
  boat.userData.dynamic = true;

  // Slender upturned wooden sampan hull
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -2.85);
  hullShape.quadraticCurveTo(0.72, -1.6, 0.68, 0);
  hullShape.quadraticCurveTo(0.64, 1.6, 0, 2.75);
  hullShape.quadraticCurveTo(-0.64, 1.6, -0.68, 0);
  hullShape.quadraticCurveTo(-0.72, -1.6, 0, -2.85);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.36, bevelEnabled: false, curveSegments: 18 });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.34, 0);
  const hull = new THREE.Mesh(hullGeo, materials.boatWood);
  hull.castShadow = true;
  boat.add(hull);
  // Dark gunwale trim & plank deck
  addBox(boat, 1.08, 0.12, 3.4, materials.darkWood, 0, 0.36, 0);

  // Solid arched bamboo canopy (乌篷) with exposed curved wooden ribs (篷骨) & warm interior cabin glow!
  const awnShape = new THREE.Shape();
  awnShape.absarc(0, 0.38, 0.66, 0.08, Math.PI - 0.08, false);
  awnShape.absarc(0, 0.38, 0.59, Math.PI - 0.08, 0.08, true);
  awnShape.closePath();
  const awnGeo = new THREE.ExtrudeGeometry(awnShape, { depth: 2.15, bevelEnabled: false, curveSegments: 22 });
  awnGeo.translate(0, 0, -1.15);
  const canopy = new THREE.Mesh(awnGeo, materials.boatAwning);
  canopy.castShadow = true;
  boat.add(canopy);
  // Exposed curved wooden awning ribs
  for (const rz of [-1.15, -0.45, 0.25, 0.95]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.028, 6, 18, Math.PI), materials.darkWood);
    rib.position.set(0, 0.38, rz);
    boat.add(rib);
  }
  // Warm subtle wooden lattice cabin side panels glowing gently inside
  for (const sx of [-0.56, 0.56]) {
    const sideWin = addBox(boat, 0.06, 0.42, 1.75, materials.latticeLit, sx, 0.58, -0.08, 0, false);
    GLOW.push(sideWin);
  }

  // Hanging red-warm lantern suspended from slender curved bow pole
  const bowPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.85, 6), materials.darkWood);
  bowPole.position.set(0, 0.72, -1.65);
  bowPole.rotation.x = -0.35;
  boat.add(bowPole);
  const bowLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.24, 10), materials.lanternGlow);
  bowLantern.position.set(0, 0.96, -1.85);
  boat.add(bowLantern);
  GLOW.push(bowLantern);
  NOINK.push(bowLantern);

  // Poetic silhouetted Jiangnan boatman in a conical bamboo hat (斗笠船夫, matching P4_bridge_1.jpg!)
  const boatman = new THREE.Group();
  boatman.position.set(0.10, 0.38, 1.62);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.72, 8), materials.daiTilePlain);
  torso.position.y = 0.68;
  boatman.add(torso);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.38, 8), materials.darkWood);
  legs.position.y = 0.19;
  boatman.add(legs);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), materials.darkWood);
  head.position.y = 1.12;
  boatman.add(head);
  // Iconic wide conical woven bamboo hat (斗笠!)
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.14, 14), materials.bambooHat);
  hat.position.y = 1.24;
  hat.rotation.x = 0.08;
  boatman.add(hat);
  boat.add(boatman);

  // Long pale-wood sculling oar (摇橹) sweeping gently at the stern
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 2.55, 6), materials.bambooHat);
  oar.position.set(0.28, 0.62, 2.38);
  oar.rotation.x = 0.82;
  boat.add(oar);

  // Subtle concentric wake ring on canal water
  const wakeRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.28, 28),
    new THREE.MeshBasicMaterial({ color: "#B8CFC9", transparent: true, opacity: 0.30, side: THREE.DoubleSide })
  );
  wakeRing.rotation.x = -Math.PI / 2;
  wakeRing.position.set(0, 0.025, 0.8);
  boat.add(wakeRing);
  NOINK.push(wakeRing);

  group.add(boat);

  TICK.push((ms) => {
    const sec = ms / 1000;
    const zBoat = -605.4 - sec * 1.65;
    const xBoat = riverCenterX(zBoat) - 0.08;
    boat.position.set(xBoat, 0.0, zBoat);
    boat.rotation.y = Math.atan2(riverCenterX(zBoat - 2) - riverCenterX(zBoat + 2), -4);
    boat.rotation.z = Math.sin(sec * 2.1) * 0.018;
    oar.rotation.z = Math.sin(sec * 3.6) * 0.24;
    boatman.rotation.z = Math.sin(sec * 3.6) * 0.06;
    const pulse = (sec * 0.85) % 1.0;
    wakeRing.scale.setScalar(0.85 + pulse * 1.0);
    wakeRing.material.opacity = 0.28 * (1 - pulse);
  });

  return group;
}
