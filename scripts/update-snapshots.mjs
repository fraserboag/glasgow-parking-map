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
];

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

async function fetchLayerDirect(layer) {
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
