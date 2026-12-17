import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import type { CarPark, LayerId, ParkingFeature } from '../types/parking';
import { extractFeatureCoordinates, normalizeFeature, normalizeMatchKey } from '../services/arcgisProvider';
import { inferLayerIdFromFeatureId } from './urlState';

const EARTH_RADIUS_M = 6_371_000;

/**
 * Computes straight-line distance in meters between two [lng, lat] points.
 */
export function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function pointInRing(point: [number, number], ring: Position[]): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(point: [number, number], rings: Position[][]): boolean {
  if (rings.length === 0 || !pointInRing(point, rings[0])) return false;
  // Exclude holes
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(point, rings[i])) return false;
  }
  return true;
}

/**
 * Returns true if the FeatureCollection contains at least one Polygon or MultiPolygon feature.
 */
export function hasPolygonFeatures(fc?: FeatureCollection): boolean {
  if (!fc || fc.features.length === 0) return false;
  return fc.features.some(
    (feat) =>
      feat.geometry !== null &&
      feat.geometry !== undefined &&
      (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon'),
  );
}

/**
 * Checks whether a [lng, lat] coordinate lies inside any Polygon/MultiPolygon
 * of a GeoJSON FeatureCollection (used for LEZ classification).
 */
export function isPointInsidePolygons(
  point: [number, number],
  fc?: FeatureCollection,
): boolean {
  if (!fc) return false;
  for (const feat of fc.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon' && pointInPolygonCoords(point, geom.coordinates)) {
      return true;
    }
    if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        if (pointInPolygonCoords(point, poly)) return true;
      }
    }
  }
  return false;
}

function isCouncilOperator(props: Record<string, unknown>): boolean {
  const operator = String(props.Operator ?? '').trim().toLowerCase();
  return operator === 'city parking' || operator.includes('glasgow city council');
}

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
 * Counts how many features in a car park FeatureCollection have EV charging bays.
 */
export function countEvCarParks(fc?: FeatureCollection): number {
  return countCarParksWithFacilities(fc, { ev: true });
}

/**
 * Counts how many features in a car park FeatureCollection have Blue Badge bays.
 */
export function countDisabledCarParks(fc?: FeatureCollection): number {
  return countCarParksWithFacilities(fc, { disabled: true });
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

/**
 * Merges and deduplicates the two Glasgow ArcGIS car park datasets:
 * - Enriches Council car parks with capacity, disabled, EV, postcode & address
 *   fields from matching City Centre Multi-Storey records.
 * - Filters those council-operated sites out of Private & Other Car Parks so no
 *   site is plotted twice on the map.
 */
export function reconcileCarParkLayers(
  rawCouncilFc?: FeatureCollection,
  rawPrivateFc?: FeatureCollection,
): {
  councilFc?: FeatureCollection;
  privateFc?: FeatureCollection;
} {
  const councilKeys = new Set<string>();
  if (rawCouncilFc) {
    for (const feat of rawCouncilFc.features) {
      const name = String(feat.properties?.NAME ?? '');
      const key = normalizeMatchKey(name);
      if (key) councilKeys.add(key);
    }
  }

  const mscpByKey = new Map<string, Record<string, unknown>>();
  if (rawPrivateFc) {
    for (const feat of rawPrivateFc.features) {
      const props = (feat.properties ?? {}) as Record<string, unknown>;
      const key = normalizeMatchKey(String(props.Name ?? ''));
      if (key) {
        mscpByKey.set(key, props);
      }
    }
  }

  const councilFc: FeatureCollection | undefined = rawCouncilFc
    ? {
        type: 'FeatureCollection',
        features: rawCouncilFc.features.map((feat) => {
          const props = (feat.properties ?? {}) as Record<string, unknown>;
          const key = normalizeMatchKey(String(props.NAME ?? ''));
          const match = key ? mscpByKey.get(key) : undefined;
          if (!match) return feat;
          return {
            ...feat,
            properties: {
              ...props,
              Total: match.Total,
              Disabled: match.Disabled,
              EV_spaces: match.EV_spaces,
              Postcode: match.Postcode,
              Address: match.Address,
              Operator: match.Operator,
            },
          };
        }),
      }
    : undefined;

  const privateFc: FeatureCollection | undefined = rawPrivateFc
    ? {
        type: 'FeatureCollection',
        features: rawPrivateFc.features.filter((feat) => {
          const props = (feat.properties ?? {}) as Record<string, unknown>;
          if (isCouncilOperator(props)) return false;
          const key = normalizeMatchKey(String(props.Name ?? ''));
          return !key || !councilKeys.has(key);
        }),
      }
    : undefined;

  return { councilFc, privateFc };
}

const CITY_CENTRE_DISABLED_DEDUP_METERS = 20;

/**
 * Enriches City Centre On-Street Spaces with any community-mapped Blue Badge bays
 * (from `disabled-bays`) that fall within the city-centre extent and are not already
 * represented by an existing council disabled bay.
 */
export function reconcileCityCentreOnStreetLayer(
  rawOnStreetFc?: FeatureCollection,
  rawDisabledBaysFc?: FeatureCollection,
): FeatureCollection | undefined {
  if (!rawOnStreetFc) return undefined;
  if (!rawDisabledBaysFc || rawDisabledBaysFc.features.length === 0) return rawOnStreetFc;

  let minLng = Number.POSITIVE_INFINITY;
  let maxLng = Number.NEGATIVE_INFINITY;
  let minLat = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  const existingDisabledCoords: Array<[number, number]> = [];

  for (const feat of rawOnStreetFc.features) {
    const coords = extractFeatureCoordinates(feat.geometry);
    if (!coords) continue;
    const [lng, lat] = coords;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;

    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const isDisabled =
      String(props.disabled ?? '0') === '1' ||
      String(props.type ?? '')
        .trim()
        .toLowerCase()
        .includes('disabled');
    if (isDisabled) {
      existingDisabledCoords.push(coords);
    }
  }

  if (!Number.isFinite(minLng)) return rawOnStreetFc;

  const extraFeatures: Feature<Geometry>[] = [];
  for (const feat of rawDisabledBaysFc.features) {
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    if (String(props.source ?? '').toLowerCase() === 'council') continue;

    const coords = extractFeatureCoordinates(feat.geometry);
    if (!coords) continue;
    const [lng, lat] = coords;
    if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) continue;
    if (
      existingDisabledCoords.some(
        (existing) => haversineMeters(coords, existing) < CITY_CENTRE_DISABLED_DEDUP_METERS,
      )
    ) {
      continue;
    }

    extraFeatures.push({
      ...feat,
      properties: {
        ...props,
        source: 'osm',
        type: 'disabled',
        disabled: '1',
      },
    });
  }

  if (extraFeatures.length === 0) return rawOnStreetFc;

  return {
    type: 'FeatureCollection',
    features: [...rawOnStreetFc.features, ...extraFeatures],
  };
}

export interface NearestCarParkItem {
  carPark: CarPark;
  distanceMeters: number;
  /** `true` if inside LEZ, `false` if confirmed outside LEZ, `null` if LEZ boundary is unavailable. */
  insideLez: boolean | null;
}

/**
 * Extracts and deduplicates all loaded Car Parks (Council + Multi-Storey),
 * sorted by distance from a reference point.
 */
export function getCarParkList(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
  referencePoint: [number, number] | null,
): NearestCarParkItem[] {
  const lezFc = layerData['lez-zone'];
  const hasLezBoundary = hasPolygonFeatures(lezFc);
  const items: NearestCarParkItem[] = [];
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

      // Deduplicate car parks that appear in both MSCP and Council datasets (prefer MSCP which has capacity counts)
      if (seenKeys.has(normalized.normalizedMatchKey)) continue;
      seenKeys.add(normalized.normalizedMatchKey);

      const insideLez =
        hasLezBoundary && coords ? isPointInsidePolygons(coords, lezFc) : null;
      const distanceMeters =
        coords && referencePoint ? haversineMeters(referencePoint, coords) : Number.POSITIVE_INFINITY;

      items.push({
        carPark: normalized,
        distanceMeters,
        insideLez,
      });
    }
  }

  if (referencePoint) {
    items.sort((a, b) => a.distanceMeters - b.distanceMeters);
  } else {
    items.sort((a, b) => a.carPark.name.localeCompare(b.carPark.name));
  }

  return items;
}

/**
 * Finds any normalized parking feature by its serialized ID across all loaded layers.
 * Uses the ID prefix to check the target layer first, avoiding unnecessary scans.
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
      const coords = extractFeatureCoordinates(feat.geometry);
      const normalized = normalizeFeature(
        layerId,
        (feat.properties ?? {}) as Record<string, unknown>,
        coords,
      );
      if (normalized.id === featureId) {
        return normalized;
      }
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
