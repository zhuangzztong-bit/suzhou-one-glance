import { lonLatToWorldXZ } from "./projection.js";

// Key OSM IDs handled by dedicated hero models (excluded from generic extruded buildings)
export const HERO_BUILDING_IDS = new Set([
  "way/502015156", // 相门城楼
  "way/502015159", // 相门北段城墙
  "way/502015157", // 相门南侧附属城墙段
  "way/933819302", // 东方之门总轮廓
  "way/933819303", // 东方之门连拱
  "way/933819304", // 东方之门北塔
  "way/933819305", // 东方之门南塔
]);

export function parseHeightMeters(props, district) {
  if (props.height) {
    const m = String(props.height).match(/([\d.]+)/);
    if (m) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val > 1 && val < 600) {
        return { height: val, source: "osm:height" };
      }
    }
  }
  if (props["building:levels"]) {
    const lv = parseFloat(props["building:levels"]);
    if (Number.isFinite(lv) && lv > 0 && lv < 150) {
      const floorH = district === "historic" ? 3.2 : 3.6;
      return { height: Math.max(3.4, lv * floorH), source: "osm:levels" };
    }
  }
  // Deterministic height estimation by district and footprint hash
  const idNum = Number(props.osmId || 1);
  const h = ((idNum * 2654435761) >>> 0) / 4294967296;
  if (district === "pingjiang") {
    return { height: 5.4 + h * 2.8, source: "est:pingjiang-2F" };
  }
  if (district === "historic") {
    return { height: 6.0 + h * 5.5, source: "est:oldtown" };
  }
  if (district === "cbd") {
    const btype = props.building || "";
    if (btype === "commercial" || btype === "office" || btype === "hotel") {
      return { height: 28 + h * 72, source: "est:cbd-tower" };
    }
    if (btype === "retail") {
      return { height: 14 + h * 12, source: "est:cbd-podium" };
    }
    return { height: 16 + h * 34, source: "est:cbd-mid" };
  }
  // Mid-corridor between Xiangmen moat and Jinji Lake West
  return { height: 14 + h * 34, source: "est:corridor" };
}

export function classifyDistrict(cx, cz) {
  // Pingjiang Historic District (west of X, north of Ganjiang Rd)
  if (cx < 60 && cz < -260 && cx > -900 && cz > -950) return "pingjiang";
  // Old Town inside the moat (west of outer moat ~X=175)
  if (cx < 175) return "historic";
  // Jinji Lake West CBD (around Gate of the Orient X ~ 3100..4100)
  if (cx > 2800 && cx < 4200) return "cbd";
  // East bank skyline (beyond Jinji Lake)
  if (cx >= 4200) return "eastbank";
  return "corridor";
}

function projectRing(ring) {
  const pts = [];
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = lonLatToWorldXZ(ring[i][0], ring[i][1]);
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      if (Math.hypot(x - prev[0], z - prev[1]) < 0.05) continue;
    }
    pts.push([x, z]);
  }
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) {
      pts.pop();
    }
  }
  return pts;
}

function ringCentroidAndBox(ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let sx = 0, sz = 0;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    sx += x;
    sz += z;
  }
  const n = ring.length || 1;
  return { cx: sx / n, cz: sz / n, minX, maxX, minZ, maxZ };
}

function ringSignedArea(ring) {
  let area = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % n];
    area += x1 * z2 - x2 * z1;
  }
  return area * 0.5;
}

export function parseOsmCorridor(geojson) {
  const buildings = [];
  const waters = [];
  const waterways = [];
  const roads = [];
  const landmarks = {};

  for (const feat of geojson.features) {
    const id = feat.id;
    const props = feat.properties || {};
    const geom = feat.geometry;
    if (!geom) continue;

    if (
      HERO_BUILDING_IDS.has(id) ||
      id === "way/441761566" ||
      id === "way/525823910" ||
      id === "way/441761562" ||
      id === "node/8034431020" ||
      id === "way/529003259" ||
      id === "way/536568422" ||
      id === "way/741784743" ||
      id === "relation/6819705" ||
      id === "node/7831309035"
    ) {
      landmarks[id] = feat;
    }

    if (geom.type === "MultiPolygon") {
      const isWater =
        props.natural === "water" ||
        props.water !== undefined ||
        props.waterway !== undefined;
      const isBuilding =
        (props.building !== undefined || props["building:part"] !== undefined) &&
        !isWater;

      if (isWater) {
        const polygons = [];
        for (const poly of geom.coordinates) {
          const outer = projectRing(poly[0]);
          if (outer.length < 3) continue;
          const holes = [];
          for (let h = 1; h < poly.length; h++) {
            const hr = projectRing(poly[h]);
            if (hr.length >= 3) holes.push(hr);
          }
          const bbox = ringCentroidAndBox(outer);
          polygons.push({ outer, holes, bbox });
        }
        if (polygons.length) {
          waters.push({ id, props, polygons });
        }
      } else if (isBuilding && !HERO_BUILDING_IDS.has(id)) {
        for (const poly of geom.coordinates) {
          const outer = projectRing(poly[0]);
          if (outer.length < 3) continue;
          const area = Math.abs(ringSignedArea(outer));
          if (area < 6.0) continue; // drop tiny artifacts
          const bbox = ringCentroidAndBox(outer);
          const district = classifyDistrict(bbox.cx, bbox.cz);
          let { height, source } = parseHeightMeters(props, district);
          // Cap unannotated waterfront park pavilions / low podiums along Jinji Lake west shore (X > 3880, near G)
          if (district === "cbd" && bbox.cx > 3870 && bbox.cx < 4250 && source.startsWith("est:")) {
            height = Math.min(height, 14.0);
            source = "est:waterfront-low";
          }
          const minHeight = props.min_height ? parseFloat(props.min_height) || 0 : 0;
          buildings.push({
            id,
            props,
            outer,
            bbox,
            area,
            district,
            height,
            minHeight,
            heightSource: source,
          });
        }
      }
    } else if (geom.type === "LineString") {
      const pts = [];
      for (const c of geom.coordinates) {
        pts.push(lonLatToWorldXZ(c[0], c[1]));
      }
      if (pts.length < 2) continue;
      if (props.waterway) {
        waterways.push({ id, props, pts });
      } else if (props.highway) {
        roads.push({ id, props, pts });
      }
    }
  }

  return {
    buildings,
    waters,
    waterways,
    roads,
    landmarks,
    totalFeatures: geojson.features.length,
  };
}
