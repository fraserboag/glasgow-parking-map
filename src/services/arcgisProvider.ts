import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type {
  CarPark,
  EvCharger,
  LayerConfig,
  LayerId,
  ParkAndRideSite,
  ParkingBay,
  ParkingFeature,
  ParkingMeter,
  ParkingZone,
} from '../types/parking';

const CACHE_PREFIX = 'glasgow_parking_geojson_v2:';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_PAGES = 15;
const LIVE_REQUEST_TIMEOUT_MS = 12_000;

const USE_EDGE_PROXY =
  import.meta.env.VITE_USE_EDGE_PROXY === 'true' ||
  (import.meta.env.PROD && import.meta.env.VITE_USE_EDGE_PROXY !== 'false');

export interface FetchLayerResult {
  data: FeatureCollection;
  isFallback: boolean;
}

interface CachedPayload {
  fetchedAt: number;
  data: FeatureCollection;
}

const memoryCache = new Map<LayerId, CachedPayload>();

function readSessionCache(layerId: LayerId): FeatureCollection | null {
  const mem = memoryCache.get(layerId);
  if (mem && Date.now() - mem.fetchedAt < CACHE_TTL_MS) {
    return mem.data;
  }

  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${layerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload;
    if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS && parsed.data?.type === 'FeatureCollection') {
      memoryCache.set(layerId, parsed);
      return parsed.data;
    }
    sessionStorage.removeItem(`${CACHE_PREFIX}${layerId}`);
  } catch {
    // sessionStorage may be unavailable or full for very large layers
  }
  return null;
}

function writeSessionCache(layerId: LayerId, data: FeatureCollection): void {
  const payload: CachedPayload = { fetchedAt: Date.now(), data };
  memoryCache.set(layerId, payload);
  try {
    // Skip sessionStorage for very large collections (>2000 features) to avoid QuotaExceededError
    if (data.features.length <= 2000) {
      sessionStorage.setItem(`${CACHE_PREFIX}${layerId}`, JSON.stringify(payload));
    }
  } catch {
    // Non-fatal: in-memory cache still holds the data
  }
}

export function clearLayerCache(layerId?: LayerId): void {
  if (layerId) {
    memoryCache.delete(layerId);
    try {
      sessionStorage.removeItem(`${CACHE_PREFIX}${layerId}`);
    } catch {
      // ignore
    }
    return;
  }
  memoryCache.clear();
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}

interface ArcGisGeoJsonResponse extends FeatureCollection {
  properties?: {
    exceededTransferLimit?: boolean;
  };
  error?: {
    code?: number;
    message?: string;
  };
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } finally {
    globalThis.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Fetches a complete ArcGIS FeatureServer / MapServer layer as GeoJSON,
 * automatically handling `exceededTransferLimit` pagination via `resultOffset`
 * and falling back to a bundled static snapshot if the live council server is unavailable.
 */
export async function fetchLayerGeoJson(
  layer: LayerConfig,
  signal?: AbortSignal,
  bypassCache = false,
): Promise<FetchLayerResult> {
  if (!bypassCache) {
    const cached = readSessionCache(layer.id);
    if (cached) return { data: cached, isFallback: false };
  }

  try {
    // In production on Vercel, prefer the 1h edge-cached `/api/parking-layer` proxy
    // so traffic spikes do not overload Glasgow City Council's ArcGIS servers.
    if (USE_EDGE_PROXY) {
      try {
        const proxyRes = await fetchWithTimeout(
          `/api/parking-layer?id=${encodeURIComponent(layer.id)}`,
          LIVE_REQUEST_TIMEOUT_MS,
          signal,
        );
        if (proxyRes.ok) {
          const proxyJson = (await proxyRes.json()) as FeatureCollection;
          if (
            proxyJson.type === 'FeatureCollection' &&
            Array.isArray(proxyJson.features) &&
            (proxyJson.features.length > 0 || !layer.fallbackUrl)
          ) {
            writeSessionCache(layer.id, proxyJson);
            return { data: proxyJson, isFallback: false };
          }
        }
      } catch (proxyErr) {
        if (proxyErr instanceof DOMException && proxyErr.name === 'AbortError' && signal?.aborted) {
          throw proxyErr;
        }
        // Fall through to direct ArcGIS query (e.g. during local `vite preview`)
      }
    }

    const allFeatures: Feature<Geometry>[] = [];
    const pageSize = layer.maxRecordCount || 1000;
    const whereClause = layer.whereClause ?? '1=1';
    let offset = 0;

    for (let page = 0; page < MAX_PAGES; page++) {
      const params = new URLSearchParams({
        where: whereClause,
        outFields: '*',
        outSR: '4326',
        f: 'geojson',
        resultOffset: String(offset),
        resultRecordCount: String(pageSize),
      });

      const response = await fetchWithTimeout(
        `${layer.url}/query?${params.toString()}`,
        LIVE_REQUEST_TIMEOUT_MS,
        signal,
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${layer.shortName}`);
      }

      const json = (await response.json()) as ArcGisGeoJsonResponse;
      if (json.error) {
        throw new Error(json.error.message || `ArcGIS error ${json.error.code ?? ''}`);
      }
      if (json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
        throw new Error(`Invalid GeoJSON response for ${layer.shortName}`);
      }

      allFeatures.push(...json.features);

      const exceeded = Boolean(json.properties?.exceededTransferLimit);
      const fullPageReturned = json.features.length >= pageSize;
      if (!exceeded && !fullPageReturned) {
        break;
      }
      if (json.features.length === 0) {
        break;
      }

      offset += json.features.length;
    }

    if (allFeatures.length === 0 && layer.fallbackUrl) {
      throw new Error(`Empty GeoJSON response for ${layer.shortName}`);
    }

    const collection: FeatureCollection = {
      type: 'FeatureCollection',
      features: allFeatures,
    };

    writeSessionCache(layer.id, collection);
    return { data: collection, isFallback: false };
  } catch (liveErr) {
    // Attempt static fallback snapshot if configured
    if (layer.fallbackUrl) {
      try {
        const fbRes = await fetch(layer.fallbackUrl, {
          signal,
          headers: { Accept: 'application/json' },
        });
        if (fbRes.ok) {
          const fbJson = (await fbRes.json()) as FeatureCollection;
          if (fbJson.type === 'FeatureCollection' && Array.isArray(fbJson.features)) {
            return { data: fbJson, isFallback: true };
          }
        }
      } catch {
        // Fall through to throw original live error
      }
    }
    throw liveErr;
  }
}

function cleanString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function normalizeMatchKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/car\s*park/g, '')
    .replace(/multi[- ]?storey/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function extractFeatureCoordinates(geometry: Geometry | null | undefined): [number, number] | null {
  if (!geometry) return null;
  if (geometry.type === 'Point') {
    return [geometry.coordinates[0], geometry.coordinates[1]];
  }
  if (geometry.type === 'LineString' && geometry.coordinates.length > 0) {
    const mid = geometry.coordinates[Math.floor(geometry.coordinates.length / 2)];
    return [mid[0], mid[1]];
  }
  if (geometry.type === 'Polygon' && geometry.coordinates[0]?.length > 0) {
    const ring = geometry.coordinates[0];
    const sum = ring.reduce(
      (acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]],
      [0, 0] as [number, number],
    );
    return [sum[0] / ring.length, sum[1] / ring.length];
  }
  if (geometry.type === 'MultiPolygon' && geometry.coordinates[0]?.[0]?.length > 0) {
    const ring = geometry.coordinates[0][0];
    const sum = ring.reduce(
      (acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]],
      [0, 0] as [number, number],
    );
    return [sum[0] / ring.length, sum[1] / ring.length];
  }
  return null;
}

/**
 * Normalizes a raw ArcGIS GeoJSON feature into a strongly typed domain model.
 */
export function normalizeFeature(
  layerId: LayerId,
  raw: Record<string, unknown>,
  coordinates: [number, number] | null,
): ParkingFeature {
  switch (layerId) {
    case 'council-car-parks': {
      const name = cleanString(raw.NAME) ?? 'Council Car Park';
      const id = `council-${raw.OBJECTID_1 ?? raw.OBJECTID ?? name}`;
      const carPark: CarPark = {
        kind: 'car_park',
        id,
        layerId,
        name,
        coordinates,
        address: cleanString(raw.LOCATION),
        postcode: null,
        operator: 'Glasgow City Council',
        ownership: 'Council',
        controlType: cleanString(raw.TYPE) ?? cleanString(raw.WORKTEXT),
        nearbyLandmarks: cleanString(raw.WHATS_LOCA),
        totalCapacity: null,
        disabledSpaces: null,
        evSpaces: null,
        infoUrl: cleanString(raw.HYPERLINK),
        normalizedMatchKey: normalizeMatchKey(name),
      };
      return carPark;
    }

    case 'city-centre-mscp': {
      const name = cleanString(raw.Name) ?? 'Multi-Storey Car Park';
      const id = `mscp-${raw.OBJECTID ?? raw.Id ?? name}`;
      const rawOwnership = cleanString(raw.Ownership)?.toLowerCase();
      const ownership: CarPark['ownership'] =
        rawOwnership === 'council' || rawOwnership === 'public'
          ? 'Council'
          : rawOwnership === 'private'
            ? 'Private'
            : 'Unknown';

      const carPark: CarPark = {
        kind: 'car_park',
        id,
        layerId,
        name,
        coordinates,
        address: cleanString(raw.Address),
        postcode: cleanString(raw.Postcode),
        operator: cleanString(raw.Operator),
        ownership,
        controlType: 'Multi-Storey Car Park',
        nearbyLandmarks: null,
        totalCapacity: cleanNumber(raw.Total),
        disabledSpaces: cleanNumber(raw.Disabled),
        evSpaces: cleanNumber(raw.EV_spaces),
        infoUrl: null,
        normalizedMatchKey: normalizeMatchKey(name),
      };
      return carPark;
    }

    case 'parking-meters': {
      const street = cleanString(raw.STREET);
      const machineNumber = cleanString(raw.MACHINENUMBER);
      const name = street
        ? `Parking Meter (${street})`
        : machineNumber
          ? `Parking Meter #${machineNumber}`
          : 'Parking Meter';

      const meter: ParkingMeter = {
        kind: 'parking_meter',
        id: `meter-${raw.OBJECTID ?? machineNumber ?? 'unknown'}`,
        layerId,
        name,
        coordinates,
        street,
        location: cleanString(raw.LOCATION),
        sideOfStreet: cleanString(raw.SIDEOFSTREET),
        zone: cleanString(raw.ZONE),
        machineNumber,
        model: cleanString(raw.MODEL),
      };
      return meter;
    }

    case 'on-street-bays': {
      const street = cleanString(raw.Street);
      const bayType = cleanString(raw.Type) ?? 'On-Street Parking';
      const isDisabled = bayType.toLowerCase().includes('disabled');
      const bay: ParkingBay = {
        kind: 'parking_bay',
        id: `bay-${raw.OBJECTID ?? raw.id ?? street ?? 'unknown'}`,
        layerId,
        name: street ? `${street} (${bayType})` : bayType,
        coordinates,
        street,
        bayType,
        spaces: cleanNumber(raw.Spaces),
        area: cleanString(raw.Location),
        isDisabled,
      };
      return bay;
    }

    case 'city-centre-on-street-all': {
      const rawType = cleanString(raw.type) ?? 'regular';
      const isDisabled = String(raw.disabled ?? '0') === '1' || rawType.toLowerCase().includes('disabled');
      const bayType = isDisabled
        ? 'Disabled On-Street Space'
        : rawType.charAt(0).toUpperCase() + rawType.slice(1) + ' On-Street Space';

      const bay: ParkingBay = {
        kind: 'parking_bay',
        id: `cc-space-${raw.OBJECTID ?? raw.Id ?? 'unknown'}`,
        layerId,
        name: bayType,
        coordinates,
        street: null,
        bayType,
        spaces: cleanNumber(raw.total) ?? 1,
        area: 'Glasgow City Centre',
        isDisabled,
      };
      return bay;
    }

    case 'park-and-ride': {
      const name = cleanString(raw.Location) ?? 'Park & Ride Site';
      const site: ParkAndRideSite = {
        kind: 'park_and_ride',
        id: `pnr-${raw.FID ?? name}`,
        layerId,
        name,
        coordinates,
        status: cleanString(raw.Status) ?? 'Current',
      };
      return site;
    }

    case 'lez-zone': {
      const rawArea = cleanNumber(raw['SHAPE.AREA']) ?? cleanNumber(raw.Shape__Area);
      const areaSqKm = rawArea ? Number((rawArea / 1_000_000).toFixed(2)) : null;
      const zone: ParkingZone = {
        kind: 'parking_zone',
        id: `lez-${raw.OBJECTID ?? 1}`,
        layerId,
        name: 'Glasgow Low Emission Zone (LEZ)',
        coordinates,
        zoneType: 'Low Emission Zone',
        areaSqKm,
        description:
          'Active 24/7 across Glasgow City Centre. Non-compliant vehicles entering this boundary face penalty charges.',
        infoUrl: 'https://www.glasgow.gov.uk/LEZ',
      };
      return zone;
    }

    case 'ev-chargers': {
      const name = cleanString(raw.Name) ?? 'EV Charging Location';
      const inScopeVal = cleanString(raw.In_Scope)?.toLowerCase();
      const charger: EvCharger = {
        kind: 'ev_charger',
        id: `ev-${raw.OBJECTID ?? raw.fid ?? name}`,
        layerId,
        name,
        coordinates,
        postcode: cleanString(raw.Postcode),
        siteType: cleanString(raw.Type) ?? cleanString(raw.Location),
        chargers7kW: cleanNumber(raw.No_7) ?? 0,
        chargers22kW: cleanNumber(raw.No_22) ?? 0,
        chargers50kW: cleanNumber(raw.No_50) ?? 0,
        inScope: inScopeVal !== 'no',
        connectivity: cleanString(raw.Connectivity),
      };
      return charger;
    }
  }
}
