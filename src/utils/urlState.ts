import { GLASGOW_MAX_BOUNDS, LAYER_BY_ID } from '../config/layers';
import type { LayerId, QuickFilterId } from '../types/parking';

export interface UrlMapState {
  lat?: number;
  lng?: number;
  zoom?: number;
  layers?: LayerId[];
  filter?: QuickFilterId;
  selectedId?: string;
}

const VALID_FILTERS = new Set<QuickFilterId>([
  'all',
  'multi-storey',
  'disabled',
  'ev',
  'council',
  'outside-lez',
]);

export function readUrlState(): UrlMapState {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const state: UrlMapState = {};

  const lat = Number(params.get('lat'));
  const lng = Number(params.get('lng'));
  const zoom = Number(params.get('z'));
  const [[minLng, minLat], [maxLng, maxLat]] = GLASGOW_MAX_BOUNDS;
  if (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= minLat &&
    lat <= maxLat &&
    lng >= minLng &&
    lng <= maxLng
  ) {
    state.lat = lat;
    state.lng = lng;
  }
  if (Number.isFinite(zoom) && zoom >= 10 && zoom <= 19) {
    state.zoom = zoom;
  }

  const layersParam = params.get('layers');
  if (layersParam !== null) {
    const parsed = layersParam
      .split(',')
      .map((s) => s.trim())
      .filter((id): id is LayerId => Boolean(LAYER_BY_ID[id]));
    state.layers = parsed;
  }

  const filterParam = params.get('filter') as QuickFilterId | null;
  if (filterParam && VALID_FILTERS.has(filterParam)) {
    state.filter = filterParam;
  }

  const selected = params.get('selected')?.trim();
  if (selected) {
    state.selectedId = selected;
  }

  return state;
}

const FEATURE_ID_PREFIX_TO_LAYER: Array<[prefix: string, layerId: LayerId]> = [
  ['council-', 'council-car-parks'],
  ['private-', 'private-car-parks'],
  ['meter-', 'parking-meters'],
  ['cc-space-', 'city-centre-on-street-all'],
  ['pnr-', 'park-and-ride'],
  ['ev-', 'ev-chargers'],
  ['lez-', 'lez-zone'],
];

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

export function buildUrlQuery(state: UrlMapState): string {
  const params = new URLSearchParams();

  if (state.lat !== undefined && state.lng !== undefined) {
    params.set('lat', state.lat.toFixed(5));
    params.set('lng', state.lng.toFixed(5));
  }
  if (state.zoom !== undefined) {
    params.set('z', state.zoom.toFixed(1));
  }
  if (state.layers) {
    params.set('layers', state.layers.join(','));
  }
  if (state.filter && state.filter !== 'all') {
    params.set('filter', state.filter);
  }
  if (state.selectedId) {
    params.set('selected', state.selectedId);
  }

  return params.toString();
}

export function buildShareUrl(state: UrlMapState): string {
  if (typeof window === 'undefined') return '';
  const query = buildUrlQuery(state);
  return `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ''}`;
}

export function writeUrlState(state: UrlMapState): void {
  if (typeof window === 'undefined') return;
  const query = buildUrlQuery(state);
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
  window.history.replaceState(null, '', nextUrl);
}
