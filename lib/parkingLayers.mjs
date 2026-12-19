/**
 * Shared server-side / CLI data layer registry and GeoJSON fetch/transform helpers
 * used by both the Vercel Edge proxy (`api/parking-layer.ts`) and the weekly
 * snapshot script (`scripts/update-snapshots.mjs`).
 */

import { applyLayerOverrides } from './layerOverrides.mjs';

export const ARCGIS_LAYERS = {
  'council-car-parks': {
    id: 'council-car-parks',
    snapshotFile: 'council-car-parks.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0',
    maxRecordCount: 1000,
  },
  'private-car-parks': {
    id: 'private-car-parks',
    snapshotFile: 'city-centre-mscp.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    maxRecordCount: 1000,
  },
  'parking-meters': {
    id: 'parking-meters',
    snapshotFile: 'parking-meters.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    maxRecordCount: 1000,
  },
  'lez-zone': {
    id: 'lez-zone',
    snapshotFile: 'lez-zone.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0',
    maxRecordCount: 1000,
  },
  'park-and-ride': {
    id: 'park-and-ride',
    snapshotFile: 'park-and-ride.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    maxRecordCount: 2000,
  },
};

export const SNAPSHOT_LAYERS = [
  ...Object.values(ARCGIS_LAYERS).map((layer) => ({
    ...layer,
    provider: 'arcgis',
  })),
  {
    id: 'ev-chargers',
    snapshotFile: 'ev-chargers.geojson',
    provider: 'ocm',
  },
  {
    id: 'disabled-bays',
    snapshotFile: 'disabled-bays.geojson',
    provider: 'osm-disabled',
  },
];

const MAX_PAGES = 15;
// Greater Glasgow bounding box in OCM format: (northLat,westLng),(southLat,eastLng)
const OCM_GLASGOW_BBOX = '(56.04,-4.65),(55.68,-3.85)';
// Exclude private restricted (2), private notice required (3), and removed/decommissioned (200)
const OCM_EXCLUDED_USAGE_IDS = new Set([2, 3]);
const OCM_EXCLUDED_STATUS_IDS = new Set([200]);

// Greater Glasgow bounding box in Overpass format: south,west,north,east
const OSM_DISABLED_BBOX = '55.75,-4.45,55.95,-4.05';
const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const OSM_EXCLUDED_ACCESS = new Set(['private', 'no']);
const COUNCIL_DISABLED_BAYS_URL =
  'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2';
const DISABLED_BAY_DEDUP_METERS = 20;
const OSM_PARKING_DEDUP_BAY_METERS = 40;
const OSM_PARKING_DEDUP_CARPARK_METERS = 60;

export function cleanStr(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getPowerTier(maxPowerKw) {
  if (maxPowerKw === null || !Number.isFinite(maxPowerKw) || maxPowerKw <= 0) return 'unknown';
  if (maxPowerKw >= 100) return 'ultra-rapid';
  if (maxPowerKw >= 43) return 'rapid';
  if (maxPowerKw >= 7) return 'fast';
  return 'slow';
}

function parsePositiveInt(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return Math.floor(val);
  if (typeof val === 'string') {
    const parsed = Number.parseInt(val.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function distanceMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * sinLng * sinLng;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function convertOcmPoisToGeoJson(pois) {
  const features = [];

  for (const poi of pois) {
    const addr = poi.AddressInfo;
    if (!addr || typeof addr.Latitude !== 'number' || typeof addr.Longitude !== 'number') {
      continue;
    }

    const usageId = poi.UsageType?.ID ?? poi.UsageTypeID ?? null;
    if (usageId !== null && OCM_EXCLUDED_USAGE_IDS.has(usageId)) {
      continue;
    }
    const statusId = poi.StatusType?.ID ?? poi.StatusTypeID ?? null;
    if (statusId !== null && OCM_EXCLUDED_STATUS_IDS.has(statusId)) {
      continue;
    }

    const rawConnections = Array.isArray(poi.Connections) ? poi.Connections : [];
    const groupedConnectors = new Map();
    for (const c of rawConnections) {
      const type = cleanStr(c.ConnectionType?.Title) ?? 'Standard Connector';
      const powerKw =
        typeof c.PowerKW === 'number' && Number.isFinite(c.PowerKW) && c.PowerKW > 0
          ? Math.round(c.PowerKW * 10) / 10
          : null;
      const quantity =
        typeof c.Quantity === 'number' && Number.isFinite(c.Quantity) && c.Quantity > 0
          ? c.Quantity
          : 1;
      const currentType = cleanStr(c.CurrentType?.Title);
      const groupKey = `${type}|${powerKw ?? ''}|${currentType ?? ''}`;
      const existing = groupedConnectors.get(groupKey);
      if (existing) {
        existing.quantity += quantity;
      } else {
        groupedConnectors.set(groupKey, { type, powerKw, quantity, currentType });
      }
    }
    const connectors = Array.from(groupedConnectors.values()).sort(
      (a, b) => (b.powerKw ?? 0) - (a.powerKw ?? 0),
    );

    const maxPowerKw = connectors.reduce((max, c) => {
      if (c.powerKw === null) return max;
      return max === null || c.powerKw > max ? c.powerKw : max;
    }, null);

    const sumQuantity = connectors.reduce((sum, c) => sum + (c.quantity ?? 1), 0);
    const numberOfPoints =
      typeof poi.NumberOfPoints === 'number' && poi.NumberOfPoints > 0
        ? poi.NumberOfPoints
        : sumQuantity > 0
          ? sumQuantity
          : null;

    const connectorsSummary =
      connectors.length > 0
        ? connectors
            .map((c) => {
              const qtyPrefix = c.quantity ? `${c.quantity}× ` : '';
              const kwSuffix = c.powerKw !== null ? ` (${c.powerKw} kW)` : '';
              return `${qtyPrefix}${c.type}${kwSuffix}`;
            })
            .join(', ')
        : null;

    const addressParts = [
      cleanStr(addr.AddressLine1),
      cleanStr(addr.AddressLine2),
      cleanStr(addr.Town),
    ].filter(Boolean);

    const ocmId = typeof poi.ID === 'number' ? poi.ID : null;

    features.push({
      type: 'Feature',
      id: ocmId ?? undefined,
      geometry: {
        type: 'Point',
        coordinates: [addr.Longitude, addr.Latitude],
      },
      properties: {
        ocmId,
        name: cleanStr(addr.Title) ?? cleanStr(addr.AddressLine1) ?? 'EV Charging Station',
        address: addressParts.length > 0 ? addressParts.join(', ') : null,
        postcode: cleanStr(addr.Postcode),
        operator: cleanStr(poi.OperatorInfo?.Title),
        usageType: cleanStr(poi.UsageType?.Title),
        usageCost: cleanStr(poi.UsageCost),
        status: cleanStr(poi.StatusType?.Title),
        isOperational: poi.StatusType?.IsOperational !== false,
        numberOfPoints,
        maxPowerKw,
        powerTier: getPowerTier(maxPowerKw),
        connectorsSummary,
        connectorsJson: connectors.length > 0 ? JSON.stringify(connectors) : null,
        accessComments: cleanStr(addr.AccessComments),
        infoUrl: ocmId ? `https://openchargemap.org/site/poi/details/${ocmId}` : null,
        operatorUrl: cleanStr(poi.OperatorInfo?.WebsiteURL),
        lastVerified: cleanStr(poi.DateLastVerified),
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export async function fetchOpenChargeMapGeoJson({
  apiKey,
  userAgent = 'GlasgowParkingMap/1.0',
  timeoutMs = 12_000,
}) {
  const params = new URLSearchParams({
    output: 'json',
    countrycode: 'GB',
    boundingbox: OCM_GLASGOW_BBOX,
    maxresults: '1000',
    compact: 'false',
    verbose: 'false',
  });

  const res = await fetch(`https://api.openchargemap.io/v3/poi/?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'X-API-Key': apiKey,
      'User-Agent': userAgent,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`Upstream Open Charge Map HTTP ${res.status}`);
  }

  const pois = await res.json();
  if (!Array.isArray(pois)) {
    throw new Error('Invalid Open Charge Map payload');
  }

  return convertOcmPoisToGeoJson(pois);
}

async function fetchCouncilDisabledBays({ userAgent, timeoutMs }) {
  const params = new URLSearchParams({
    where: "type = 'disabled' OR disabled = '1'",
    outFields: '*',
    outSR: '4326',
    f: 'geojson',
    resultRecordCount: '1000',
  });
  const res = await fetch(`${COUNCIL_DISABLED_BAYS_URL}/query?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': userAgent,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Council disabled bays HTTP ${res.status}`);
  }
  const json = await res.json();
  if (json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
    throw new Error('Invalid council disabled bays GeoJSON');
  }

  const out = [];
  for (const ft of json.features) {
    const coords = ft.geometry?.coordinates;
    if (
      ft.geometry?.type !== 'Point' ||
      !Array.isArray(coords) ||
      typeof coords[0] !== 'number' ||
      typeof coords[1] !== 'number'
    ) {
      continue;
    }
    const props = ft.properties ?? {};
    const objId = props.OBJECTID ?? props.Id ?? out.length + 1;
    const sourceId = `gcc/${objId}`;
    out.push({
      type: 'Feature',
      id: sourceId,
      geometry: {
        type: 'Point',
        coordinates: [Math.round(coords[0] * 1e7) / 1e7, Math.round(coords[1] * 1e7) / 1e7],
      },
      properties: {
        source: 'council',
        sourceId,
        name: 'Blue Badge On-Street Space',
        street: null,
        capacity: parsePositiveInt(props.total) ?? 1,
        area: 'Glasgow City Centre',
        access: null,
        surface: null,
        parkingType: 'on_street',
        fee: null,
        maxstay: null,
        operator: 'Glasgow City Council',
        osmUrl: null,
      },
    });
  }
  return out;
}

function convertOsmDisabledFeatures(elements, councilCoords, carParkCoords = []) {
  const bayFeatures = [];
  const bayCoords = [...councilCoords];
  const parkingCandidates = [];

  for (const el of elements) {
    if (
      (el.type !== 'node' && el.type !== 'way' && el.type !== 'relation') ||
      typeof el.id !== 'number'
    ) {
      continue;
    }
    const tags = el.tags ?? {};
    const access = cleanStr(tags.access);
    if (access && OSM_EXCLUDED_ACCESS.has(access.toLowerCase())) {
      continue;
    }
    const lat = el.center?.lat ?? el.lat;
    const lon = el.center?.lon ?? el.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      continue;
    }

    const pt = [Math.round(lon * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7];

    if (tags.amenity === 'parking') {
      const capRaw = cleanStr(tags['capacity:disabled'])?.toLowerCase();
      if (tags.disabled !== 'designated' && (!capRaw || capRaw === '0' || capRaw === 'no')) {
        continue;
      }
      parkingCandidates.push({ el, pt });
      continue;
    }

    if (councilCoords.some((cc) => distanceMeters(pt, cc) < DISABLED_BAY_DEDUP_METERS)) {
      continue;
    }

    const osmId = `${el.type}/${el.id}`;
    const capacity =
      parsePositiveInt(tags['capacity:disabled']) ?? parsePositiveInt(tags.capacity) ?? 1;

    bayCoords.push(pt);
    bayFeatures.push({
      type: 'Feature',
      id: osmId,
      geometry: {
        type: 'Point',
        coordinates: pt,
      },
      properties: {
        source: 'osm',
        sourceId: osmId,
        osmId,
        name: cleanStr(tags.name),
        street: cleanStr(tags['addr:street']),
        capacity,
        area: 'Greater Glasgow',
        access,
        surface: cleanStr(tags.surface),
        parkingType: cleanStr(tags.parking),
        fee: cleanStr(tags.fee),
        maxstay: cleanStr(tags.maxstay),
        operator: cleanStr(tags.operator),
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      },
    });
  }

  for (const { el, pt } of parkingCandidates) {
    if (carParkCoords.some((cp) => distanceMeters(pt, cp) < OSM_PARKING_DEDUP_CARPARK_METERS)) {
      continue;
    }
    if (bayCoords.some((bay) => distanceMeters(pt, bay) < OSM_PARKING_DEDUP_BAY_METERS)) {
      continue;
    }
    const tags = el.tags ?? {};
    const osmId = `${el.type}/${el.id}`;
    bayFeatures.push({
      type: 'Feature',
      id: osmId,
      geometry: {
        type: 'Point',
        coordinates: pt,
      },
      properties: {
        source: 'osm',
        sourceId: osmId,
        osmId,
        name: cleanStr(tags.name),
        street: cleanStr(tags['addr:street']),
        capacity: parsePositiveInt(tags['capacity:disabled']),
        area: 'Greater Glasgow',
        access: cleanStr(tags.access),
        surface: cleanStr(tags.surface),
        parkingType: cleanStr(tags.parking) ?? 'car_park',
        fee: cleanStr(tags.fee),
        maxstay: cleanStr(tags.maxstay),
        operator: cleanStr(tags.operator),
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      },
    });
  }

  return bayFeatures;
}

async function fetchSingleOverpassEndpoint(endpoint, { body, userAgent, timeoutMs, signal }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
        Accept: 'application/json',
        'User-Agent': userAgent,
      },
      body,
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Upstream Overpass HTTP ${res.status}`);
    }

    const json = await res.json();
    if (!Array.isArray(json.elements) || json.elements.length === 0) {
      throw new Error('Empty Overpass payload');
    }

    return json.elements;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchDisabledBaysGeoJson({
  userAgent = 'GlasgowParkingMap/1.0',
  overpassTimeoutMs = 15_000,
  councilTimeoutMs = 10_000,
  raceMirrors = false,
} = {}) {
  const queryTimeoutSec = Math.max(5, Math.round(overpassTimeoutMs / 1000));
  const query = `[out:json][timeout:${queryTimeoutSec}];(nwr["amenity"="parking_space"]["parking_space"="disabled"](${OSM_DISABLED_BBOX});nwr["amenity"="parking"]["disabled"="designated"](${OSM_DISABLED_BBOX});nwr["amenity"="parking"]["capacity:disabled"](${OSM_DISABLED_BBOX}););out center;`;
  const body = new URLSearchParams({ data: query }).toString();

  // Fetch official council city-centre disabled bays & car parks in parallel with Overpass
  const councilPromise = fetchCouncilDisabledBays({
    userAgent,
    timeoutMs: councilTimeoutMs,
  }).catch(() => []);
  const carParksPromise = Promise.all([
    fetchArcGisLayerGeoJson(ARCGIS_LAYERS['council-car-parks'], {
      userAgent,
      timeoutMs: councilTimeoutMs,
    }).catch(() => ({ features: [] })),
    fetchArcGisLayerGeoJson(ARCGIS_LAYERS['private-car-parks'], {
      userAgent,
      timeoutMs: councilTimeoutMs,
    }).catch(() => ({ features: [] })),
  ]);

  let lastError = new Error('Overpass API unavailable');
  let osmElements = null;

  if (raceMirrors) {
    // Race mirrors in pairs so serverless invocations stay within platform & client timeout budgets
    for (let i = 0; i < OVERPASS_ENDPOINTS.length; i += 2) {
      const batch = OVERPASS_ENDPOINTS.slice(i, i + 2);
      const batchController = new AbortController();
      try {
        osmElements = await Promise.any(
          batch.map((endpoint) =>
            fetchSingleOverpassEndpoint(endpoint, {
              body,
              userAgent,
              timeoutMs: overpassTimeoutMs,
              signal: batchController.signal,
            }),
          ),
        );
        batchController.abort();
        break;
      } catch (err) {
        batchController.abort();
        if (err instanceof AggregateError && err.errors.length > 0) {
          const firstErr = err.errors[0];
          lastError = firstErr instanceof Error ? firstErr : new Error('Overpass fetch failed');
        } else {
          lastError = err instanceof Error ? err : new Error('Overpass fetch failed');
        }
      }
    }
  } else {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        osmElements = await fetchSingleOverpassEndpoint(endpoint, {
          body,
          userAgent,
          timeoutMs: overpassTimeoutMs,
        });
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Overpass fetch failed');
      }
    }
  }

  if (!osmElements) {
    throw lastError;
  }

  const [councilFeatures, [councilCp, privateCp]] = await Promise.all([
    councilPromise,
    carParksPromise,
  ]);
  const councilCoords = councilFeatures.map((f) => f.geometry.coordinates);
  const carParkCoords = [...councilCp.features, ...privateCp.features]
    .map((f) => f.geometry?.coordinates)
    .filter((c) => Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number');
  const osmFeatures = convertOsmDisabledFeatures(osmElements, councilCoords, carParkCoords);

  return {
    type: 'FeatureCollection',
    features: [...councilFeatures, ...osmFeatures],
  };
}

export async function fetchArcGisLayerGeoJson(
  layer,
  { userAgent = 'GlasgowParkingMap/1.0', timeoutMs = 10_000 } = {},
) {
  const allFeatures = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      where: layer.whereClause ?? '1=1',
      outFields: '*',
      outSR: '4326',
      f: 'geojson',
      resultOffset: String(offset),
      resultRecordCount: String(layer.maxRecordCount),
    });

    const res = await fetch(`${layer.url}/query?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': userAgent,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`Upstream ArcGIS HTTP ${res.status}`);
    }

    const json = await res.json();
    if (json.error || json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
      throw new Error(json.error?.message ?? 'Invalid upstream GeoJSON');
    }

    allFeatures.push(...json.features);

    const exceeded = Boolean(json.properties?.exceededTransferLimit);
    const fullPage = json.features.length >= layer.maxRecordCount;
    if ((!exceeded && !fullPage) || json.features.length === 0) {
      break;
    }
    offset += json.features.length;
  }

  return applyLayerOverrides(layer.id, {
    type: 'FeatureCollection',
    features: allFeatures,
  });
}
