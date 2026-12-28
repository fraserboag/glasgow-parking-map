import type { FeatureCollection, Geometry } from 'geojson';

export function cleanString(value: unknown): string | null;
export function cleanNumber(value: unknown): number | null;
export function normalizeMatchKey(name: unknown): string;
export function isCouncilOperator(props: Record<string, unknown> | null | undefined): boolean;

export function cleanCarParkCapacities(raw: Record<string, unknown> | null | undefined): {
  totalCapacity: number | null;
  disabledSpaces: number | null;
  evSpaces: number | null;
};

export function extractFeatureCoordinates(
  geometry: Geometry | null | undefined,
): [number, number] | null;

export function haversineMeters(a: [number, number], b: [number, number]): number;
export function formatDistance(meters: number): string;
export function hasPolygonFeatures(fc?: FeatureCollection): boolean;
export function isPointInsidePolygons(point: [number, number], fc?: FeatureCollection): boolean;

export function reconcileCarParkLayers(
  rawCouncilFc?: FeatureCollection,
  rawPrivateFc?: FeatureCollection,
): {
  councilFc?: FeatureCollection;
  privateFc?: FeatureCollection;
};
