import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function normalizeGeometry(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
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

/**
 * Merges all static THREE.Mesh children under `rootGroup` by (material, castShadow, receiveShadow, inGLOW, inNOINK),
 * preserving any subtree marked with `userData.dynamic = true` (such as animated boats).
 * Reduces thousands of architectural detail meshes into ~10-20 ultra-fast draw calls to prevent WDDM GPU TDR.
 */
export function mergeStaticGroupByMaterial(rootGroup, registries) {
  const { GLOW, NOINK } = registries;
  const glowSet = new Set(GLOW);
  const noinkSet = new Set(NOINK);

  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();

  const buckets = new Map();
  const toRemove = [];
  const matIds = new Map();
  let nextMatId = 1;

  const isDynamicBranch = (obj) => {
    let cur = obj;
    while (cur && cur !== rootGroup) {
      if (cur.userData && cur.userData.dynamic) return true;
      cur = cur.parent;
    }
    return false;
  };

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry || !obj.material) return;
    if (Array.isArray(obj.material)) return;
    if (isDynamicBranch(obj)) return;

    let mid = matIds.get(obj.material);
    if (!mid) {
      mid = nextMatId++;
      matIds.set(obj.material, mid);
    }
    const inGlow = glowSet.has(obj);
    const inNoink = noinkSet.has(obj);
    const key = `${mid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${inGlow ? 1 : 0}|${inNoink ? 1 : 0}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        inGlow,
        inNoink,
        geos: [],
      };
      buckets.set(key, bucket);
    }

    const g = normalizeGeometry(obj.geometry);
    const relMat = invRoot.clone().multiply(obj.matrixWorld);
    g.applyMatrix4(relMat);
    bucket.geos.push(g);
    toRemove.push(obj);
  });

  // Remove merged individual meshes from their parents and from GLOW/NOINK arrays
  const removedSet = new Set(toRemove);
  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
  }
  const filterInPlace = (arr) => {
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      if (!removedSet.has(arr[i])) arr[w++] = arr[i];
    }
    arr.length = w;
  };
  filterInPlace(GLOW);
  filterInPlace(NOINK);

  // Add merged meshes back directly under rootGroup
  let mergedCount = 0;
  for (const b of buckets.values()) {
    if (!b.geos.length) continue;
    const mergedGeo = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!mergedGeo) continue;
    const mesh = new THREE.Mesh(mergedGeo, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.name = `${rootGroup.name}_merged_${mergedCount++}`;
    rootGroup.add(mesh);
    if (b.inGlow) GLOW.push(mesh);
    if (b.inNoink) NOINK.push(mesh);
  }

  return { removedMeshes: toRemove.length, mergedMeshes: mergedCount };
}
