import type { FeatureCollection } from 'geojson';
import {
  formatDistance,
  hasPolygonFeatures,
  haversineMeters,
  isPointInsidePolygons,
  reconcileCarParkLayers,
} from '../../lib/spatialCore.mjs';
import type { CarPark, LayerId, ParkingFeature } from '../types/parking';
import {
  extractFeatureCoordinates,
  getRawFeatureId,
  normalizeFeature,
  normalizeMatchKey,
} from '../services/normalizeFeature';
import { inferLayerIdFromFeatureId } from './urlState';

export {
  formatDistance,
  hasPolygonFeatures,
  haversineMeters,
  isPointInsidePolygons,
  reconcileCarParkLayers,
};

function hasPositiveNumericProperty(
  props: Record<string, unknown> | null | undefined,
  key: string,
): boolean {
  if (!props) return false;
  const raw = props[key];
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0;
  if (typeof raw === 'string') {
    const parsed = Number(raw.trim());
    return Number.isFinite(parsed) && parsed > 0;
  }
  return false;
}

/**
 * Returns true if a raw GeoJSON car park feature's properties indicate at least one EV charging bay.
 */
export function hasEvCharging(props?: Record<string, unknown> | null): boolean {
  return hasPositiveNumericProperty(props, 'EV_spaces');
}

/**
 * Returns true if a raw GeoJSON car park feature's properties indicate at least one Blue Badge bay.
 */
export function hasDisabledSpaces(props?: Record<string, unknown> | null): boolean {
  return hasPositiveNumericProperty(props, 'Disabled');
}

/**
 * Counts how many features in a car park FeatureCollection match at least one requested facility.
 */
export function countCarParksWithFacilities(
  fc: FeatureCollection | undefined,
  facilities: { ev?: boolean; disabled?: boolean },
): number {
  if (!fc || (!facilities.ev && !facilities.disabled)) return 0;
  let count = 0;
  for (const feat of fc.features) {
    const props = (feat.properties ?? null) as Record<string, unknown> | null;
    if (
      (facilities.ev && hasEvCharging(props)) ||
      (facilities.disabled && hasDisabledSpaces(props))
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Returns true if the given feature is currently rendered on the map under the active layer visibility.
 * Accounts for EV-equipped and Blue Badge car parks remaining visible when `ev-chargers` or
 * `disabled-bays` is enabled even if their parent car park layer is toggled off.
 */
export function isFeatureVisible(
  feature: ParkingFeature,
  visibility: Record<LayerId, boolean>,
): boolean {
  if (visibility[feature.layerId]) return true;
  if (
    feature.kind === 'car_park' &&
    (feature.layerId === 'council-car-parks' || feature.layerId === 'private-car-parks')
  ) {
    if (visibility['ev-chargers'] && (feature.evSpaces ?? 0) > 0) {
      return true;
    }
    if (visibility['disabled-bays'] && (feature.disabledSpaces ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

export interface CarParkCatalogEntry {
  carPark: CarPark;
  /** `true` if inside LEZ, `false` if confirmed outside LEZ, `null` if LEZ boundary is unavailable. */
  insideLez: boolean | null;
}

export interface NearestCarParkItem extends CarParkCatalogEntry {
  distanceMeters: number;
}

/**
 * Builds the deduplicated list of all loaded Car Parks (Council + Private) with their
 * LEZ classification computed once per `layerData` change.
 */
export function buildCarParkCatalog(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
): CarParkCatalogEntry[] {
  const lezFc = layerData['lez-zone'];
  const hasLezBoundary = hasPolygonFeatures(lezFc);
  const entries: CarParkCatalogEntry[] = [];
  const seenKeys = new Set<string>();

  const sourceIds: LayerId[] = ['council-car-parks', 'private-car-parks'];
  for (const layerId of sourceIds) {
    const rawFc = layerData[layerId];
    if (!rawFc) continue;

    for (const feat of rawFc.features) {
      const coords = extractFeatureCoordinates(feat.geometry);
      const normalized = normalizeFeature(
        layerId,
        (feat.properties ?? {}) as Record<string, unknown>,
        coords,
      );
      if (normalized.kind !== 'car_park') continue;

      if (seenKeys.has(normalized.normalizedMatchKey)) continue;
      seenKeys.add(normalized.normalizedMatchKey);

      const insideLez =
        hasLezBoundary && coords ? isPointInsidePolygons(coords, lezFc) : null;

      entries.push({
        carPark: normalized,
        insideLez,
      });
    }
  }

  return entries;
}

/**
 * Sorts a pre-normalized car park catalog by straight-line distance from a reference point.
 */
export function sortNearestCarParks(
  catalog: CarParkCatalogEntry[],
  referencePoint: [number, number] | null,
): NearestCarParkItem[] {
  const items: NearestCarParkItem[] = catalog.map((entry) => ({
    ...entry,
    distanceMeters:
      entry.carPark.coordinates && referencePoint
        ? haversineMeters(referencePoint, entry.carPark.coordinates)
        : Number.POSITIVE_INFINITY,
  }));

  if (referencePoint) {
    items.sort((a, b) => a.distanceMeters - b.distanceMeters);
  } else {
    items.sort((a, b) => a.carPark.name.localeCompare(b.carPark.name));
  }

  return items;
}

/**
 * Extracts and deduplicates all loaded Car Parks (Council + Multi-Storey),
 * sorted by distance from a reference point.
 */
export function getCarParkList(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
  referencePoint: [number, number] | null,
): NearestCarParkItem[] {
  return sortNearestCarParks(buildCarParkCatalog(layerData), referencePoint);
}

/**
 * Finds any normalized parking feature by its serialized ID across all loaded layers.
 * Checks the inferred target layer first and matches raw IDs before normalizing.
 */
export function findFeatureById(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
  featureId: string,
): ParkingFeature | null {
  const inferredLayer = inferLayerIdFromFeatureId(featureId);
  const loadedLayers = Object.keys(layerData) as LayerId[];
  const searchOrder: LayerId[] = inferredLayer
    ? [inferredLayer, ...loadedLayers.filter((id) => id !== inferredLayer)]
    : loadedLayers;

  for (const layerId of searchOrder) {
    const fc = layerData[layerId];
    if (!fc) continue;

    for (const feat of fc.features) {
      const rawProps = (feat.properties ?? {}) as Record<string, unknown>;
      if (getRawFeatureId(layerId, rawProps) !== featureId) continue;

      const coords = extractFeatureCoordinates(feat.geometry);
      return normalizeFeature(layerId, rawProps, coords);
    }
  }

  return null;
}

/**
 * Resolves a car park from loaded car park layers by normalized match key,
 * falling back to the nearest car park within `maxFallbackMeters` of `coords`.
 */
export function findCarParkByMatch(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
  target: {
    matchKey: string;
    layerId?: LayerId;
    coords?: [number, number];
  },
  maxFallbackMeters = 150,
): CarPark | null {
  const defaultOrder: LayerId[] = ['council-car-parks', 'private-car-parks'];
  const searchOrder: LayerId[] = target.layerId
    ? [target.layerId, ...defaultOrder.filter((id) => id !== target.layerId)]
    : defaultOrder;

  const normalizedTargetKey = normalizeMatchKey(target.matchKey);
  const candidates: CarPark[] = [];

  for (const layerId of searchOrder) {
    const fc = layerData[layerId];
    if (!fc) continue;

    for (const feat of fc.features) {
      const coords = extractFeatureCoordinates(feat.geometry);
      const normalized = normalizeFeature(
        layerId,
        (feat.properties ?? {}) as Record<string, unknown>,
        coords,
      );
      if (normalized.kind !== 'car_park') continue;
      if (normalized.normalizedMatchKey === normalizedTargetKey) {
        return normalized;
      }
      candidates.push(normalized);
    }
  }

  if (target.coords) {
    let best: CarPark | null = null;
    let bestDist = maxFallbackMeters;
    for (const carPark of candidates) {
      if (!carPark.coordinates) continue;
      const dist = haversineMeters(target.coords, carPark.coordinates);
      if (dist <= bestDist) {
        best = carPark;
        bestDist = dist;
      }
    }
    return best;
  }

  return null;
}
