/**
 * Vercel Serverless Function: Edge-cached Glasgow Parking & EV Layer Proxy
 *
 * Route: GET /api/parking-layer?id=<layerId>
 *
 * - Strictly allowlists Glasgow City Council ArcGIS layers, Open Charge Map (`ev-chargers`),
 *   and merged council + OpenStreetMap Blue Badge bays (`disabled-bays`).
 * - Handles ArcGIS `exceededTransferLimit` pagination server-side once.
 * - Keeps `OCM_API_KEY` server-side (never exposed to browser clients).
 * - Caches the full GeoJSON response at Vercel's Edge CDN for 24 hours (7d stale-while-revalidate).
 */

import {
  ARCGIS_LAYERS,
  fetchArcGisLayerGeoJson,
  fetchDisabledBaysGeoJson,
  fetchOpenChargeMapGeoJson,
} from '../lib/parkingLayers.mjs';

const USER_AGENT = 'GlasgowParkingMapEdgeProxy/1.0';
const GEOJSON_CACHE_HEADERS = {
  'Content-Type': 'application/geo+json; charset=utf-8',
  // 24 hour CDN edge cache, 7 day stale-while-revalidate
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
};

function geoJsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: GEOJSON_CACHE_HEADERS,
  });
}

function errorResponse(message: string, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders },
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const layerId = url.searchParams.get('id') ?? '';

  if (layerId === 'ev-chargers') {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
      ?.env;
    const apiKey = env?.OCM_API_KEY?.trim();
    if (!apiKey) {
      return errorResponse(
        'Open Charge Map API key (OCM_API_KEY) is not configured',
        503,
        { 'Cache-Control': 'no-store' },
      );
    }

    try {
      const geojson = await fetchOpenChargeMapGeoJson({
        apiKey,
        userAgent: USER_AGENT,
        timeoutMs: 12_000,
      });
      return geoJsonResponse(geojson);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Open Charge Map fetch failed';
      return errorResponse(message, 502);
    }
  }

  if (layerId === 'disabled-bays') {
    try {
      const geojson = await fetchDisabledBaysGeoJson({
        userAgent: USER_AGENT,
        overpassTimeoutMs: 4_500,
        councilTimeoutMs: 5_000,
        raceMirrors: true,
      });
      return geoJsonResponse(geojson);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OpenStreetMap Overpass fetch failed';
      return errorResponse(message, 502);
    }
  }

  const config = ARCGIS_LAYERS[layerId];
  if (!config) {
    return errorResponse('Unknown layer id', 400);
  }

  try {
    const geojson = await fetchArcGisLayerGeoJson(config, {
      userAgent: USER_AGENT,
      timeoutMs: 10_000,
    });
    return geoJsonResponse(geojson);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream fetch failed';
    return errorResponse(message, 502);
  }
}
