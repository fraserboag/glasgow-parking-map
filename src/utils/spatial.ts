import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import type { CarPark, LayerId, ParkingFeature, QuickFilterId } from '../types/parking';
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
 * of a GeoJSON FeatureCollection (used for the "Outside LEZ" filter).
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

function toNumber(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function isCouncilOperator(props: Record<string, unknown>): boolean {
  const operator = String(props.Operator ?? '').trim().toLowerCase();
  return operator === 'city parking' || operator.includes('glasgow city council');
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

/**
 * Filters a layer's GeoJSON according to the active Quick Filter pill.
 */
export function filterLayerGeoJson(
  layerId: LayerId,
  fc: FeatureCollection,
  filter: QuickFilterId,
  lezFc?: FeatureCollection,
): FeatureCollection {
  if (filter === 'all') return fc;

  const matches = (feat: Feature<Geometry>): boolean => {
    const props = (feat.properties ?? {}) as Record<string, unknown>;

    if (filter === 'multi-storey') {
      if (layerId === 'private-car-parks') return true;
      if (layerId === 'council-car-parks') {
        const worktext = String(props.WORKTEXT ?? '').toLowerCase();
        return worktext.includes('multi storey') || worktext.includes('multi-storey');
      }
      if (layerId === 'lez-zone') return true;
      return false;
    }

    if (filter === 'disabled') {
      if (layerId === 'private-car-parks') return toNumber(props.Disabled) > 0;
      if (layerId === 'city-centre-on-street-all') {
        return String(props.disabled ?? '0') === '1';
      }
      if (layerId === 'council-car-parks') return true; // All GCC car parks accommodate Blue Badge holders
      if (layerId === 'lez-zone') return true;
      return false;
    }

    if (filter === 'ev') {
      if (layerId === 'ev-chargers') return true;
      if (layerId === 'private-car-parks' || layerId === 'council-car-parks') {
        return toNumber(props.EV_spaces) > 0;
      }
      if (layerId === 'lez-zone') return true;
      return false;
    }

    if (filter === 'council') {
      if (layerId === 'council-car-parks') return true;
      if (
        layerId === 'lez-zone' ||
        layerId === 'parking-meters' ||
        layerId === 'city-centre-on-street-all'
      ) {
        return true;
      }
      return false;
    }

    if (filter === 'outside-lez') {
      if (layerId === 'lez-zone') return true;
      if (!hasPolygonFeatures(lezFc)) return false;
      const coords = extractFeatureCoordinates(feat.geometry);
      if (!coords) return false;
      return !isPointInsidePolygons(coords, lezFc);
    }

    return true;
  };

  return {
    type: 'FeatureCollection',
    features: fc.features.filter(matches),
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
 * optionally filtered by the active quick filter and sorted by distance from a reference point.
 */
export function getCarParkList(
  layerData: Partial<Record<LayerId, FeatureCollection>>,
  filter: QuickFilterId,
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
    const filtered = filterLayerGeoJson(layerId, rawFc, filter, lezFc);

    for (const feat of filtered.features) {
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
