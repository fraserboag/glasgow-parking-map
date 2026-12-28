import type { LayerId } from '../types/parking';

const FEATURE_ID_PREFIX_TO_LAYER: Array<[prefix: string, layerId: LayerId]> = [
  ['council-', 'council-car-parks'],
  ['private-', 'private-car-parks'],
  ['meter-', 'parking-meters'],
  ['disabled-bay-', 'disabled-bays'],
  ['pnr-', 'park-and-ride'],
  ['ev-', 'ev-chargers'],
  ['lez-', 'lez-zone'],
];

const VALID_LAYER_IDS = new Set<LayerId>([
  'council-car-parks',
  'private-car-parks',
  'parking-meters',
  'disabled-bays',
  'ev-chargers',
  'lez-zone',
  'park-and-ride',
]);

export interface InitialViewport {
  lng: number;
  lat: number;
  zoom?: number;
}

/**
 * Infers the layer a serialized feature ID belongs to based on its prefix.
 */
export function inferLayerIdFromFeatureId(featureId: string): LayerId | null {
  for (const [prefix, layerId] of FEATURE_ID_PREFIX_TO_LAYER) {
    if (featureId.startsWith(prefix)) {
      return layerId;
    }
  }
  return null;
}

/**
 * Parses a shared feature ID from a URL query string (`?id=...`, with legacy `?selected=...` fallback).
 */
export function parseSharedFeatureId(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('id')?.trim() || params.get('selected')?.trim();
  return raw || null;
}

/**
 * Parses comma-separated layer IDs from `?layers=lez-zone,disabled-bays`.
 */
export function parseInitialLayers(search: string): LayerId[] {
  const params = new URLSearchParams(search);
  const raw = params.get('layers')?.trim();
  if (!raw) return [];
  const unique = new Set<LayerId>();
  for (const part of raw.split(',')) {
    const id = part.trim() as LayerId;
    if (VALID_LAYER_IDS.has(id)) {
      unique.add(id);
    }
  }
  return Array.from(unique);
}

/**
 * Parses `?lat=55.86&lng=-4.25&z=14.5` viewport params (bounded to Greater Glasgow).
 */
export function parseInitialViewport(search: string): InitialViewport | null {
  const params = new URLSearchParams(search);
  const latRaw = params.get('lat');
  const lngRaw = params.get('lng');
  if (!latRaw || !lngRaw) return null;

  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // Sanity-check within Greater Glasgow bounds
  if (lat < 55.65 || lat > 56.08 || lng < -4.7 || lng > -3.8) return null;

  const zRaw = params.get('z');
  const z = zRaw ? Number(zRaw) : NaN;
  const zoom = Number.isFinite(z) ? Math.min(17, Math.max(12, z)) : undefined;

  return { lng, lat, zoom };
}

/**
 * Parses `?landmark=sec-hydro` to jump straight to a Glasgow landmark and show nearest car parks.
 */
export function parseInitialLandmarkId(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('landmark')?.trim();
  return raw || null;
}

export function readSharedFeatureId(): string | null {
  if (typeof window === 'undefined') return null;
  return parseSharedFeatureId(window.location.search);
}

export function readInitialMapParams(): {
  featureId: string | null;
  layers: LayerId[];
  viewport: InitialViewport | null;
  landmarkId: string | null;
} {
  if (typeof window === 'undefined') {
    return { featureId: null, layers: [], viewport: null, landmarkId: null };
  }
  const search = window.location.search;
  return {
    featureId: parseSharedFeatureId(search),
    layers: parseInitialLayers(search),
    viewport: parseInitialViewport(search),
    landmarkId: parseInitialLandmarkId(search),
  };
}

export function buildShareQuery(featureId: string): string {
  const params = new URLSearchParams();
  params.set('id', featureId);
  return params.toString();
}

export function buildShareUrl(featureId: string): string {
  if (typeof window === 'undefined') return '';
  const query = buildShareQuery(featureId);
  return `${window.location.origin}${window.location.pathname}?${query}`;
}

/**
 * Syncs the current selected feature and non-default layer visibility to the browser URL
 * via `history.replaceState` so page reloads and address-bar copies preserve context.
 */
export function syncUrlState(options: {
  featureId: string | null;
  activeLayers: LayerId[];
  defaultLayers: LayerId[];
}): void {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
    return;
  }

  const params = new URLSearchParams();
  if (options.featureId) {
    params.set('id', options.featureId);
  }

  const defaultSet = new Set(options.defaultLayers);
  const isDefaultLayers =
    options.activeLayers.length === defaultSet.size &&
    options.activeLayers.every((id) => defaultSet.has(id));

  if (!isDefaultLayers && options.activeLayers.length > 0) {
    params.set('layers', options.activeLayers.join(','));
  }

  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState(null, '', nextUrl);
  }
}
