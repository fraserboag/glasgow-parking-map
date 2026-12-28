import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { applyLayerOverrides } from '../../lib/layerOverrides.mjs';
import type { LayerConfig, LayerId } from '../types/parking';
import {
  extractFeatureCoordinates,
  normalizeFeature,
  normalizeMatchKey,
} from './normalizeFeature';

export { extractFeatureCoordinates, normalizeFeature, normalizeMatchKey };

const CACHE_PREFIX = 'glasgow_parking_geojson_v3:';
/** How long before we check the live API in the background again (7 days). */
export const LIVE_REVALIDATE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Cooldown after a failed background live check before trying again (1 hour). */
export const LIVE_FAILURE_COOLDOWN_MS = 60 * 60 * 1000;
/** Skip persisting very large GeoJSON overrides in localStorage to avoid jank / QuotaExceededError. */
const MAX_LOCAL_STORAGE_FEATURES = 2000;
const MAX_LOCAL_STORAGE_BYTES = 250 * 1024;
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
    const tooManyFeatures =
      Boolean(entry.data) && entry.data!.features.length > MAX_LOCAL_STORAGE_FEATURES;
    if (tooManyFeatures) {
      if (entry.status === 'ok' && !entry.matchesSnapshot) {
        storage.removeItem(`${CACHE_PREFIX}${layerId}`);
        return;
      }
      storage.setItem(
        `${CACHE_PREFIX}${layerId}`,
        JSON.stringify({
          checkedAt: entry.checkedAt,
          status: entry.status,
          matchesSnapshot: entry.matchesSnapshot,
        } satisfies PersistedLayerCache),
      );
      return;
    }

    const serialized = JSON.stringify(entry);
    if (entry.data && serialized.length > MAX_LOCAL_STORAGE_BYTES) {
      if (entry.status === 'ok' && !entry.matchesSnapshot) {
        // Avoid persisting a fresh 'ok' marker without the updated data, which would
        // otherwise cause the next load to silently serve the stale bundled snapshot.
        storage.removeItem(`${CACHE_PREFIX}${layerId}`);
        return;
      }
      storage.setItem(
        `${CACHE_PREFIX}${layerId}`,
        JSON.stringify({
          checkedAt: entry.checkedAt,
          status: entry.status,
          matchesSnapshot: entry.matchesSnapshot,
        } satisfies PersistedLayerCache),
      );
      return;
    }

    storage.setItem(`${CACHE_PREFIX}${layerId}`, serialized);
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

function hashString(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashValue(val: unknown, seed: number): number {
  let h = seed >>> 0;
  if (val === null || val === undefined) {
    return hashString('null', h);
  }
  const t = typeof val;
  if (t === 'string') {
    return hashString(`s:${val as string}`, h);
  }
  if (t === 'number' || t === 'boolean') {
    return hashString(`${t}:${String(val)}`, h);
  }
  if (Array.isArray(val)) {
    h = hashString('[', h);
    for (let i = 0; i < val.length; i++) {
      h = Math.imul(h ^ hashValue(val[i], 0x811c9dc5 ^ i), 0x01000193) >>> 0;
    }
    return hashString(']', h);
  }
  if (t === 'object') {
    // Order-independent object hash over key/value pairs
    let xor = 0;
    let sum = 0;
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue;
      const kvHash = hashValue(v, hashString(`k:${k}:`, 0x811c9dc5));
      xor ^= kvHash;
      sum = (sum + kvHash) >>> 0;
    }
    h = Math.imul(h ^ xor, 0x01000193) >>> 0;
    h = Math.imul(h ^ sum, 0x01000193) >>> 0;
    return h;
  }
  return h;
}

function computeCollectionFingerprint(fc: FeatureCollection): [number, number, number, number] {
  let xor1 = 0;
  let sum1 = 0;
  let xor2 = 0;
  let sum2 = 0;

  for (let i = 0; i < fc.features.length; i++) {
    const f = fc.features[i];
    let h1 = hashValue(f.id ?? null, 0x811c9dc5);
    h1 = hashValue(f.geometry ?? null, h1);
    h1 = hashValue(f.properties ?? null, h1);

    let h2 = hashValue(f.id ?? null, 0x9e3779b9);
    h2 = hashValue(f.geometry ?? null, h2);
    h2 = hashValue(f.properties ?? null, h2);

    xor1 ^= h1;
    sum1 = (sum1 + h1) >>> 0;
    xor2 ^= h2;
    sum2 = (sum2 + h2) >>> 0;
  }

  return [xor1, sum1, xor2, sum2];
}

/**
 * Deterministic, order-independent comparison between two GeoJSON FeatureCollections.
 * Uses dual 32-bit FNV-1a structural hashing in O(N) time and O(1) memory instead of
 * allocating and sorting per-feature JSON strings.
 */
export function hasFeatureCollectionChanged(
  a: FeatureCollection,
  b: FeatureCollection,
): boolean {
  if (a.features.length !== b.features.length) return true;
  const fpA = computeCollectionFingerprint(a);
  const fpB = computeCollectionFingerprint(b);
  return fpA[0] !== fpB[0] || fpA[1] !== fpB[1] || fpA[2] !== fpB[2] || fpA[3] !== fpB[3];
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

    if (fresh && cached) {
      if (cached.data) {
        return { data: cached.data, isFallback: false };
      }
      const snapshot = await fetchSnapshotGeoJson(layer, signal);
      if (snapshot) {
        return { data: snapshot, isFallback: false };
      }
    }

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
