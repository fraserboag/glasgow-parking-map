/**
 * Server-side data loader & listing builder for SSR guide pages.
 *
 * Fetches live GeoJSON from upstream APIs via `lib/parkingLayers.mjs` with a short
 * timeout, falling back to bundled snapshots in `public/data/fallback/` if an
 * upstream service is slow or unavailable. Reconciles council + private car parks
 * using the shared `lib/spatialCore.mjs` helpers so deep links (`/?id=...`) and
 * counts always match the interactive map.
 */

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyLayerOverrides } from './layerOverrides.mjs';
import { ARCGIS_LAYERS, fetchArcGisLayerGeoJson } from './parkingLayers.mjs';
import {
  cleanCarParkCapacities,
  cleanString,
  extractFeatureCoordinates,
  formatDistance,
  hasPolygonFeatures,
  haversineMeters,
  isPointInsidePolygons,
  reconcileCarParkLayers,
} from './spatialCore.mjs';

export { formatDistance, haversineMeters };

const __dirname = dirname(fileURLToPath(import.meta.url));
const FALLBACK_DIR = resolve(__dirname, '..', 'public', 'data', 'fallback');
const USER_AGENT = 'GlasgowParkingMapSSR/1.0';
const UPSTREAM_TIMEOUT_MS = 5_500;
const MEMORY_TTL_MS = 15 * 60 * 1000;
const GEORGE_SQUARE_COORDS = [-4.25, 55.8611];

let cachedDataset = null;
let cachedAt = 0;
let inFlightPromise = null;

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
  const { councilFc, privateFc } = reconcileCarParkLayers(councilRes.data, privateRes.data);
  const lezFc = lezRes.data;
  const pnrFc = pnrRes.data;
  const hasLez = hasPolygonFeatures(lezFc);

  const carParks = [];

  for (const feat of councilFc?.features ?? []) {
    const props = feat.properties ?? {};
    const name = cleanString(props.NAME) ?? 'Council Car Park';
    const coords = extractFeatureCoordinates(feat.geometry);
    const rawType = cleanString(props.TYPE);
    const rawWorktext = cleanString(props.WORKTEXT);
    const isMultiStorey = Boolean(
      rawWorktext?.toLowerCase().includes('multi') || props._isMscpMatch,
    );
    const controlType =
      isMultiStorey && rawType ? `Multi-Storey · ${rawType}` : rawType ?? rawWorktext ?? 'Council';
    const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(props);

    carParks.push({
      id: `council-${props.OBJECTID_1 ?? props.OBJECTID ?? name}`,
      layerId: 'council-car-parks',
      name,
      coordinates: coords,
      address: cleanString(props.Address) ?? cleanString(props.LOCATION),
      postcode: cleanString(props.Postcode),
      operator: cleanString(props.Operator) ?? 'Glasgow City Council',
      ownership: 'Council',
      controlType,
      isMultiStorey,
      totalCapacity,
      disabledSpaces,
      evSpaces,
      infoUrl: cleanString(props.HYPERLINK),
      insideLez: coords && hasLez ? isPointInsidePolygons(coords, lezFc) : null,
      distanceFromCentre: coords ? haversineMeters(GEORGE_SQUARE_COORDS, coords) : Infinity,
    });
  }

  for (const feat of privateFc?.features ?? []) {
    const props = feat.properties ?? {};
    const name = cleanString(props.Name) ?? 'Car Park';
    const coords = extractFeatureCoordinates(feat.geometry);
    const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(props);
    const rawOwnership = cleanString(props.Ownership)?.toLowerCase();
    const ownership =
      rawOwnership === 'private' ? 'Private' : rawOwnership === 'public' ? 'Public' : 'Other';

    carParks.push({
      id: `private-${props.OBJECTID ?? props.Id ?? name}`,
      layerId: 'private-car-parks',
      name,
      coordinates: coords,
      address: cleanString(props.Address),
      postcode: cleanString(props.Postcode),
      operator: cleanString(props.Operator) ?? ownership,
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
    const name = cleanString(props.Location) ?? 'Park & Ride Site';
    const coords = extractFeatureCoordinates(feat.geometry);
    parkAndRideSites.push({
      id: `pnr-${props.FID ?? name}`,
      layerId: 'park-and-ride',
      name,
      coordinates: coords,
      status: cleanString(props.Status) ?? 'Current',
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
