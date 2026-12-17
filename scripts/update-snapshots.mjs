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
import {
  SNAPSHOT_LAYERS,
  fetchArcGisLayerGeoJson,
  fetchDisabledBaysGeoJson,
  fetchOpenChargeMapGeoJson,
} from '../lib/parkingLayers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.resolve(__dirname, '../public/data/fallback');

const USER_AGENT = 'GlasgowParkingMapSnapshotBot/1.0';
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
  if (layer.provider === 'ocm') {
    const apiKey = process.env.OCM_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('OCM_API_KEY not set');
    }
    const geojson = await fetchOpenChargeMapGeoJson({
      apiKey,
      userAgent: USER_AGENT,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    if (geojson.features.length === 0) {
      throw new Error('Empty Open Charge Map FeatureCollection');
    }
    return geojson;
  }

  if (layer.provider === 'osm-disabled') {
    const geojson = await fetchDisabledBaysGeoJson({
      userAgent: USER_AGENT,
      overpassTimeoutMs: REQUEST_TIMEOUT_MS,
      councilTimeoutMs: REQUEST_TIMEOUT_MS,
    });
    if (geojson.features.length === 0) {
      throw new Error('Empty disabled bays FeatureCollection');
    }
    return geojson;
  }

  const geojson = await fetchArcGisLayerGeoJson(layer, {
    userAgent: USER_AGENT,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (geojson.features.length === 0) {
    throw new Error(`Empty FeatureCollection returned for ${layer.id}`);
  }
  return geojson;
}

async function fetchLayerViaProxy(layer) {
  const res = await fetch(
    `${PROXY_BASE_URL}/api/parking-layer?id=${encodeURIComponent(layer.id)}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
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
    requestedIds.length > 0
      ? SNAPSHOT_LAYERS.filter((l) => requestedIds.includes(l.id))
      : SNAPSHOT_LAYERS;

  if (targets.length === 0) {
    console.error('No matching layer IDs. Available:', SNAPSHOT_LAYERS.map((l) => l.id).join(', '));
    process.exit(1);
  }

  await mkdir(OUTPUT_DIR, { recursive: true });

  let succeeded = 0;
  let failed = 0;

  for (const layer of targets) {
    process.stdout.write(`Fetching ${layer.id}... `);
    try {
      const { data, via } = await fetchLayer(layer);
      const outPath = path.join(OUTPUT_DIR, layer.snapshotFile);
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
