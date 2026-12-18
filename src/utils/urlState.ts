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

export function readSharedFeatureId(): string | null {
  if (typeof window === 'undefined') return null;
  return parseSharedFeatureId(window.location.search);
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
