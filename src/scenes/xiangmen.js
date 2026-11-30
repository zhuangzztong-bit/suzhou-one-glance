import * as THREE from "three";
import { XIANGMEN_PORTAL } from "../camera/timeline.js";

// =========================================================================
// PARAMETRIC TRUE CONCAVE SWEPT JIANGNAN HIP-AND-GABLE ROOF (真·举折反宇歇山屋顶!)
// Generates an authentic gracefully sagging + soaring upturned flying-corner 3D mesh!
// =========================================================================
function createSweepingSuzhouRoofGeo(widthX, lengthZ, roofHeight, ridgeSpanZ, cornerLift) {
  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  const segU = 18; // around ridge / horizontal
  const segV = 12; // from ridge down to flying eaves

  // Helper to build one smoothly curved concave roof skirt (4 trapezoidal faces meeting along 4 curved hip ridges!)
  function addSlope(pTop0, pTop1, pBot0, pBot1, flip = false) {
    const base = positions.length / 3;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = top ridge, 1 = eave overhang
      // Authentic Jiangnan concave curve (举折): steeper near ridge, swooping flat & flaring UP near eaves!
      const yFrac = Math.pow(1 - v, 1.65);
      // Slight radial flare outward at corners (翼角出挑)
      const flare = 1.0 + 0.08 * Math.pow(v, 2.2);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU; // 0..1 along this face
        const tx = pTop0[0] + (pTop1[0] - pTop0[0]) * u;
        const tz = pTop0[1] + (pTop1[1] - pTop0[1]) * u;
        const bx = pBot0[0] + (pBot1[0] - pBot0[0]) * u;
        const bz = pBot0[1] + (pBot1[1] - pBot0[1]) * u;

        let x = tx + (bx - tx) * v;
        let z = tz + (bz - tz) * v;
        // Dramatic upward flying-corner curl concentrated near the 4 diagonal corners (u->0 or u->1, v->1)!
        const cornerProximity = Math.pow(Math.abs(u - 0.5) * 2.0, 2.6) * Math.pow(v, 2.1);
        const y = roofHeight * yFrac + cornerLift * cornerProximity;
        // Gently extend the 4 flying corner tips outward along their diagonals!
        x *= 1.0 + (flare - 1.0) * Math.pow(Math.abs(u - 0.5) * 2.0, 2.0);
        z *= 1.0 + (flare - 1.0) * Math.pow(Math.abs(u - 0.5) * 2.0, 2.0);

        positions.push(x, y, z);
        uvs.push(u * 6.0, v * 3.0);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * stride + iu;
        const b = base + iv * stride + iu + 1;
        const c = base + (iv + 1) * stride + iu + 1;
        const d = base + (iv + 1) * stride + iu;
        if (flip) {
          indices.push(a, b, c, a, c, d);
        } else {
          indices.push(a, c, b, a, d, c);
        }
      }
    }
  }

  const hx = widthX * 0.5;
  const hz = lengthZ * 0.5;
  const hr = ridgeSpanZ * 0.5;
  const topW = ridgeSpanZ < lengthZ * 0.85 ? 0.35 : widthX * 0.28; // top roof converges to crisp ridge; lower skirt joins upper hall!

  // West slope (-X)
  addSlope([-topW, -hr], [-topW, hr], [-hx, -hz], [-hx, hz], false);
  // East slope (+X)
  addSlope([topW, hr], [topW, -hr], [hx, hz], [hx, -hz], false);
  // North hip slope (-Z)
  addSlope([topW, -hr], [-topW, -hr], [hx, -hz], [-hx, -hz], false);
  // South hip slope (+Z)
  addSlope([-topW, hr], [topW, hr], [-hx, hz], [hx, hz], false);

  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Hero Scene X v2.0: 相门城楼 (faithful to X1.png, X2.jpeg, X3_morning_6.jpg & X4.jpg!)
export function buildXiangmenHero(materials, anchors, osmData, registries) {
  const group = new THREE.Group();
  group.name = "Hero_Xiangmen";
  const { GLOW, NOINK, COLLIDERS } = registries;

  const gateFrame = new THREE.Group();
  gateFrame.position.set(XIANGMEN_PORTAL.centerX, 0, XIANGMEN_PORTAL.centerZ);
  gateFrame.rotation.y = XIANGMEN_PORTAL.headingRad; // +11.30 deg ENE verified OSM portal normal
  group.add(gateFrame);

  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. CENTRAL GATE BASTION WITH TRUE OPEN VAULTED LAND-GATE TUNNEL (陆门洞)
  // =========================================================================
  const wallDepth = XIANGMEN_PORTAL.lengthM; // 14.01 m along local X
  const bastionSpan = 21.4; // along local Z
  const wallH = 9.4;
  const archHalfW = XIANGMEN_PORTAL.archWidthM * 0.5; // 3.1 m
  const archSpringY = 2.7; // arch crown = 5.8 m

  const bastionShape = new THREE.Shape();
  bastionShape.moveTo(-bastionSpan * 0.5, 0);
  bastionShape.lineTo(-bastionSpan * 0.5 + 0.72, wallH);
  bastionShape.lineTo(bastionSpan * 0.5 - 0.72, wallH);
  bastionShape.lineTo(bastionSpan * 0.5, 0);
  bastionShape.lineTo(archHalfW, 0);
  bastionShape.lineTo(archHalfW, archSpringY);
  bastionShape.absarc(0, archSpringY, archHalfW, 0, Math.PI, false);
  bastionShape.lineTo(-archHalfW, 0);
  bastionShape.closePath();

  const bastionGeo = new THREE.ExtrudeGeometry(bastionShape, {
    depth: wallDepth,
    bevelEnabled: false,
    curveSegments: 36,
  });
  const bUv = bastionGeo.attributes.uv;
  const bPos = bastionGeo.attributes.position;
  for (let i = 0; i < bUv.count; i++) {
    bUv.setXY(i, (bPos.getX(i) + bPos.getZ(i)) / 4.8, bPos.getY(i) / 4.8);
  }
  bastionGeo.rotateY(Math.PI / 2);
  bastionGeo.translate(-wallDepth * 0.5, 0, 0);
  const bastionMesh = new THREE.Mesh(bastionGeo, materials.cityBrick);
  bastionMesh.castShadow = true;
  bastionMesh.receiveShadow = true;
  gateFrame.add(bastionMesh);

  // Flagstone road deck running cleanly through the arch tunnel
  addBox(gateFrame, wallDepth + 10.0, 0.16, archHalfW * 2 + 1.2, materials.stoneLight, 0, 0.02, 0);

  // Sculpted granite stone arch voussoir rings on West & East portals + 3 architectural masonry vault ribs inside!
  const archRingShape = new THREE.Shape();
  archRingShape.absarc(0, archSpringY, archHalfW + 0.44, 0, Math.PI, false);
  archRingShape.lineTo(-archHalfW - 0.44, 0);
  archRingShape.lineTo(-archHalfW, 0);
  archRingShape.lineTo(-archHalfW, archSpringY);
  archRingShape.absarc(0, archSpringY, archHalfW, Math.PI, 0, true);
  archRingShape.lineTo(archHalfW, 0);
  archRingShape.lineTo(archHalfW + 0.44, 0);
  archRingShape.closePath();

  for (const sx of [-wallDepth * 0.5 - 0.16, wallDepth * 0.5 - 0.28]) {
    const rGeo = new THREE.ExtrudeGeometry(archRingShape, { depth: 0.44, bevelEnabled: false, curveSegments: 32 });
    rGeo.rotateY(Math.PI / 2);
    rGeo.translate(sx, 0, 0);
    gateFrame.add(new THREE.Mesh(rGeo, materials.cityPlinth));
  }

  // Interior stone kerb & classical warm wall-sconce lanterns inside the vaulted tunnel (replaces crude neon floor strips!)
  for (const sz of [-1, 1]) {
    const zWall = sz * (archHalfW - 0.14);
    addBox(gateFrame, wallDepth - 0.4, 0.34, 0.24, materials.cityPlinth, 0, 0.17, zWall);
    for (const px of [-4.4, 0.0, 4.4]) {
      // Brick pilaster + warm traditional wall lantern sconce
      addBox(gateFrame, 0.38, archSpringY + 0.15, 0.16, materials.cityBrickDark, px, (archSpringY + 0.15) * 0.5, zWall);
      addBox(gateFrame, 0.26, 0.46, 0.24, materials.darkWood, px, 2.35, zWall - sz * 0.14);
      const sconce = addBox(gateFrame, 0.18, 0.32, 0.18, materials.lanternGlow, px, 2.35, zWall - sz * 0.18);
      GLOW.push(sconce);
      NOINK.push(sconce);
    }
  }

  // Unlettered traditional carved stone & black-lacquer gold-rimmed plaque above West & East portals
  for (const side of [-1, 1]) {
    const px = side * (wallDepth * 0.5 + 0.12);
    addBox(gateFrame, 0.18, 1.52, 2.75, materials.cityPlinth, px, 7.28, 0);
    addBox(gateFrame, 0.22, 1.20, 2.36, materials.plaqueBlack, px + side * 0.04, 7.28, 0);
    const frameGlow = addBox(gateFrame, 0.24, 1.04, 2.18, materials.goldTrim, px + side * 0.05, 7.28, 0);
    addBox(gateFrame, 0.26, 0.90, 2.02, materials.plaqueBlack, px + side * 0.06, 7.28, 0);
    GLOW.push(frameGlow);
  }

  // Granite base plinth on both bastion flanks
  for (const sz of [-(archHalfW + (bastionSpan * 0.5 - archHalfW) * 0.5), archHalfW + (bastionSpan * 0.5 - archHalfW) * 0.5]) {
    addBox(gateFrame, wallDepth + 0.42, 1.38, bastionSpan * 0.5 - archHalfW, materials.cityPlinth, 0, 0.69, sz);
  }

  // Crisp continuous brick battlements / crenelations (雉堞垛口) with stone cap moldings
  for (const side of [-1, 1]) {
    const bxEdge = side * (wallDepth * 0.5 - 0.35);
    addBox(gateFrame, 0.54, 0.82, bastionSpan - 1.3, materials.cityBrick, bxEdge, wallH + 0.41, 0);
    for (let z = -bastionSpan * 0.5 + 1.5; z <= bastionSpan * 0.5 - 1.5; z += 2.15) {
      addBox(gateFrame, 0.58, 0.72, 1.22, materials.cityBrick, bxEdge, wallH + 1.18, z);
      addBox(gateFrame, 0.66, 0.10, 1.32, materials.cityPlinth, bxEdge, wallH + 1.56, z);
    }
  }

  // =========================================================================
  // 2. REBUILT 2012 XIANGMEN DOUBLE-EAVE GATEHOUSE (真·曲面重檐歇山顶 + 斗拱朱柱, matching X2.jpeg!)
  // =========================================================================
  const tower = new THREE.Group();
  tower.position.set(0, wallH, 0);
  gateFrame.add(tower);

  // Carved white-marble podium terrace + open white stone balustrade (汉白玉须弥座栏杆!)
  addBox(tower, 11.8, 0.85, 18.2, materials.marbleWhite, 0, 0.425, 0);
  for (const sx of [-5.75, 5.75]) {
    addBox(tower, 0.14, 0.12, 17.8, materials.marbleWhite, sx, 1.48, 0);
    for (let z = -8.6; z <= 8.6; z += 2.15) {
      addBox(tower, 0.18, 0.74, 0.18, materials.marbleWhite, sx, 1.18, z);
    }
  }

  // Lower hall: vermilion round perimeter colonnade (朱柱回廊) + recessed carved golden lattice doors (格扇门窗)!
  addBox(tower, 7.6, 3.85, 13.6, materials.redWood, 0, 2.75, 0);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const bay = addBox(tower, 0.14, 3.15, 2.12, materials.latticeLit, side * 3.84, 2.55, i * 2.55);
      GLOW.push(bay);
    }
    // Perimeter round vermilion columns + carved hanging eaves brackets (挂落/雀替)
    for (let i = -3; i <= 3; i++) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 4.15, 12), materials.redWood);
      col.position.set(side * 4.95, 2.9, i * 2.45);
      col.castShadow = true;
      tower.add(col);
      // Stone drum column base (柱础)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 10), materials.marbleWhite);
      base.position.set(side * 4.95, 0.96, i * 2.45);
      tower.add(base);
    }
  }
  // Eave architrave beam + dense carved Dougong bracket frieze (额枋与斗拱带, glowing warm gold like X2.jpeg!)
  addBox(tower, 10.4, 0.48, 15.6, materials.redWood, 0, 4.78, 0);
  const dgLower = addBox(tower, 11.2, 0.42, 16.4, materials.xiangmenAmberLit, 0, 5.15, 0);
  GLOW.push(dgLower);
  // Dense exposed wooden rafters (檐椽) under lower eaves
  for (let z = -8.4; z <= 8.4; z += 0.9) {
    addBox(tower, 12.6, 0.10, 0.12, materials.xiangmenAmberLit, 0, 5.32, z);
  }

  // LOWER CURVED SWEPT EAVE ROOF (真·下凹曲面飞檐!)
  const lowerRoofGeo = createSweepingSuzhouRoofGeo(14.6, 20.6, 2.35, 15.2, 1.35);
  const lowerRoof = new THREE.Mesh(lowerRoofGeo, materials.daiTile);
  lowerRoof.position.y = 5.18;
  lowerRoof.castShadow = true;
  lowerRoof.receiveShadow = true;
  tower.add(lowerRoof);

  // Upper gallery story + perimeter wooden balustrade + glowing lattice screens
  addBox(tower, 7.0, 3.05, 12.2, materials.redWood, 0, 8.55, 0);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const uBay = addBox(tower, 0.14, 2.35, 1.85, materials.latticeLit, side * 3.54, 8.48, i * 2.22);
      GLOW.push(uBay);
    }
    for (let i = -2; i <= 2; i++) {
      const uCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 3.1, 10), materials.redWood);
      uCol.position.set(side * 4.25, 8.55, i * 2.75);
      tower.add(uCol);
    }
    // Upper balcony balustrade
    addBox(tower, 0.12, 0.72, 13.6, materials.redWood, side * 4.35, 7.45, 0);
  }
  // Upper Dougong golden-lit bracket frieze & rafters (matching X2.jpeg glowing gold eaves!)
  const dgUpper = addBox(tower, 9.2, 0.44, 14.4, materials.xiangmenAmberLit, 0, 10.12, 0);
  GLOW.push(dgUpper);
  for (let z = -7.2; z <= 7.2; z += 0.85) {
    addBox(tower, 10.6, 0.09, 0.11, materials.xiangmenAmberLit, 0, 10.28, z);
  }

  // UPPER SOARING CONCAVE XIESHAN ROOF (真·曲面歇山大屋顶 + 优雅高挑翼角起翘!)
  const upperRoofGeo = createSweepingSuzhouRoofGeo(12.4, 17.8, 4.15, 8.8, 1.65);
  const upperRoof = new THREE.Mesh(upperRoofGeo, materials.daiTile);
  upperRoof.position.y = 10.18;
  upperRoof.castShadow = true;
  upperRoof.receiveShadow = true;
  tower.add(upperRoof);

  // Main ridge (正脊) + golden-lit ridge highlight + sculpted dragon-tail finials (鸱吻)!
  const ridgeY = 10.18 + 4.15;
  addBox(tower, 0.46, 0.48, 9.0, materials.daiTilePlain, 0, ridgeY + 0.18, 0);
  const ridgeGlow = addBox(tower, 0.18, 0.14, 8.6, materials.amberGlow, 0, ridgeY + 0.44, 0);
  GLOW.push(ridgeGlow);
  NOINK.push(ridgeGlow);
  for (const sz of [-1, 1]) {
    addBox(tower, 0.36, 1.05, 0.56, materials.xiangmenAmberLit, 0, ridgeY + 0.56, sz * 4.45);
    addBox(tower, 0.24, 0.42, 0.38, materials.amberGlow, 0, ridgeY + 1.15, sz * 4.58);
  }

  // =========================================================================
  // 3. NORTH CITY WALL (way/502015159 ~240 m) & SOUTH WALL WITH WATER GATE (水门)
  // =========================================================================
  const northWallLen = 238.0;
  const northWallDepth = 11.2;
  addBox(gateFrame, northWallDepth, 8.8, northWallLen, materials.cityBrick, -0.3, 4.4, -bastionSpan * 0.5 - northWallLen * 0.5);
  addBox(gateFrame, northWallDepth + 0.35, 1.28, northWallLen, materials.cityPlinth, -0.3, 0.64, -bastionSpan * 0.5 - northWallLen * 0.5);
  addBox(gateFrame, 0.54, 0.82, northWallLen, materials.cityBrick, northWallDepth * 0.5 - 0.6, 9.2, -bastionSpan * 0.5 - northWallLen * 0.5);
  for (let z = -bastionSpan * 0.5 - 2; z >= -bastionSpan * 0.5 - northWallLen + 2; z -= 3.2) {
    addBox(gateFrame, 0.56, 0.65, 1.55, materials.cityBrick, northWallDepth * 0.5 - 0.6, 9.9, z);
  }
  const moatUplightN = addBox(gateFrame, 0.22, 0.46, northWallLen - 4, materials.amberGlow, northWallDepth * 0.5 - 0.12, 1.32, -bastionSpan * 0.5 - northWallLen * 0.5);
  GLOW.push(moatUplightN);
  NOINK.push(moatUplightN);

  // South wall with iconic semicircular WATER GATE (水门, rotated -PI/2 so it extends cleanly SOUTH Z = +10.7..+52.7!)
  const southSpan = 42.0;
  const waterArchHalfW = 4.2;
  const southShape = new THREE.Shape();
  southShape.moveTo(0, 0);
  southShape.lineTo(0, 8.8);
  southShape.lineTo(southSpan, 8.8);
  southShape.lineTo(southSpan, 0);
  southShape.lineTo(18 + waterArchHalfW, 0);
  southShape.lineTo(18 + waterArchHalfW, 2.2);
  southShape.absarc(18, 2.2, waterArchHalfW, 0, Math.PI, false);
  southShape.lineTo(18 - waterArchHalfW, 0);
  southShape.closePath();

  const southGeo = new THREE.ExtrudeGeometry(southShape, { depth: 11.4, bevelEnabled: false, curveSegments: 28 });
  const sUv = southGeo.attributes.uv;
  const sPos = southGeo.attributes.position;
  for (let i = 0; i < sUv.count; i++) {
    sUv.setXY(i, (sPos.getX(i) + sPos.getZ(i)) / 4.8, sPos.getY(i) / 4.8);
  }
  southGeo.rotateY(-Math.PI / 2);
  southGeo.translate(5.7, 0, bastionSpan * 0.5);
  const southMesh = new THREE.Mesh(southGeo, materials.cityBrick);
  southMesh.castShadow = true;
  southMesh.receiveShadow = true;
  gateFrame.add(southMesh);
  for (let z = bastionSpan * 0.5 + 2; z <= bastionSpan * 0.5 + southSpan - 2; z += 3.0) {
    addBox(gateFrame, 0.54, 0.65, 1.5, materials.cityBrick, 5.4, 9.2, z);
  }

  // =========================================================================
  // 4. OUTER MOAT PROMENADE, WHITE MARBLE BALUSTRADE, CLASSICAL LAMPS & SCULPTED TREES
  // =========================================================================
  addBox(gateFrame, 9.2, 0.85, 290, materials.stoneLight, wallDepth * 0.5 + 4.5, 0.14, -100);
  // Open white marble waterfront balustrade along Outer Moat (X1.png & X4.jpg!)
  addBox(gateFrame, 0.24, 0.14, 290, materials.marbleWhite, wallDepth * 0.5 + 8.8, 1.15, -100);
  for (let z = -220; z <= 60; z += 4.5) {
    if (Math.abs(z) < 4.5) continue;
    addBox(gateFrame, 0.22, 0.82, 0.22, materials.marbleWhite, wallDepth * 0.5 + 8.8, 0.78, z);
  }
  for (let z = -220; z <= 55; z += 18) {
    if (Math.abs(z) < 5.5) continue;
    addBox(gateFrame, 0.16, 2.7, 0.16, materials.cityBrickDark, wallDepth * 0.5 + 7.4, 1.85, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.32), materials.lanternGlow);
    lamp.position.set(wallDepth * 0.5 + 7.4, 3.35, z);
    gateFrame.add(lamp);
    GLOW.push(lamp);
    NOINK.push(lamp);
  }

  // East bank of Outer Moat: stone promenade + graceful multi-branched Suzhou willows & camphor trees (NO floating balls!)
  addBox(gateFrame, 9.0, 0.95, 260, materials.stoneLight, 74, 0.18, -30);
  addBox(gateFrame, 0.22, 0.14, 260, materials.marbleWhite, 69.8, 1.12, -30);
  for (let z = -140; z <= 80; z += 22) {
    if (Math.abs(z) < 10) continue; // keep land-gate exit sightline completely open & balanced!
    const treeX = 77 + (Math.abs(z) % 7) * 0.6;
    const tg = new THREE.Group();
    tg.position.set(treeX, 0.65, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 3.6, 8), materials.darkWood);
    trunk.position.y = 1.8;
    trunk.rotation.z = 0.08;
    tg.add(trunk);
    // Layered faceted ink-wash foliage + drooping willow tendrils
    const clusters = [
      [0, 4.8, 0, 2.6], [-1.9, 4.1, 1.3, 2.0], [1.7, 4.3, -1.4, 2.1], [0.4, 5.9, 0.6, 1.7], [-0.8, 5.4, -1.1, 1.8],
    ];
    clusters.forEach(([ox, oy, oz, r], ci) => {
      const pf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        (ci + Math.abs(z)) % 2 === 0 ? materials.willowLeafLight : materials.willowLeaf
      );
      pf.scale.set(1.22, 0.72, 1.18);
      pf.position.set(ox, oy, oz);
      tg.add(pf);
    });
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2;
      const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.012, 2.2, 4), materials.willowTendril);
      fr.position.set(Math.cos(a) * 2.1, 3.1, Math.sin(a) * 2.1);
      tg.add(fr);
    }
    gateFrame.add(tg);

    if (z % 44 === 0) {
      addBox(gateFrame, 0.16, 2.8, 0.16, materials.cityBrickDark, 71, 1.9, z);
      const eLamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), materials.lanternGlow);
      eLamp.position.set(71, 3.45, z);
      gateFrame.add(eLamp);
      GLOW.push(eLamp);
      NOINK.push(eLamp);
    }
  }

  // =========================================================================
  // 5. INNER PLAZA & CANGJIE PAVILIONS (仓街, curved Dai-tile pitched pavilions framing Xiangmen!)
  // =========================================================================
  addBox(gateFrame, 56, 0.14, 50, materials.stoneLight, -34, 0.04, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const px = -22 - i * 19;
      const pz = side * 26.8;
      addBox(gateFrame, 15.2, 5.8, 10.6, materials.whiteWallPlain, px, 2.9, pz);
      addBox(gateFrame, 15.6, 0.24, 11.0, materials.darkWood, px, 5.75, pz);
      const shopGlow = addBox(gateFrame, 12.8, 2.8, 0.2, materials.latticeLit, px, 1.65, pz - side * 5.35);
      GLOW.push(shopGlow);
      const pavRoofGeo = createSweepingSuzhouRoofGeo(17.4, 12.8, 2.45, 9.0, 0.62);
      const pavRoof = new THREE.Mesh(pavRoofGeo, materials.daiTile);
      pavRoof.position.set(px, 5.82, pz);
      pavRoof.rotation.y = Math.PI / 2;
      pavRoof.castShadow = true;
      gateFrame.add(pavRoof);
    }
  }

  COLLIDERS.push({
    id: "xiangmen_portal_frame",
    type: "xiangmen_tunnel",
    portal: XIANGMEN_PORTAL,
    wallTopY: wallH,
    towerTopY: wallH + 14.8,
  });

  return group;
}
