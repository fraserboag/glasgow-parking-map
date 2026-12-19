/**
 * Server-side data loader & listing builder for SSR guide pages.
 *
 * Fetches live GeoJSON from upstream APIs via `lib/parkingLayers.mjs` with a short
 * timeout, falling back to bundled snapshots in `public/data/fallback/` if an
 * upstream service is slow or unavailable. Reconciles council + private car parks
 * using the same rules and feature IDs as the interactive map so deep links
 * (`/?id=...`) always match.
 */

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyLayerOverrides } from './layerOverrides.mjs';
import { ARCGIS_LAYERS, cleanStr, fetchArcGisLayerGeoJson } from './parkingLayers.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FALLBACK_DIR = resolve(__dirname, '..', 'public', 'data', 'fallback');
const USER_AGENT = 'GlasgowParkingMapSSR/1.0';
const UPSTREAM_TIMEOUT_MS = 5_500;
const MEMORY_TTL_MS = 15 * 60 * 1000;
const EARTH_RADIUS_M = 6_371_000;
const GEORGE_SQUARE_COORDS = [-4.25, 55.8611];

let cachedDataset = null;
let cachedAt = 0;
let inFlightPromise = null;

function cleanNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeMatchKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/car\s*park/g, '')
    .replace(/multi[- ]?storey/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isCouncilOperator(props) {
  const operator = String(props?.Operator ?? '').trim().toLowerCase();
  return operator === 'city parking' || operator.includes('glasgow city council');
}

function extractCoordinates(geometry) {
  if (!geometry) return null;
  if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }
  if (geometry.type === 'Polygon' && geometry.coordinates?.[0]?.length) {
    const ring = geometry.coordinates[0];
    const sum = ring.reduce((acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]], [0, 0]);
    return [sum[0] / ring.length, sum[1] / ring.length];
  }
  if (geometry.type === 'MultiPolygon' && geometry.coordinates?.[0]?.[0]?.length) {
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
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '';
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function pointInRing(point, ring) {
  const [x, y] = point;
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
  if (!rings?.length || !pointInRing(point, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

function isPointInsidePolygons(point, fc) {
  if (!fc?.features?.length) return false;
  for (const feat of fc.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon' && pointInPolygonCoords(point, geom.coordinates)) return true;
    if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (pointInPolygonCoords(point, poly)) return true;
      }
    }
  }
  return false;
}

function cleanCarParkCapacities(raw) {
  const totalCapacity = cleanNumber(raw?.Total);
  const disabledSpaces = cleanNumber(raw?.Disabled);
  const evSpaces = cleanNumber(raw?.EV_spaces);
  // GlasgowGIS uses `Total: 1` as a placeholder when capacity is unrecorded (e.g. NHS GRI).
  return {
    totalCapacity: totalCapacity !== null && totalCapacity > 1 ? totalCapacity : null,
    disabledSpaces: disabledSpaces !== null && disabledSpaces > 0 ? disabledSpaces : null,
    evSpaces: evSpaces !== null && evSpaces > 0 ? evSpaces : null,
  };
}

async function readFallbackLayer(layerId, snapshotFile) {
  const raw = await readFile(resolve(FALLBACK_DIR, snapshotFile), 'utf8');
  return applyLayerOverrides(layerId, JSON.parse(raw));
}

async function loadLayerWithFallback(layerId) {
  const config = ARCGIS_LAYERS[layerId];
  if (!config) return { data: { type: 'FeatureCollection', features: [] }, isLive: false };

  try {
    const live = await fetchArcGisLayerGeoJson(config, {
      userAgent: USER_AGENT,
      timeoutMs: UPSTREAM_TIMEOUT_MS,
    });
    if (live?.features?.length > 0) {
      return { data: live, isLive: true };
    }
  } catch {
    // Fall through to bundled snapshot
  }

  try {
    const fallback = await readFallbackLayer(layerId, config.snapshotFile);
    return { data: fallback, isLive: false };
  } catch {
    return { data: { type: 'FeatureCollection', features: [] }, isLive: false };
  }
}

function buildDatasetFromRaw({ councilRes, privateRes, lezRes, pnrRes }) {
  const rawCouncil = councilRes.data;
  const rawPrivate = privateRes.data;
  const lezFc = lezRes.data;
  const pnrFc = pnrRes.data;
  const hasLez = Boolean(
    lezFc?.features?.some(
      (f) => f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon',
    ),
  );

  // Reconcile council & private layers identically to src/utils/spatial.ts
  const councilKeys = new Set();
  for (const feat of rawCouncil.features ?? []) {
    const key = normalizeMatchKey(feat.properties?.NAME);
    if (key) councilKeys.add(key);
  }

  const mscpByKey = new Map();
  for (const feat of rawPrivate.features ?? []) {
    const props = feat.properties ?? {};
    const key = normalizeMatchKey(props.Name);
    if (key) mscpByKey.set(key, props);
  }

  const carParks = [];

  for (const feat of rawCouncil.features ?? []) {
    const baseProps = feat.properties ?? {};
    const name = cleanStr(baseProps.NAME) ?? 'Council Car Park';
    const key = normalizeMatchKey(name);
    const match = key ? mscpByKey.get(key) : undefined;
    const props = match
      ? {
          ...baseProps,
          Total: match.Total,
          Disabled: match.Disabled,
          EV_spaces: match.EV_spaces,
          Postcode: match.Postcode,
          Address: match.Address,
          Operator: match.Operator,
        }
      : baseProps;

    const coords = extractCoordinates(feat.geometry);
    const rawType = cleanStr(props.TYPE);
    const rawWorktext = cleanStr(props.WORKTEXT);
    const isMultiStorey = Boolean(rawWorktext?.toLowerCase().includes('multi') || match);
    const controlType =
      isMultiStorey && rawType ? `Multi-Storey · ${rawType}` : rawType ?? rawWorktext ?? 'Council';
    const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(props);

    carParks.push({
      id: `council-${props.OBJECTID_1 ?? props.OBJECTID ?? name}`,
      layerId: 'council-car-parks',
      name,
      coordinates: coords,
      address: cleanStr(props.Address) ?? cleanStr(props.LOCATION),
      postcode: cleanStr(props.Postcode),
      operator: cleanStr(props.Operator) ?? 'Glasgow City Council',
      ownership: 'Council',
      controlType,
      isMultiStorey,
      totalCapacity,
      disabledSpaces,
      evSpaces,
      infoUrl: cleanStr(props.HYPERLINK),
      insideLez: coords && hasLez ? isPointInsidePolygons(coords, lezFc) : null,
      distanceFromCentre: coords ? haversineMeters(GEORGE_SQUARE_COORDS, coords) : Infinity,
    });
  }

  for (const feat of rawPrivate.features ?? []) {
    const props = feat.properties ?? {};
    if (isCouncilOperator(props)) continue;
    const name = cleanStr(props.Name) ?? 'Car Park';
    const key = normalizeMatchKey(name);
    if (key && councilKeys.has(key)) continue;

    const coords = extractCoordinates(feat.geometry);
    const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(props);
    const rawOwnership = cleanStr(props.Ownership)?.toLowerCase();
    const ownership =
      rawOwnership === 'private' ? 'Private' : rawOwnership === 'public' ? 'Public' : 'Other';

    carParks.push({
      id: `private-${props.OBJECTID ?? props.Id ?? name}`,
      layerId: 'private-car-parks',
      name,
      coordinates: coords,
      address: cleanStr(props.Address),
      postcode: cleanStr(props.Postcode),
      operator: cleanStr(props.Operator) ?? ownership,
      ownership,
      controlType: 'Multi-Storey Car Park',
      isMultiStorey: true,
      totalCapacity,
      disabledSpaces,
      evSpaces,
      infoUrl: null,
      insideLez: coords && hasLez ? isPointInsidePolygons(coords, lezFc) : null,
      distanceFromCentre: coords ? haversineMeters(GEORGE_SQUARE_COORDS, coords) : Infinity,
    });
  }

  const parkAndRideSites = [];
  for (const feat of pnrFc.features ?? []) {
    const props = feat.properties ?? {};
    const name = cleanStr(props.Location) ?? 'Park & Ride Site';
    const coords = extractCoordinates(feat.geometry);
    parkAndRideSites.push({
      id: `pnr-${props.FID ?? name}`,
      layerId: 'park-and-ride',
      name,
      coordinates: coords,
      status: cleanStr(props.Status) ?? 'Current',
      insideLez: coords && hasLez ? isPointInsidePolygons(coords, lezFc) : null,
      distanceFromCentre: coords ? haversineMeters(GEORGE_SQUARE_COORDS, coords) : Infinity,
    });
  }

  const anyLive = councilRes.isLive || privateRes.isLive || lezRes.isLive || pnrRes.isLive;

  return {
    carParks,
    parkAndRideSites,
    fetchedAt: new Date().toISOString(),
    isLive: anyLive,
  };
}

export async function loadSsrDataset() {
  const now = Date.now();
  if (cachedDataset && now - cachedAt < MEMORY_TTL_MS) {
    return cachedDataset;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const [councilRes, privateRes, lezRes, pnrRes] = await Promise.all([
        loadLayerWithFallback('council-car-parks'),
        loadLayerWithFallback('private-car-parks'),
        loadLayerWithFallback('lez-zone'),
        loadLayerWithFallback('park-and-ride'),
      ]);
      cachedDataset = buildDatasetFromRaw({ councilRes, privateRes, lezRes, pnrRes });
      cachedAt = Date.now();
      return cachedDataset;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

/**
 * Computes the live listing rows for a specific guide definition.
 */
export function getGuideListings(guide, dataset) {
  const { carParks, parkAndRideSites } = dataset;

  switch (guide.dataKind) {
    case 'outside-lez':
      return {
        kind: 'car-parks',
        showDistance: true,
        distanceLabel: 'From George Sq',
        items: carParks
          .filter((cp) => cp.insideLez === false)
          .sort((a, b) => a.distanceFromCentre - b.distanceFromCentre)
          .map((cp) => ({ ...cp, distanceMeters: cp.distanceFromCentre })),
      };

    case 'park-and-ride':
      return {
        kind: 'park-and-ride',
        showDistance: true,
        distanceLabel: 'From George Sq',
        items: [...parkAndRideSites]
          .sort((a, b) => a.distanceFromCentre - b.distanceFromCentre)
          .map((site) => ({ ...site, distanceMeters: site.distanceFromCentre })),
      };

    case 'blue-badge':
      return {
        kind: 'car-parks',
        showDistance: false,
        highlightColumn: 'disabled',
        items: carParks
          .filter((cp) => (cp.disabledSpaces ?? 0) > 0)
          .sort((a, b) => (b.disabledSpaces ?? 0) - (a.disabledSpaces ?? 0) || a.name.localeCompare(b.name)),
      };

    case 'ev-charging':
      return {
        kind: 'car-parks',
        showDistance: false,
        highlightColumn: 'ev',
        items: carParks
          .filter((cp) => (cp.evSpaces ?? 0) > 0)
          .sort((a, b) => (b.evSpaces ?? 0) - (a.evSpaces ?? 0) || a.name.localeCompare(b.name)),
      };

    case 'city-centre-mscp':
      return {
        kind: 'car-parks',
        showDistance: false,
        items: carParks
          .filter((cp) => cp.isMultiStorey && cp.distanceFromCentre <= 2500)
          .sort((a, b) => (b.totalCapacity ?? 0) - (a.totalCapacity ?? 0) || a.name.localeCompare(b.name)),
      };

    case 'council-car-parks':
      return {
        kind: 'car-parks',
        showDistance: false,
        items: carParks
          .filter((cp) => cp.layerId === 'council-car-parks')
          .sort((a, b) => a.name.localeCompare(b.name)),
      };

    case 'destination': {
      const dest = guide.destination;
      const withDist = carParks
        .filter((cp) => Boolean(cp.coordinates))
        .map((cp) => ({
          ...cp,
          distanceMeters: haversineMeters(dest.coordinates, cp.coordinates),
        }))
        .filter((cp) => cp.distanceMeters <= dest.radiusMeters)
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, dest.maxResults ?? 12);

      return {
        kind: 'car-parks',
        showDistance: true,
        distanceLabel: 'Distance',
        items: withDist,
      };
    }

    default:
      return { kind: 'car-parks', showDistance: false, items: [] };
  }
}
