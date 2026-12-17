/**
 * Vercel Serverless Function: Edge-cached Glasgow ArcGIS Layer Proxy
 *
 * Route: GET /api/parking-layer?id=<layerId>
 *
 * - Strictly allowlists Glasgow City Council parking layer IDs (never an open proxy).
 * - Handles ArcGIS `exceededTransferLimit` pagination server-side once.
 * - Caches the full GeoJSON response at Vercel's Edge CDN for 1 hour (24h stale-while-revalidate),
 *   protecting Glasgow City Council's ArcGIS servers from traffic spikes.
 */

interface AllowedLayer {
  url: string;
  maxRecordCount: number;
  whereClause?: string;
}

const ALLOWED_LAYERS: Record<string, AllowedLayer> = {
  'council-car-parks': {
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0',
    maxRecordCount: 1000,
  },
  'city-centre-mscp': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    maxRecordCount: 1000,
  },
  'parking-meters': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    maxRecordCount: 1000,
  },
  'on-street-bays': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/PfZ_On_Street_Parking/FeatureServer/1',
    maxRecordCount: 2000,
  },
  'city-centre-on-street-all': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2',
    maxRecordCount: 1000,
  },
  'lez-zone': {
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0',
    maxRecordCount: 1000,
  },
  'park-and-ride': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    maxRecordCount: 2000,
  },
  'ev-chargers': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Proposed_EVCI_Locations/FeatureServer/0',
    maxRecordCount: 1000,
  },
};

const MAX_PAGES = 15;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const layerId = url.searchParams.get('id') ?? '';
  const config = ALLOWED_LAYERS[layerId];

  if (!config) {
    return new Response(JSON.stringify({ error: 'Unknown layer id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  try {
    const allFeatures: unknown[] = [];
    let offset = 0;

    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({
        where: config.whereClause ?? '1=1',
        outFields: '*',
        outSR: '4326',
        f: 'geojson',
        resultOffset: String(offset),
        resultRecordCount: String(config.maxRecordCount),
      });

      const res = await fetch(`${config.url}/query?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GlasgowParkingMapEdgeProxy/1.0',
        },
      });

      if (!res.ok) {
        throw new Error(`Upstream ArcGIS HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        type?: string;
        features?: unknown[];
        properties?: { exceededTransferLimit?: boolean };
        error?: { message?: string };
      };

      if (json.error || json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
        throw new Error(json.error?.message ?? 'Invalid upstream GeoJSON');
      }

      allFeatures.push(...json.features);

      const exceeded = Boolean(json.properties?.exceededTransferLimit);
      const fullPage = json.features.length >= config.maxRecordCount;
      if ((!exceeded && !fullPage) || json.features.length === 0) {
        break;
      }
      offset += json.features.length;
    }

    return new Response(
      JSON.stringify({
        type: 'FeatureCollection',
        features: allFeatures,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/geo+json; charset=utf-8',
          // 1 hour CDN edge cache, 24 hour stale-while-revalidate
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream fetch failed';
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}
