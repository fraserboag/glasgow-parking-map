#!/usr/bin/env node
/**
 * Downloads static GeoJSON snapshots for Glasgow Parking Map layers into
 * `public/data/fallback/` so the app can render instantly without waiting on
 * slow ArcGIS endpoints.
 *
 * Usage:
 *   node scripts/update-snapshots.mjs                      # update all layers
 *   node scripts/update-snapshots.mjs parking-meters       # update specific layer(s)
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(__dirname, '../public/data/fallback');

const LAYERS = [
  {
    id: 'council-car-parks',
    file: 'council-car-parks.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0',
    maxRecordCount: 1000,
  },
  {
    id: 'private-car-parks',
    file: 'city-centre-mscp.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    maxRecordCount: 1000,
  },
  {
    id: 'parking-meters',
    file: 'parking-meters.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    maxRecordCount: 1000,
  },
  {
    id: 'city-centre-on-street-all',
    file: 'city-centre-on-street-all.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2',
    maxRecordCount: 1000,
  },
  {
    id: 'lez-zone',
    file: 'lez-zone.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0',
    maxRecordCount: 1000,
  },
  {
    id: 'park-and-ride',
    file: 'park-and-ride.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    maxRecordCount: 2000,
  },
  {
    id: 'ev-chargers',
    file: 'ev-chargers.geojson',
    provider: 'ocm',
  },
];

const OCM_GLASGOW_BBOX = '(56.04,-4.65),(55.68,-3.85)';
const OCM_EXCLUDED_USAGE_IDS = new Set([2, 3]);
const OCM_EXCLUDED_STATUS_IDS = new Set([200]);

const MAX_PAGES = 15;
const REQUEST_TIMEOUT_MS = 25_000;
const PROXY_BASE_URL = (
  process.env.SNAPSHOT_PROXY_URL || 'https://glasgow-parking-map.vercel.app'
).replace(/\/+$/, '');

function formatError(err) {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause;
  if (cause && typeof cause === 'object') {
    const code = 'code' in cause ? cause.code : undefined;
    const msg = 'message' in cause ? cause.message : undefined;
    const detail = [code, msg].filter(Boolean).join(': ');
    if (detail) return `${err.message} (${detail})`;
  }
  return err.message;
}

function cleanStr(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getPowerTier(maxPowerKw) {
  if (maxPowerKw === null || !Number.isFinite(maxPowerKw) || maxPowerKw <= 0) return 'unknown';
  if (maxPowerKw >= 100) return 'ultra-rapid';
  if (maxPowerKw >= 43) return 'rapid';
  if (maxPowerKw >= 7) return 'fast';
  return 'slow';
}

async function fetchOcmDirect() {
  const apiKey = process.env.OCM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OCM_API_KEY not set');
  }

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
      'User-Agent': 'GlasgowParkingMapSnapshotBot/1.0',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Open Charge Map HTTP ${res.status}`);
  }
  const pois = await res.json();
  if (!Array.isArray(pois)) {
    throw new Error('Invalid Open Charge Map payload');
  }

  const features = [];
  for (const poi of pois) {
    const addr = poi.AddressInfo;
    if (!addr || typeof addr.Latitude !== 'number' || typeof addr.Longitude !== 'number') continue;
    const usageId = poi.UsageType?.ID ?? poi.UsageTypeID ?? null;
    if (usageId !== null && OCM_EXCLUDED_USAGE_IDS.has(usageId)) continue;
    const statusId = poi.StatusType?.ID ?? poi.StatusTypeID ?? null;
    if (statusId !== null && OCM_EXCLUDED_STATUS_IDS.has(statusId)) continue;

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

    const maxPowerKw = connectors.reduce(
      (max, c) => (c.powerKw !== null && (max === null || c.powerKw > max) ? c.powerKw : max),
      null,
    );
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
            .map((c) => `${c.quantity ? `${c.quantity}× ` : ''}${c.type}${c.powerKw !== null ? ` (${c.powerKw} kW)` : ''}`)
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
      geometry: { type: 'Point', coordinates: [addr.Longitude, addr.Latitude] },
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

  if (features.length === 0) {
    throw new Error('Empty Open Charge Map FeatureCollection');
  }
  return { type: 'FeatureCollection', features };
}

async function fetchLayerDirect(layer) {
  if (layer.provider === 'ocm') {
    return fetchOcmDirect();
  }
  const allFeatures = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields: '*',
      outSR: '4326',
      f: 'geojson',
      resultOffset: String(offset),
      resultRecordCount: String(layer.maxRecordCount),
    });

    const res = await fetch(`${layer.url}/query?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'GlasgowParkingMapSnapshotBot/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${layer.id}`);
    }
    const json = await res.json();
    if (json.error || json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
      throw new Error(json.error?.message || `Invalid GeoJSON for ${layer.id}`);
    }

    allFeatures.push(...json.features);
    const exceeded = Boolean(json.properties?.exceededTransferLimit);
    const fullPage = json.features.length >= layer.maxRecordCount;
    if ((!exceeded && !fullPage) || json.features.length === 0) {
      break;
    }
    offset += json.features.length;
  }

  if (allFeatures.length === 0) {
    throw new Error(`Empty FeatureCollection returned for ${layer.id}`);
  }

  return { type: 'FeatureCollection', features: allFeatures };
}

async function fetchLayerViaProxy(layer) {
  const res = await fetch(
    `${PROXY_BASE_URL}/api/parking-layer?id=${encodeURIComponent(layer.id)}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'GlasgowParkingMapSnapshotBot/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  );
  if (!res.ok) {
    throw new Error(`Proxy HTTP ${res.status} for ${layer.id}`);
  }
  const json = await res.json();
  if (json.type !== 'FeatureCollection' || !Array.isArray(json.features) || json.features.length === 0) {
    throw new Error(`Invalid or empty proxy GeoJSON for ${layer.id}`);
  }
  return { type: 'FeatureCollection', features: json.features };
}

async function fetchLayer(layer) {
  try {
    const data = await fetchLayerDirect(layer);
    return { data, via: 'direct' };
  } catch (directErr) {
    try {
      const data = await fetchLayerViaProxy(layer);
      return { data, via: 'proxy' };
    } catch (proxyErr) {
      throw new Error(`direct: ${formatError(directErr)}; proxy: ${formatError(proxyErr)}`);
    }
  }
}

async function main() {
  const requestedIds = process.argv.slice(2);
  const targets =
    requestedIds.length > 0 ? LAYERS.filter((l) => requestedIds.includes(l.id)) : LAYERS;

  if (targets.length === 0) {
    console.error('No matching layer IDs. Available:', LAYERS.map((l) => l.id).join(', '));
    process.exit(1);
  }

  await mkdir(OUTPUT_DIR, { recursive: true });

  let succeeded = 0;
  let failed = 0;

  for (const layer of targets) {
    process.stdout.write(`Fetching ${layer.id}... `);
    try {
      const { data, via } = await fetchLayer(layer);
      const outPath = path.join(OUTPUT_DIR, layer.file);
      const payload = JSON.stringify(data);
      await writeFile(outPath, payload, 'utf8');
      const viaSuffix = via === 'proxy' ? ' [via UK proxy]' : '';
      console.log(`${data.features.length} features (${(payload.length / 1024).toFixed(1)} KB)${viaSuffix}`);
      succeeded++;
    } catch (err) {
      failed++;
      console.warn(`SKIPPED (${formatError(err)})`);
    }
  }

  console.log(`\nDone: ${succeeded} updated, ${failed} skipped.`);
  if (succeeded === 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\nFailed:', err.message);
  process.exit(1);
});
