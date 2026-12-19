import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { applyLayerOverrides } from '../../lib/layerOverrides.mjs';
import type {
  CarPark,
  EvChargerSite,
  EvConnector,
  EvPowerTier,
  LayerConfig,
  LayerId,
  ParkAndRideSite,
  ParkingBay,
  ParkingFeature,
  ParkingMeter,
  ParkingZone,
} from '../types/parking';

const CACHE_PREFIX = 'glasgow_parking_geojson_v3:';
/** How long before we check the live API in the background again (7 days). */
export const LIVE_REVALIDATE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Cooldown after a failed background live check before trying again (1 hour). */
export const LIVE_FAILURE_COOLDOWN_MS = 60 * 60 * 1000;
/** Skip persisting very large GeoJSON overrides in localStorage to avoid QuotaExceededError. */
const MAX_LOCAL_STORAGE_FEATURES = 2000;
const MAX_PAGES = 15;
const LIVE_REQUEST_TIMEOUT_MS = 12_000;

const USE_EDGE_PROXY =
  import.meta.env.VITE_USE_EDGE_PROXY === 'true' ||
  (import.meta.env.PROD && import.meta.env.VITE_USE_EDGE_PROXY !== 'false');

export interface FetchLayerResult {
  data: FeatureCollection;
  isFallback: boolean;
}

interface PersistedLayerCache {
  checkedAt: number;
  status: 'ok' | 'failed';
  /** True when live data matched the bundled static snapshot (no need to duplicate GeoJSON). */
  matchesSnapshot?: boolean;
  /** Stored when live data differed from the bundled snapshot, or when no snapshot exists. */
  data?: FeatureCollection;
}

const memoryCache = new Map<LayerId, PersistedLayerCache>();
const snapshotMemoryCache = new Map<LayerId, FeatureCollection>();
const backgroundRevalidating = new Set<LayerId>();

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readPersistedCache(layerId: LayerId): PersistedLayerCache | null {
  const mem = memoryCache.get(layerId);
  if (mem) return mem;

  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(`${CACHE_PREFIX}${layerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLayerCache;
    if (
      typeof parsed?.checkedAt === 'number' &&
      (parsed.status === 'ok' || parsed.status === 'failed')
    ) {
      if (parsed.data && parsed.data.type !== 'FeatureCollection') {
        storage.removeItem(`${CACHE_PREFIX}${layerId}`);
        return null;
      }
      const normalizedEntry: PersistedLayerCache = parsed.data
        ? { ...parsed, data: applyLayerOverrides(layerId, parsed.data) }
        : parsed;
      memoryCache.set(layerId, normalizedEntry);
      return normalizedEntry;
    }
    storage.removeItem(`${CACHE_PREFIX}${layerId}`);
  } catch {
    // localStorage may be unavailable or corrupted
  }
  return null;
}

function writePersistedCache(layerId: LayerId, entry: PersistedLayerCache): void {
  memoryCache.set(layerId, entry);
  const storage = getStorage();
  if (!storage) return;

  try {
    const isTooLargeToPersist =
      Boolean(entry.data) && entry.data!.features.length > MAX_LOCAL_STORAGE_FEATURES;
    if (isTooLargeToPersist && entry.status === 'ok' && !entry.matchesSnapshot) {
      // Avoid persisting a fresh 'ok' marker without the updated data, which would
      // otherwise cause the next load to silently serve the stale bundled snapshot.
      storage.removeItem(`${CACHE_PREFIX}${layerId}`);
      return;
    }
    const toStore: PersistedLayerCache = isTooLargeToPersist
      ? {
          checkedAt: entry.checkedAt,
          status: entry.status,
          matchesSnapshot: entry.matchesSnapshot,
        }
      : entry;
    storage.setItem(`${CACHE_PREFIX}${layerId}`, JSON.stringify(toStore));
  } catch {
    // Non-fatal: in-memory cache still holds the entry
  }
}

function isCacheFresh(entry: PersistedLayerCache | null): boolean {
  if (!entry) return false;
  const age = Date.now() - entry.checkedAt;
  if (entry.status === 'ok') {
    return age < LIVE_REVALIDATE_TTL_MS;
  }
  return age < LIVE_FAILURE_COOLDOWN_MS;
}

export function clearLayerCache(layerId?: LayerId): void {
  const storage = getStorage();
  if (layerId) {
    memoryCache.delete(layerId);
    snapshotMemoryCache.delete(layerId);
    try {
      storage?.removeItem(`${CACHE_PREFIX}${layerId}`);
    } catch {
      // ignore
    }
    return;
  }
  memoryCache.clear();
  snapshotMemoryCache.clear();
  try {
    if (storage) {
      Object.keys(storage)
        .filter((k) => k.startsWith(CACHE_PREFIX))
        .forEach((k) => storage.removeItem(k));
    }
  } catch {
    // ignore
  }
}

/**
 * Deterministic comparison between two GeoJSON FeatureCollections.
 * Ignores feature ordering and top-level metadata (e.g. `crs`, `exceededTransferLimit`)
 * so we only trigger a dynamic UI update when geometries or properties actually changed.
 */
export function hasFeatureCollectionChanged(
  a: FeatureCollection,
  b: FeatureCollection,
): boolean {
  if (a.features.length !== b.features.length) return true;

  const sigsA = a.features
    .map((f) => JSON.stringify([f.id ?? null, f.geometry ?? null, f.properties ?? null]))
    .sort();
  const sigsB = b.features
    .map((f) => JSON.stringify([f.id ?? null, f.geometry ?? null, f.properties ?? null]))
    .sort();

  for (let i = 0; i < sigsA.length; i++) {
    if (sigsA[i] !== sigsB[i]) return true;
  }
  return false;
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

async function fetchSnapshotGeoJson(
  layer: LayerConfig,
  signal?: AbortSignal,
): Promise<FeatureCollection | null> {
  if (!layer.fallbackUrl) return null;

  const memSnapshot = snapshotMemoryCache.get(layer.id);
  if (memSnapshot) return memSnapshot;

  try {
    const res = await fetch(layer.fallbackUrl, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as FeatureCollection;
    if (json.type === 'FeatureCollection' && Array.isArray(json.features)) {
      const patched = applyLayerOverrides(layer.id, json);
      snapshotMemoryCache.set(layer.id, patched);
      return patched;
    }
  } catch {
    // Snapshot unavailable
  }
  return null;
}

async function fetchLiveGeoJson(
  layer: LayerConfig,
  signal?: AbortSignal,
): Promise<FeatureCollection> {
  // Proxy-only layers (such as Open Charge Map, which requires a server-side API key)
  // always fetch through `/api/parking-layer` and never call direct ArcGIS endpoints.
  if (layer.proxyOnly) {
    const proxyRes = await fetchWithTimeout(
      `/api/parking-layer?id=${encodeURIComponent(layer.id)}`,
      LIVE_REQUEST_TIMEOUT_MS,
      signal,
    );
    if (!proxyRes.ok) {
      let detail = `HTTP ${proxyRes.status}`;
      try {
        const errBody = (await proxyRes.json()) as { error?: string };
        if (errBody?.error) detail = errBody.error;
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(detail);
    }
    const proxyJson = (await proxyRes.json()) as FeatureCollection;
    if (
      proxyJson.type !== 'FeatureCollection' ||
      !Array.isArray(proxyJson.features) ||
      (proxyJson.features.length === 0 && Boolean(layer.fallbackUrl))
    ) {
      throw new Error(`Invalid or empty GeoJSON response for ${layer.shortName}`);
    }
    return applyLayerOverrides(layer.id, proxyJson);
  }

  // In production on Vercel, prefer the edge-cached `/api/parking-layer` proxy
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
          return applyLayerOverrides(layer.id, proxyJson);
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

  return applyLayerOverrides(layer.id, {
    type: 'FeatureCollection',
    features: allFeatures,
  });
}

function scheduleBackgroundTask(task: () => void): void {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => task(), { timeout: 3000 });
  } else {
    task();
  }
}

/**
 * Loads a parking layer using a snapshot-first, infrequently revalidated strategy:
 *
 * 1. If a cached live check is still fresh (within 7 days), returns the cached
 *    live data (or local snapshot when live matched the snapshot) with zero live API calls.
 * 2. Otherwise, immediately serves the bundled static snapshot (if available) so
 *    the map renders instantaneously, and kicks off a single non-blocking live check
 *    in the background. `onLiveUpdate` is only invoked if the live response differs
 *    from the snapshot.
 * 3. When `bypassCache` is true (manual retry/refresh), queries the live API directly
 *    and falls back to the bundled snapshot if the live endpoint fails.
 */
export async function fetchLayerGeoJson(
  layer: LayerConfig,
  signal?: AbortSignal,
  bypassCache = false,
  onLiveUpdate?: (data: FeatureCollection) => void,
): Promise<FetchLayerResult> {
  if (!bypassCache) {
    const cached = readPersistedCache(layer.id);
    const fresh = isCacheFresh(cached);

    // 1. Fresh cache hit: serve immediately without hitting the live API
    if (fresh && cached) {
      if (cached.data) {
        return { data: cached.data, isFallback: false };
      }
      const snapshot = await fetchSnapshotGeoJson(layer, signal);
      if (snapshot) {
        return { data: snapshot, isFallback: false };
      }
    }

    // 2. Stale or uncached, but we have a bundled snapshot (or stale cached live data):
    //    return immediately and revalidate in the background (deduplicated per layer).
    const initialData = cached?.data ?? (await fetchSnapshotGeoJson(layer, signal));
    if (initialData) {
      if (!backgroundRevalidating.has(layer.id)) {
        backgroundRevalidating.add(layer.id);
        scheduleBackgroundTask(() => {
          void (async () => {
            try {
              const liveData = await fetchLiveGeoJson(layer, signal);
              const snapshot =
                snapshotMemoryCache.get(layer.id) ?? (await fetchSnapshotGeoJson(layer, signal));
              const matchesSnapshot = snapshot
                ? !hasFeatureCollectionChanged(snapshot, liveData)
                : false;

              writePersistedCache(layer.id, {
                checkedAt: Date.now(),
                status: 'ok',
                matchesSnapshot,
                ...(matchesSnapshot ? {} : { data: liveData }),
              });

              const changedFromInitial =
                initialData === snapshot
                  ? !matchesSnapshot
                  : hasFeatureCollectionChanged(initialData, liveData);
              if (changedFromInitial) {
                onLiveUpdate?.(liveData);
              }
            } catch {
              // Live API unavailable or timed out: stay on snapshot and back off for 1 hour
              writePersistedCache(layer.id, {
                checkedAt: Date.now(),
                status: 'failed',
                ...(cached?.data ? { data: cached.data } : {}),
              });
            } finally {
              backgroundRevalidating.delete(layer.id);
            }
          })();
        });
      }

      return { data: initialData, isFallback: false };
    }
  }

  // 3. Forced live fetch (bypassCache=true) or layer has no bundled snapshot
  try {
    const liveData = await fetchLiveGeoJson(layer, signal);
    const snapshot = snapshotMemoryCache.get(layer.id) ?? null;
    const matchesSnapshot = snapshot ? !hasFeatureCollectionChanged(snapshot, liveData) : false;

    writePersistedCache(layer.id, {
      checkedAt: Date.now(),
      status: 'ok',
      matchesSnapshot,
      ...(matchesSnapshot ? {} : { data: liveData }),
    });

    return { data: liveData, isFallback: false };
  } catch (liveErr) {
    const snapshot = await fetchSnapshotGeoJson(layer, signal);
    if (snapshot) {
      writePersistedCache(layer.id, {
        checkedAt: Date.now(),
        status: 'failed',
      });
      return { data: snapshot, isFallback: true };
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
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Normalizes car park capacity counts from upstream ArcGIS attributes.
 * Glasgow City Council's city-centre MSCP layer uses `Total: 1` (with `Disabled: 0`,
 * `EV_spaces: 0`) as a placeholder for sites whose capacity isn't recorded (e.g.
 * NHS Glasgow Royal Infirmary). Treat `Total <= 1` as unknown rather than showing "1".
 */
function cleanCarParkCapacities(raw: Record<string, unknown>): {
  totalCapacity: number | null;
  disabledSpaces: number | null;
  evSpaces: number | null;
} {
  const rawTotal = cleanNumber(raw.Total);
  const rawDisabled = cleanNumber(raw.Disabled);
  const rawEv = cleanNumber(raw.EV_spaces);

  if (rawTotal !== null && rawTotal <= 1) {
    return {
      totalCapacity: null,
      disabledSpaces: rawDisabled !== null && rawDisabled > 0 ? rawDisabled : null,
      evSpaces: rawEv !== null && rawEv > 0 ? rawEv : null,
    };
  }

  return {
    totalCapacity: rawTotal,
    disabledSpaces: rawDisabled,
    evSpaces: rawEv,
  };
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

function normalizeDisabledBay(
  layerId: 'disabled-bays',
  idPrefix: string,
  raw: Record<string, unknown>,
  coordinates: [number, number] | null,
  isCouncil: boolean,
  defaultArea: string,
): ParkingBay {
  const sourceId = cleanString(raw.sourceId) ?? cleanString(raw.osmId) ?? 'unknown';
  const street = cleanString(raw.street);
  const customName = cleanString(raw.name);
  const name =
    customName ??
    (isCouncil
      ? 'Blue Badge On-Street Space'
      : street
        ? `Blue Badge Bay (${street})`
        : 'Blue Badge Bay');
  const rawParkingType = cleanString(raw.parkingType);
  const bayType = isCouncil
    ? 'Blue Badge On-Street Space'
    : rawParkingType
      ? `${rawParkingType
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())} Blue Badge Bay`
      : 'Blue Badge Bay';
  const rawAccess = cleanString(raw.access);
  const access = rawAccess ? rawAccess.charAt(0).toUpperCase() + rawAccess.slice(1) : null;
  const rawSurface = cleanString(raw.surface);
  const surface = rawSurface
    ? rawSurface.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : null;

  return {
    kind: 'parking_bay',
    id: `${idPrefix}${sourceId.replace(/\//g, '-')}`,
    layerId,
    name,
    coordinates,
    street,
    bayType,
    spaces: cleanNumber(raw.capacity),
    area: cleanString(raw.area) ?? defaultArea,
    isDisabled: true,
    access,
    surface,
    fee: cleanString(raw.fee),
    maxStay: cleanString(raw.maxstay),
    operator: cleanString(raw.operator),
    infoUrl: cleanString(raw.osmUrl),
    isCommunityMapped: !isCouncil,
  };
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
      const rawType = cleanString(raw.TYPE);
      const rawWorktext = cleanString(raw.WORKTEXT);
      const isMultiStorey = Boolean(rawWorktext?.toLowerCase().includes('multi'));
      const controlType =
        isMultiStorey && rawType ? `Multi-Storey · ${rawType}` : rawType ?? rawWorktext;
      const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(raw);
      const carPark: CarPark = {
        kind: 'car_park',
        id,
        layerId,
        name,
        coordinates,
        address: cleanString(raw.Address) ?? cleanString(raw.LOCATION),
        postcode: cleanString(raw.Postcode),
        operator: cleanString(raw.Operator) ?? 'Glasgow City Council',
        ownership: 'Council',
        controlType,
        nearbyLandmarks: cleanString(raw.WHATS_LOCA),
        totalCapacity,
        disabledSpaces,
        evSpaces,
        infoUrl: cleanString(raw.HYPERLINK),
        normalizedMatchKey: normalizeMatchKey(name),
      };
      return carPark;
    }

    case 'private-car-parks': {
      const name = cleanString(raw.Name) ?? 'Car Park';
      const id = `private-${raw.OBJECTID ?? raw.Id ?? name}`;
      const rawOwnership = cleanString(raw.Ownership)?.toLowerCase();
      const ownership: CarPark['ownership'] =
        rawOwnership === 'private'
          ? 'Private'
          : rawOwnership === 'public'
            ? 'Public'
            : 'Unknown';

      const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(raw);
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
        totalCapacity,
        disabledSpaces,
        evSpaces,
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

    case 'disabled-bays': {
      const isCouncil = cleanString(raw.source)?.toLowerCase() === 'council';
      return normalizeDisabledBay(
        layerId,
        'disabled-bay-',
        raw,
        coordinates,
        isCouncil,
        isCouncil ? 'Glasgow City Centre' : 'Greater Glasgow',
      );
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

    case 'ev-chargers': {
      const ocmId = cleanNumber(raw.ocmId);
      const name = cleanString(raw.name) ?? 'EV Charging Station';
      const rawTier = cleanString(raw.powerTier);
      const powerTier: EvPowerTier =
        rawTier === 'ultra-rapid' ||
        rawTier === 'rapid' ||
        rawTier === 'fast' ||
        rawTier === 'slow'
          ? rawTier
          : 'unknown';

      let connectors: EvConnector[] = [];
      if (typeof raw.connectorsJson === 'string' && raw.connectorsJson.length > 0) {
        try {
          const parsed = JSON.parse(raw.connectorsJson) as unknown;
          if (Array.isArray(parsed)) {
            connectors = parsed
              .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
              .map((c) => ({
                type: cleanString(c.type) ?? 'Standard Connector',
                powerKw: cleanNumber(c.powerKw),
                quantity: cleanNumber(c.quantity),
                currentType: cleanString(c.currentType),
              }));
          }
        } catch {
          // ignore malformed connector payload
        }
      }

      const rawOp = raw.isOperational;
      const isOperational = rawOp === false || rawOp === 'false' ? false : true;

      const charger: EvChargerSite = {
        kind: 'ev_charger',
        id: `ev-${ocmId ?? normalizeMatchKey(name) ?? 'unknown'}`,
        layerId,
        name,
        coordinates,
        ocmId,
        address: cleanString(raw.address),
        postcode: cleanString(raw.postcode),
        operator: cleanString(raw.operator),
        usageType: cleanString(raw.usageType),
        usageCost: cleanString(raw.usageCost),
        status: cleanString(raw.status),
        isOperational,
        numberOfPoints: cleanNumber(raw.numberOfPoints),
        maxPowerKw: cleanNumber(raw.maxPowerKw),
        powerTier,
        connectors,
        connectorsSummary: cleanString(raw.connectorsSummary),
        accessComments: cleanString(raw.accessComments),
        infoUrl: cleanString(raw.infoUrl),
        operatorUrl: cleanString(raw.operatorUrl),
        lastVerified: cleanString(raw.lastVerified),
      };
      return charger;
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
  }
}
