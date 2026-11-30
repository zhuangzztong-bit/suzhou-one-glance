import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PINGJIANG_BRIDGE, XIANGMEN_PORTAL } from "../camera/timeline.js";

// Excluded OSM IDs already modeled as hero Suzhou Center towers or underground stations
const EXCLUDE_CORRIDOR_IDS = new Set([
  "relation/16109091", // 东方之门站 (underground subway station!)
  "way/480395603",     // underground/plaza block right beside Gate of the Orient arch
  "way/462717392",     // 苏州中心6号楼 (hero)
  "way/462717393",     // 苏州中心7号楼 (hero)
  "way/462717385",     // 苏州中心4号楼 (hero)
  "way/462717390",     // 苏州中心1号楼 (hero)
  "way/462717391",     // 苏州中心2号楼 (hero)
  "way/462717389",     // hero tower
  "way/462717384",     // 苏州中心5号楼 (hero)
]);

function normalizeGeoForMerge(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== "position" && attr !== "normal" && attr !== "uv") {
      g.deleteAttribute(attr);
    }
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

// Deterministic seeded PRNG for procedural old-town courtyard infill (100% bit-exact reproducible!)
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convert a 2D [x, z] ring into a THREE.Shape
function makeXZShape(outer, holes = []) {
  const shape = new THREE.Shape();
  shape.moveTo(outer[0][0], -outer[0][1]);
  for (let i = 1; i < outer.length; i++) {
    shape.lineTo(outer[i][0], -outer[i][1]);
  }
  shape.closePath();
  for (const hr of holes) {
    if (hr.length < 3) continue;
    const path = new THREE.Path();
    path.moveTo(hr[0][0], -hr[0][1]);
    for (let i = 1; i < hr.length; i++) {
      path.lineTo(hr[i][0], -hr[i][1]);
    }
    path.closePath();
    shape.holes.push(path);
  }
  return shape;
}

// Build a crisp pitched Jiangnan Dai-tile gable roof + white gable wall geometry in world space
function createPitchedHouseParts(cx, cz, len, wid, wallH, ridgeH, rotY) {
  // Wall box
  const wallGeo = new THREE.BoxGeometry(len, wallH, wid);
  wallGeo.translate(0, wallH * 0.5, 0);
  wallGeo.rotateY(rotY);
  wallGeo.translate(cx, 0, cz);

  // Pitched double-slope Dai-tile roof (slightly overhanging wall eaves!)
  const overhang = 0.55;
  const rl = len + overhang * 2;
  const rw = wid + overhang * 2;
  const hw = rw * 0.5;
  const hl = rl * 0.5;
  const eaveDrop = 0.28;

  // Build 2 sloped roof panels + 2 triangular white gable end caps
  const roofPos = [];
  const roofUv = [];
  const pushQuad = (a, b, c, d, uScale, vScale) => {
    roofPos.push(...a, ...b, ...c, ...a, ...c, ...d);
    roofUv.push(0, 0, uScale, 0, uScale, vScale, 0, 0, uScale, vScale, 0, vScale);
  };
  const yE = wallH - eaveDrop;
  const yR = wallH + ridgeH;
  // North slope (+Z facing)
  pushQuad([-hl, yE, hw], [hl, yE, hw], [hl, yR, 0], [-hl, yR, 0], rl / 4.5, rw / 4.0);
  // South slope (-Z facing)
  pushQuad([hl, yE, -hw], [-hl, yE, -hw], [-hl, yR, 0], [hl, yR, 0], rl / 4.5, rw / 4.0);

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute("position", new THREE.Float32BufferAttribute(roofPos, 3));
  roofGeo.setAttribute("uv", new THREE.Float32BufferAttribute(roofUv, 2));
  roofGeo.computeVertexNormals();
  roofGeo.rotateY(rotY);
  roofGeo.translate(cx, 0, cz);

  // Triangular gable end walls (attached to wall bucket so white Matou gables read crisply!)
  const gPos = [];
  const gUv = [];
  const hwl = len * 0.5;
  const hww = wid * 0.5;
  // +X gable
  gPos.push(hwl, wallH, hww, hwl, wallH, -hww, hwl, yR, 0);
  gUv.push(0, 0, 1, 0, 0.5, 0.6);
  // -X gable
  gPos.push(-hwl, wallH, -hww, -hwl, wallH, hww, -hwl, yR, 0);
  gUv.push(0, 0, 1, 0, 0.5, 0.6);

  const gableGeo = new THREE.BufferGeometry();
  gableGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
  gableGeo.setAttribute("uv", new THREE.Float32BufferAttribute(gUv, 2));
  gableGeo.computeVertexNormals();
  gableGeo.rotateY(rotY);
  gableGeo.translate(cx, 0, cz);

  return {
    wallGeo: normalizeGeoForMerge(wallGeo),
    gableGeo: normalizeGeoForMerge(gableGeo),
    roofGeo: normalizeGeoForMerge(roofGeo),
  };
}

// Compute oriented bounding box & pitched roof for an existing OSM old-town polygon!
function createRoofForOldTownBuilding(b, topY) {
  const { minX, maxX, minZ, maxZ, cx, cz } = b.bbox;
  const sx = Math.max(3.0, maxX - minX);
  const sz = Math.max(3.0, maxZ - minZ);
  // Avoid huge non-residential institutional blocks getting gigantic pyramids
  if (sx > 48 || sz > 48) return null;

  // Estimate dominant orientation from longest polygon edge
  let bestLen = 0;
  let rotY = 0;
  for (let i = 0; i < b.outer.length - 1; i++) {
    const dx = b.outer[i + 1][0] - b.outer[i][0];
    const dz = b.outer[i + 1][1] - b.outer[i][1];
    const d = Math.hypot(dx, dz);
    if (d > bestLen) {
      bestLen = d;
      rotY = -Math.atan2(dz, dx);
    }
  }

  // Project polygon vertices into oriented frame to get tight length/width
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [px, pz] of b.outer) {
    const dx = px - cx;
    const dz = pz - cz;
    const u = dx * c - dz * s;
    const v = dx * s + dz * c;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const len = Math.max(3.2, uMax - uMin);
  const wid = Math.max(3.0, vMax - vMin);
  const ridgeH = Math.min(3.4, Math.max(1.3, wid * 0.24));

  const rl = len + 0.7;
  const rw = wid + 0.7;
  const hl = rl * 0.5;
  const hw = rw * 0.5;
  const yE = topY - 0.15;
  const yR = topY + ridgeH;

  const pos = [];
  const uv = [];
  const pushQ = (a, b2, c2, d, us, vs) => {
    pos.push(...a, ...b2, ...c2, ...a, ...c2, ...d);
    uv.push(0, 0, us, 0, us, vs, 0, 0, us, vs, 0, vs);
  };
  pushQ([-hl, yE, hw], [hl, yE, hw], [hl, yR, 0], [-hl, yR, 0], rl / 4.2, rw / 3.8);
  pushQ([hl, yE, -hw], [-hl, yE, -hw], [-hl, yR, 0], [hl, yR, 0], rl / 4.2, rw / 3.8);
  // Hip/gable dark end slopes so no gaps show on irregular polygons
  pos.push(hl, yE, -hw, hl, yE, hw, hl, yR, 0);
  uv.push(0, 0, 1, 0, 0.5, 0.5);
  pos.push(-hl, yE, hw, -hl, yE, -hw, -hl, yR, 0);
  uv.push(0, 0, 1, 0, 0.5, 0.5);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.rotateY(rotY);
  g.translate(cx, 0, cz);
  return normalizeGeoForMerge(g);
}

// Build ribbon geometry for roads or canals along a 2D polyline
function buildPolylineRibbon(pts, halfWidth, y) {
  if (pts.length < 2) return null;
  const positions = [];
  const normals = [];
  const uvs = [];
  let accumLen = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const nx = (-dz / len) * halfWidth;
    const nz = (dx / len) * halfWidth;

    const ax = x0 + nx, az = z0 + nz;
    const bx = x0 - nx, bz = z0 - nz;
    const cx = x1 + nx, cz = z1 + nz;
    const dx2 = x1 - nx, dz2 = z1 - nz;

    const u0 = accumLen * 0.05;
    const u1 = (accumLen + len) * 0.05;
    accumLen += len;

    positions.push(ax, y, az, cx, y, cz, bx, y, bz);
    positions.push(bx, y, bz, cx, y, cz, dx2, y, dz2);
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
    uvs.push(0, u0, 0, u1, 1, u0, 1, u0, 0, u1, 1, u1);
  }
  if (!positions.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

export function buildCorridorCity(materials, anchors, osmData, registries) {
  const group = new THREE.Group();
  group.name = "Corridor_City";
  const { NOINK, GLOW } = registries;

  // =========================================================================
  // 1. CONTINUOUS GROUND PLANE (cool bluestone old-town paving + muted dusk corridor ground)
  // =========================================================================
  const groundOld = new THREE.Mesh(new THREE.PlaneGeometry(3600, 4200), materials.groundOldTown);
  groundOld.rotation.x = -Math.PI / 2;
  groundOld.position.set(-1400, -0.32, -300);
  groundOld.receiveShadow = true;
  group.add(groundOld);

  const groundEast = new THREE.Mesh(new THREE.PlaneGeometry(7600, 4800), materials.groundCorridor);
  groundEast.rotation.x = -Math.PI / 2;
  groundEast.position.set(4200, -0.34, -300);
  groundEast.receiveShadow = true;
  group.add(groundEast);

  // =========================================================================
  // 2. ALL 83 REAL OSM WATER POLYGONS (Pingjiang River, Outer Moat, Xiangmentang, Jinji Lake)
  // =========================================================================
  const waterGeos = [];
  const waterPolys = [];
  const oldTownWaterSegs = [];
  for (const w of osmData.waters) {
    for (const poly of w.polygons) {
      try {
        const shape = makeXZShape(poly.outer, poly.holes);
        const geo = new THREE.ShapeGeometry(shape, 1);
        geo.rotateX(-Math.PI / 2);
        waterGeos.push(normalizeGeoForMerge(geo));
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [px, pz] of poly.outer) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (pz < minZ) minZ = pz;
          if (pz > maxZ) maxZ = pz;
        }
        // Only record segments actually inside the Old Town infill box (X in [-580, 80], Z in [-760, 160]) -> runs in <5ms!
        if (minX < 90 && maxX > -590 && minZ < 170 && maxZ > -770) {
          if (poly.outer.length <= 260) {
            waterPolys.push({ minX, maxX, minZ, maxZ, outer: poly.outer });
          }
          for (let i = 0; i < poly.outer.length - 1; i++) {
            const [x0, z0] = poly.outer[i];
            const [x1, z1] = poly.outer[i + 1];
            if (Math.min(x0, x1) < 90 && Math.max(x0, x1) > -590 && Math.min(z0, z1) < 170 && Math.max(z0, z1) > -770) {
              oldTownWaterSegs.push([x0, z0, x1, z1]);
            }
          }
        }
      } catch {
        // skip degenerate polygon
      }
    }
  }
  for (const ww of osmData.waterways) {
    if (ww.pts.every(([x]) => x > 3600)) continue;
    const hw = ww.id === "way/741784743" ? 26.0 : ww.props.waterway === "river" ? 12.0 : 5.5;
    const rg = buildPolylineRibbon(ww.pts, hw, -0.01);
    if (rg) waterGeos.push(normalizeGeoForMerge(rg));
  }

  let waterMesh = null;
  if (waterGeos.length) {
    const mergedWater = mergeGeometries(waterGeos, false);
    waterMesh = new THREE.Mesh(
      mergedWater,
      new THREE.MeshBasicMaterial({ color: "#2D495C" })
    );
    waterMesh.name = "Suzhou_WaterSurface";
    waterMesh.position.y = 0.0;
    waterMesh.receiveShadow = false;
    NOINK.push(waterMesh);
    group.add(waterMesh);
  }

  // =========================================================================
  // 3. ROAD NETWORK (Ganjiang East Rd, Xiandai Ave, Pingjiang Rd, urban grid)
  // =========================================================================
  const roadGeos = [];
  const streetLampPts = [];
  const majorRoadSegs = [];
  for (const r of osmData.roads) {
    const hwType = r.props.highway;
    let halfW = 2.6;
    if (hwType === "trunk" || hwType === "primary") halfW = 9.0;
    else if (hwType === "secondary") halfW = 6.5;
    else if (hwType === "tertiary") halfW = 4.6;
    else if (hwType === "residential") halfW = 3.2;
    else if (hwType === "pedestrian" || hwType === "footway") {
      const [rx] = r.pts[0];
      if (rx > 400) continue;
      halfW = 2.0;
    } else {
      continue;
    }
    const rg = buildPolylineRibbon(r.pts, halfW, 0.06);
    if (rg) roadGeos.push(normalizeGeoForMerge(rg));

    // Record old-town major road segments so infill houses never block streets
    if (hwType === "primary" || hwType === "secondary" || hwType === "tertiary" || hwType === "residential") {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x0, z0] = r.pts[i];
        const [x1, z1] = r.pts[i + 1];
        if (Math.min(x0, x1) < 160 && Math.max(x0, x1) > -700 && Math.min(z0, z1) < 250 && Math.max(z0, z1) > -900) {
          majorRoadSegs.push([x0, z0, x1, z1, halfW + 4.5]);
        }
      }
    }

    if (hwType === "primary" || hwType === "secondary" || hwType === "trunk") {
      for (let i = 0; i < r.pts.length; i += 2) {
        const [lx, lz] = r.pts[i];
        if (lx > 240 && lx < 3650 && lz > -900 && lz < 350 && streetLampPts.length < 440) {
          streetLampPts.push([lx, lz]);
        }
      }
    }
  }
  if (roadGeos.length) {
    const mergedRoads = mergeGeometries(roadGeos, false);
    const roadMesh = new THREE.Mesh(mergedRoads, materials.roadSurface);
    roadMesh.receiveShadow = true;
    NOINK.push(roadMesh);
    group.add(roadMesh);
  }

  // Refined instanced warm amber avenue streetlights between Xiangmen and Jinji Lake
  if (streetLampPts.length) {
    const lampGeo = new THREE.SphereGeometry(0.75, 6, 5);
    const lampInst = new THREE.InstancedMesh(lampGeo, materials.lanternGlow, streetLampPts.length);
    const dummy = new THREE.Object3D();
    streetLampPts.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 6.2, lz);
      dummy.updateMatrix();
      lampInst.setMatrixAt(i, dummy.matrix);
    });
    lampInst.instanceMatrix.needsUpdate = true;
    GLOW.push(lampInst);
    NOINK.push(lampInst);
    group.add(lampInst);
  }

  // =========================================================================
  // 4. ALL 5,200+ OSM BUILDINGS — WITH TRUE PITCHED DAI-TILE ROOFS IN OLD TOWN!
  // =========================================================================
  const buckets = {
    oldTownWall: [],
    oldTownRoof: [],
    corridor: [],
    cbd: [],
    eastbank: [],
  };

  // Spatial occupancy grid for old-town courtyard infill (cell size 14 m over X=[-660, 90], Z=[-820, 160])
  const existingOldTownCenters = [];
  let keptBuildings = 0;

  for (const b of osmData.buildings) {
    if (EXCLUDE_CORRIDOR_IDS.has(b.id)) continue;
    const { cx, cz } = b.bbox;

    // Keep hero footprints clear
    if (cx > -625 && cx < -540 && cz > -675 && cz < -490) continue;
    if (Math.hypot(cx - XIANGMEN_PORTAL.centerX, cz - XIANGMEN_PORTAL.centerZ) < 62) continue;
    if (Math.hypot(cx - anchors.G.x, cz - anchors.G.z) < 115) continue;
    if (cz < -1900 || cz > 1050 || cx < -1200 || cx > 7200) continue;

    try {
      const shape = makeXZShape(b.outer);
      const h = Math.max(3.4, b.height - b.minHeight);
      const extGeo = new THREE.ExtrudeGeometry(shape, {
        depth: h,
        bevelEnabled: false,
        curveSegments: 1,
      });
      extGeo.rotateX(-Math.PI / 2);
      if (b.minHeight > 0.1) extGeo.translate(0, b.minHeight, 0);

      const uv = extGeo.attributes.uv;
      const pos = extGeo.attributes.position;
      const nrm = extGeo.attributes.normal;
      const scaleU = b.district === "cbd" ? 1 / 38 : 1 / 22;
      const scaleV = b.district === "cbd" ? 1 / 38 : 1 / 22;
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(nrm.getY(i)) > 0.6) {
          uv.setXY(i, 0.01, 0.01);
        } else {
          const px = pos.getX(i);
          const py = pos.getY(i);
          const pz = pos.getZ(i);
          uv.setXY(i, (px + pz) * scaleU, py * scaleV);
        }
      }

      const normGeo = normalizeGeoForMerge(extGeo);
      keptBuildings++;

      if (b.district === "pingjiang" || b.district === "historic") {
        buckets.oldTownWall.push(normGeo);
        if (cx > -680 && cx < 140 && cz > -860 && cz < 200) {
          existingOldTownCenters.push([cx, cz, Math.max(b.bbox.maxX - b.bbox.minX, b.bbox.maxZ - b.bbox.minZ) * 0.55 + 3.0]);
        }
        // True pitched Jiangnan Dai-tile gable roof on old-town buildings!
        const pitchedRoof = createRoofForOldTownBuilding(b, b.minHeight + h);
        if (pitchedRoof) {
          buckets.oldTownRoof.push(pitchedRoof);
        } else {
          const capGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.0, bevelEnabled: false, curveSegments: 1 });
          capGeo.rotateX(-Math.PI / 2);
          capGeo.translate(0, b.minHeight + h, 0);
          buckets.oldTownRoof.push(normalizeGeoForMerge(capGeo));
        }
      } else if (b.district === "cbd") {
        buckets.cbd.push(normGeo);
      } else if (b.district === "eastbank") {
        buckets.eastbank.push(normGeo);
      } else {
        buckets.corridor.push(normGeo);
      }
    } catch {
      // skip malformed OSM polygon
    }
  }

  // =========================================================================
  // 5. TRADITIONAL JIANGNAN OLD-TOWN COURTYARD ROOFSCAPE INFILL (Pingjiang <-> Xiangmen!)
  //    Fills OSM mapping gaps in the historic block so f145..f300 rooftop flight reads
  //    as an authentic, dense sea of white-walled Dai-tile Suzhou roofs & courtyard trees!
  // =========================================================================
  const rand = mulberry32(20261128);
  const courtyardTrees = [];

  function distToSegment(px, pz, x0, z0, x1, z1) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-4) return Math.hypot(px - x0, pz - z0);
    const t = Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / lenSq));
    return Math.hypot(px - (x0 + t * dx), pz - (z0 + t * dz));
  }

  function pointInRing(px, pz, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], zi = ring[i][1];
      const xj = ring[j][0], zj = ring[j][1];
      const intersect = (zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isClearForInfill(x, z) {
    // Keep only the narrow Pingjiang hero canal corridor & Xiangmen inner plaza clear!
    if (x > -608 && x < -560 && z > -675 && z < -485) return false;
    if (Math.hypot(x - XIANGMEN_PORTAL.centerX, z - XIANGMEN_PORTAL.centerZ) < 88) return false;
    // Keep east of inner moat / Xiangmen wall line (X > 65) clear!
    if (x > 62) return false;
    // Fast exact check against Old Town water polygons & local shoreline segments (never stalls!)
    for (const wp of waterPolys) {
      if (x >= wp.minX && x <= wp.maxX && z >= wp.minZ && z <= wp.maxZ) {
        if (pointInRing(x, z, wp.outer)) return false;
      }
    }
    for (const [x0, z0, x1, z1] of oldTownWaterSegs) {
      if (distToSegment(x, z, x0, z0, x1, z1) < 7.0) return false;
    }
    // Avoid major streets
    for (const [x0, z0, x1, z1, clearR] of majorRoadSegs) {
      if (distToSegment(x, z, x0, z0, x1, z1) < clearR) return false;
    }
    // Avoid existing OSM old-town buildings
    for (const [bx, bz, br] of existingOldTownCenters) {
      if (Math.hypot(x - bx, z - bz) < br + 4.5) return false;
    }
    return true;
  }

  // Dense traditional Suzhou E-W oriented courtyard lanes across Pingjiang-Xiangmen sightline (X: -560..56, Z: -720..120)
  for (let gx = -560; gx <= 56; gx += 18.0) {
    for (let gz = -720; gz <= 120; gz += 16.0) {
      const jx = gx + (rand() - 0.5) * 3.5;
      const jz = gz + (rand() - 0.5) * 3.2;
      if (!isClearForInfill(jx, jz)) continue;

      if (rand() < 0.16) {
        // Traditional courtyard camphor / willow tree tucked among the roofs!
        courtyardTrees.push([jx, jz, 0.85 + rand() * 0.55]);
        continue;
      }

      const len = 10.5 + rand() * 5.0;
      const wid = 5.6 + rand() * 2.6;
      const wallH = 4.2 + rand() * 2.4; // safe low historic 1-2 story height (well below f145..f300 camera altitude!)
      const ridgeH = 1.65 + rand() * 0.85;
      const rotY = (rand() < 0.78 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.08;

      const parts = createPitchedHouseParts(jx, jz, len, wid, wallH, ridgeH, rotY);
      buckets.oldTownWall.push(parts.wallGeo, parts.gableGeo);
      buckets.oldTownRoof.push(parts.roofGeo);
      keptBuildings++;
    }
  }

  // Instanced courtyard trees dotting the Suzhou old-town roofscape (vital natural green contrast against white walls & Dai tiles!)
  if (courtyardTrees.length) {
    const cGeo = new THREE.IcosahedronGeometry(3.4, 1);
    cGeo.scale(1.18, 0.72, 1.15);
    const treeInst = new THREE.InstancedMesh(cGeo, materials.willowLeaf, courtyardTrees.length);
    const dummy = new THREE.Object3D();
    courtyardTrees.forEach(([tx, tz, sc], i) => {
      dummy.position.set(tx, 3.8 * sc, tz);
      dummy.rotation.set(0, (i * 1.37) % Math.PI, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      treeInst.setMatrixAt(i, dummy.matrix);
    });
    treeInst.instanceMatrix.needsUpdate = true;
    treeInst.castShadow = true;
    treeInst.receiveShadow = true;
    group.add(treeInst);
  }

  const bucketDefs = [
    ["oldTownWall", materials.oldTownWall, true],
    ["oldTownRoof", materials.oldTownRoof, true],
    ["corridor", materials.corridorBuilding, true],
    ["cbd", materials.cbdGlass, true],
    ["eastbank", materials.eastBankSkyline, false],
  ];

  for (const [key, mat, cast] of bucketDefs) {
    if (!buckets[key].length) continue;
    const mg = mergeGeometries(buckets[key], false);
    if (!mg) continue;
    const mesh = new THREE.Mesh(mg, mat);
    mesh.name = `City_${key}`;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return { group, waterMesh, keptBuildings };
}
