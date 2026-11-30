// Exact WGS84 -> EPSG:32651 (UTM Zone 51N) metric projection
// Origin fixed at [120.635, 31.314] per GEOGRAPHY.md
// World axes: X = East (E - E0), Y = Up (H - H0), Z = South (-(N - N0))

const A = 6378137.0;
const F = 1.0 / 298.257223563;
const E2 = F * (2.0 - F);
const EP2 = E2 / (1.0 - E2);
const K0 = 0.9996;
const LON0_RAD = (123.0 * Math.PI) / 180.0; // UTM Zone 51N central meridian

export function wgs84ToUtm51N(lonDeg, latDeg) {
  const lat = (latDeg * Math.PI) / 180.0;
  const lon = (lonDeg * Math.PI) / 180.0;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const tanLat = Math.tan(lat);

  const N = A / Math.sqrt(1.0 - E2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = EP2 * cosLat * cosLat;
  const A_term = cosLat * (lon - LON0_RAD);

  const e4 = E2 * E2;
  const e6 = e4 * E2;
  const M =
    A *
    ((1.0 - E2 / 4.0 - (3.0 * e4) / 64.0 - (5.0 * e6) / 256.0) * lat -
      ((3.0 * E2) / 8.0 + (3.0 * e4) / 32.0 + (45.0 * e6) / 1024.0) * Math.sin(2.0 * lat) +
      ((15.0 * e4) / 256.0 + (45.0 * e6) / 1024.0) * Math.sin(4.0 * lat) -
      ((35.0 * e6) / 3072.0) * Math.sin(6.0 * lat));

  const A2 = A_term * A_term;
  const A3 = A2 * A_term;
  const A4 = A2 * A2;
  const A5 = A4 * A_term;
  const A6 = A4 * A2;

  const easting =
    500000.0 +
    K0 *
      N *
      (A_term +
        ((1.0 - T + C) * A3) / 6.0 +
        ((5.0 - 18.0 * T + T * T + 72.0 * C - 58.0 * EP2) * A5) / 120.0);

  const northing =
    K0 *
    (M +
      N *
        tanLat *
        (A2 / 2.0 +
          ((5.0 - T + 9.0 * C + 4.0 * C * C) * A4) / 24.0 +
          ((61.0 - 58.0 * T + T * T + 600.0 * C - 330.0 * EP2) * A6) / 720.0));

  return [easting, northing];
}

export const ORIGIN_WGS84 = [120.635, 31.314];
export const [ORIGIN_E, ORIGIN_N] = wgs84ToUtm51N(ORIGIN_WGS84[0], ORIGIN_WGS84[1]);

export function lonLatToWorldXZ(lon, lat) {
  const [e, n] = wgs84ToUtm51N(lon, lat);
  return [e - ORIGIN_E, -(n - ORIGIN_N)];
}

export function enuOffsetToWorld(anchorWorld, enu, baseY = 0) {
  const [east, north, up] = enu;
  return [anchorWorld[0] + east, baseY + up, anchorWorld[2] - north];
}

export function projectAnchors(anchorsGeoJson) {
  const map = {};
  for (const feat of anchorsGeoJson.features) {
    const [lon, lat] = feat.geometry.coordinates;
    const [x, z] = lonLatToWorldXZ(lon, lat);
    map[feat.id] = {
      id: feat.id,
      lon,
      lat,
      x,
      y: 0,
      z,
      pos: [x, 0, z],
      properties: feat.properties,
    };
  }
  return map;
}
