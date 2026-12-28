/**
 * Shared pure-JS spatial math, attribute normalization, and car park reconciliation
 * utilities used by both the browser app (`src/`) and SSR/API (`lib/`).
 */

const EARTH_RADIUS_M = 6_371_000;

/** @type {WeakMap<object, [number, number, number, number]>} */
const ringBboxCache = new WeakMap();

export function cleanString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function cleanNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').trim();
    if (cleaned.length === 0) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function normalizeMatchKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/car\s*park/g, '')
    .replace(/multi[- ]?storey/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isCouncilOperator(props) {
  const operator = String(props?.Operator ?? '').trim().toLowerCase();
  return operator === 'city parking' || operator.includes('glasgow city council');
}

/**
 * Normalizes car park capacity counts from upstream ArcGIS attributes.
 * Glasgow City Council's city-centre MSCP layer uses `Total: 1` (with `Disabled: 0`,
 * `EV_spaces: 0`) as a placeholder for sites whose capacity isn't recorded (e.g.
 * NHS Glasgow Royal Infirmary). Treat `Total <= 1` as unknown rather than showing "1".
 */
export function cleanCarParkCapacities(raw) {
  const rawTotal = cleanNumber(raw?.Total);
  const rawDisabled = cleanNumber(raw?.Disabled);
  const rawEv = cleanNumber(raw?.EV_spaces);

  if (rawTotal !== null && rawTotal <= 1) {
    return {
      totalCapacity: null,
      disabledSpaces: rawDisabled !== null && rawDisabled > 0 ? rawDisabled : null,
      evSpaces: rawEv !== null && rawEv > 0 ? rawEv : null,
    };
  }

  return {
    totalCapacity: rawTotal,
    disabledSpaces: rawDisabled,
    evSpaces: rawEv,
  };
}

export function extractFeatureCoordinates(geometry) {
  if (!geometry) return null;
  if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }
  if (geometry.type === 'LineString' && geometry.coordinates?.length > 0) {
    const mid = geometry.coordinates[Math.floor(geometry.coordinates.length / 2)];
    return [mid[0], mid[1]];
  }
  if (geometry.type === 'Polygon' && geometry.coordinates?.[0]?.length > 0) {
    const ring = geometry.coordinates[0];
    const sum = ring.reduce((acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]], [0, 0]);
    return [sum[0] / ring.length, sum[1] / ring.length];
  }
  if (geometry.type === 'MultiPolygon' && geometry.coordinates?.[0]?.[0]?.length > 0) {
    const ring = geometry.coordinates[0][0];
    const sum = ring.reduce((acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]], [0, 0]);
    return [sum[0] / ring.length, sum[1] / ring.length];
  }
  return null;
}

export function haversineMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '';
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function getRingBbox(ring) {
  let bbox = ringBboxCache.get(ring);
  if (bbox) return bbox;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0];
    const y = ring[i][1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  bbox = [minX, minY, maxX, maxY];
  ringBboxCache.set(ring, bbox);
  return bbox;
}

function pointInRing(point, ring) {
  const [x, y] = point;
  const [minX, minY, maxX, maxY] = getRingBbox(ring);
  if (x < minX || x > maxX || y < minY || y > maxY) {
    return false;
  }

  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(point, rings) {
  if (!rings || rings.length === 0 || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

export function hasPolygonFeatures(fc) {
  if (!fc || !Array.isArray(fc.features) || fc.features.length === 0) return false;
  return fc.features.some(
    (feat) =>
      feat.geometry !== null &&
      feat.geometry !== undefined &&
      (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon'),
  );
}

export function isPointInsidePolygons(point, fc) {
  if (!fc || !Array.isArray(fc.features)) return false;
  for (const feat of fc.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon' && pointInPolygonCoords(point, geom.coordinates)) {
      return true;
    }
    if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (pointInPolygonCoords(point, poly)) return true;
      }
    }
  }
  return false;
}

/**
 * Merges and deduplicates the two Glasgow ArcGIS car park datasets:
 * - Enriches Council car parks with capacity, disabled, EV, postcode & address
 *   fields from matching City Centre Multi-Storey records.
 * - Filters those council-operated sites out of Private & Other Car Parks so no
 *   site is plotted twice on the map.
 */
export function reconcileCarParkLayers(rawCouncilFc, rawPrivateFc) {
  const councilKeys = new Set();
  if (rawCouncilFc?.features) {
    for (const feat of rawCouncilFc.features) {
      const name = String(feat.properties?.NAME ?? '');
      const key = normalizeMatchKey(name);
      if (key) councilKeys.add(key);
    }
  }

  const mscpByKey = new Map();
  if (rawPrivateFc?.features) {
    for (const feat of rawPrivateFc.features) {
      const props = feat.properties ?? {};
      const key = normalizeMatchKey(String(props.Name ?? ''));
      if (key) {
        mscpByKey.set(key, props);
      }
    }
  }

  const councilFc = rawCouncilFc
    ? {
        type: 'FeatureCollection',
        features: rawCouncilFc.features.map((feat) => {
          const props = feat.properties ?? {};
          const key = normalizeMatchKey(String(props.NAME ?? ''));
          const match = key ? mscpByKey.get(key) : undefined;
          if (!match) return feat;
          return {
            ...feat,
            properties: {
              ...props,
              Total: match.Total,
              Disabled: match.Disabled,
              EV_spaces: match.EV_spaces,
              Postcode: match.Postcode,
              Address: match.Address,
              Operator: match.Operator,
              _isMscpMatch: true,
            },
          };
        }),
      }
    : undefined;

  const privateFc = rawPrivateFc
    ? {
        type: 'FeatureCollection',
        features: rawPrivateFc.features.filter((feat) => {
          const props = feat.properties ?? {};
          if (isCouncilOperator(props)) return false;
          const key = normalizeMatchKey(String(props.Name ?? ''));
          return !key || !councilKeys.has(key);
        }),
      }
    : undefined;

  return { councilFc, privateFc };
}
