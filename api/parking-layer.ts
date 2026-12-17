/**
 * Vercel Serverless Function: Edge-cached Glasgow Parking & EV Layer Proxy
 *
 * Route: GET /api/parking-layer?id=<layerId>
 *
 * - Strictly allowlists Glasgow City Council ArcGIS layers and Open Charge Map (`ev-chargers`).
 * - Handles ArcGIS `exceededTransferLimit` pagination server-side once.
 * - Keeps `OCM_API_KEY` server-side (never exposed to browser clients).
 * - Caches the full GeoJSON response at Vercel's Edge CDN for 24 hours (7d stale-while-revalidate).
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
  'private-car-parks': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    maxRecordCount: 1000,
  },
  'parking-meters': {
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    maxRecordCount: 1000,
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
};

const MAX_PAGES = 15;
// Greater Glasgow bounding box in OCM format: (northLat,westLng),(southLat,eastLng)
const OCM_GLASGOW_BBOX = '(56.04,-4.65),(55.68,-3.85)';
// Exclude private restricted (2), private notice required (3), and removed/decommissioned (200)
const OCM_EXCLUDED_USAGE_IDS = new Set([2, 3]);
const OCM_EXCLUDED_STATUS_IDS = new Set([200]);

interface OcmConnection {
  ConnectionType?: { Title?: string | null } | null;
  CurrentType?: { Title?: string | null } | null;
  PowerKW?: number | null;
  Quantity?: number | null;
}

interface OcmPoi {
  ID?: number;
  UsageCost?: string | null;
  NumberOfPoints?: number | null;
  DateLastVerified?: string | null;
  UsageTypeID?: number | null;
  StatusTypeID?: number | null;
  UsageType?: { ID?: number; Title?: string | null } | null;
  StatusType?: { ID?: number; Title?: string | null; IsOperational?: boolean | null } | null;
  OperatorInfo?: { Title?: string | null; WebsiteURL?: string | null } | null;
  AddressInfo?: {
    Title?: string | null;
    AddressLine1?: string | null;
    AddressLine2?: string | null;
    Town?: string | null;
    Postcode?: string | null;
    Latitude?: number | null;
    Longitude?: number | null;
    AccessComments?: string | null;
  } | null;
  Connections?: OcmConnection[] | null;
}

function getPowerTier(maxPowerKw: number | null): string {
  if (maxPowerKw === null || !Number.isFinite(maxPowerKw) || maxPowerKw <= 0) return 'unknown';
  if (maxPowerKw >= 100) return 'ultra-rapid';
  if (maxPowerKw >= 43) return 'rapid';
  if (maxPowerKw >= 7) return 'fast';
  return 'slow';
}

function cleanStr(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function convertOcmPoisToGeoJson(pois: OcmPoi[]) {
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
    const groupedConnectors = new Map<
      string,
      { type: string; powerKw: number | null; quantity: number; currentType: string | null }
    >();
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

    const maxPowerKw = connectors.reduce<number | null>((max, c) => {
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
    ].filter((part): part is string => Boolean(part));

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

async function fetchOpenChargeMapGeoJson(): Promise<Response> {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const apiKey = env?.OCM_API_KEY?.trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'Open Charge Map API key (OCM_API_KEY) is not configured' }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    );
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
      'User-Agent': 'GlasgowParkingMapEdgeProxy/1.0',
    },
  });

  if (!res.ok) {
    throw new Error(`Upstream Open Charge Map HTTP ${res.status}`);
  }

  const pois = (await res.json()) as OcmPoi[];
  if (!Array.isArray(pois)) {
    throw new Error('Invalid Open Charge Map payload');
  }

  const geojson = convertOcmPoisToGeoJson(pois);

  return new Response(JSON.stringify(geojson), {
    status: 200,
    headers: {
      'Content-Type': 'application/geo+json; charset=utf-8',
      // 24 hour CDN edge cache, 7 day stale-while-revalidate
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}

// Greater Glasgow bounding box in Overpass format: south,west,north,east
const OSM_DISABLED_BBOX = '55.75,-4.45,55.95,-4.05';
const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const OSM_EXCLUDED_ACCESS = new Set(['private', 'no']);
const COUNCIL_DISABLED_BAYS_URL =
  'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2';
const DISABLED_BAY_DEDUP_METERS = 20;

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

interface SimplePointFeature {
  type: 'Feature';
  id?: string | number;
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: Record<string, unknown>;
}

function parsePositiveInt(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return Math.floor(val);
  if (typeof val === 'string') {
    const parsed = Number.parseInt(val.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function distanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * sinLng * sinLng;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function fetchCouncilDisabledBays(): Promise<SimplePointFeature[]> {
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
      'User-Agent': 'GlasgowParkingMapEdgeProxy/1.0',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Council disabled bays HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    type?: string;
    features?: Array<{
      geometry?: { type?: string; coordinates?: number[] };
      properties?: Record<string, unknown>;
    }>;
  };
  if (json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
    throw new Error('Invalid council disabled bays GeoJSON');
  }

  const out: SimplePointFeature[] = [];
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

function convertOsmDisabledFeatures(
  elements: OverpassElement[],
  councilCoords: Array<[number, number]>,
): SimplePointFeature[] {
  const features: SimplePointFeature[] = [];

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

    const pt: [number, number] = [Math.round(lon * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7];
    if (councilCoords.some((cc) => distanceMeters(pt, cc) < DISABLED_BAY_DEDUP_METERS)) {
      continue;
    }

    const osmId = `${el.type}/${el.id}`;
    const capacity =
      parsePositiveInt(tags['capacity:disabled']) ?? parsePositiveInt(tags.capacity) ?? 1;

    features.push({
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

  return features;
}

async function fetchOsmDisabledBaysGeoJson(): Promise<Response> {
  const query = `[out:json][timeout:20];nwr["amenity"="parking_space"]["parking_space"="disabled"](${OSM_DISABLED_BBOX});out center;`;
  const body = new URLSearchParams({ data: query }).toString();

  // Fetch official council city-centre disabled bays in parallel with Overpass
  const councilPromise = fetchCouncilDisabledBays().catch(() => [] as SimplePointFeature[]);

  let lastError: Error = new Error('Overpass API unavailable');
  let osmElements: OverpassElement[] | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
          Accept: 'application/json',
          'User-Agent': 'GlasgowParkingMapEdgeProxy/1.0',
        },
        body,
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        lastError = new Error(`Upstream Overpass HTTP ${res.status}`);
        continue;
      }

      const json = (await res.json()) as { elements?: OverpassElement[] };
      if (!Array.isArray(json.elements) || json.elements.length === 0) {
        lastError = new Error('Empty Overpass payload');
        continue;
      }

      osmElements = json.elements;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Overpass fetch failed');
    }
  }

  if (!osmElements) {
    throw lastError;
  }

  const councilFeatures = await councilPromise;
  const councilCoords = councilFeatures.map((f) => f.geometry.coordinates);
  const osmFeatures = convertOsmDisabledFeatures(osmElements, councilCoords);

  const geojson = {
    type: 'FeatureCollection',
    features: [...councilFeatures, ...osmFeatures],
  };

  return new Response(JSON.stringify(geojson), {
    status: 200,
    headers: {
      'Content-Type': 'application/geo+json; charset=utf-8',
      // 24 hour CDN edge cache, 7 day stale-while-revalidate
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const layerId = url.searchParams.get('id') ?? '';

  if (layerId === 'ev-chargers') {
    try {
      return await fetchOpenChargeMapGeoJson();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Open Charge Map fetch failed';
      return new Response(JSON.stringify({ error: message }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  }

  if (layerId === 'disabled-bays') {
    try {
      return await fetchOsmDisabledBaysGeoJson();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OpenStreetMap Overpass fetch failed';
      return new Response(JSON.stringify({ error: message }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  }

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
          // 24 hour CDN edge cache, 7 day stale-while-revalidate
          'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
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
