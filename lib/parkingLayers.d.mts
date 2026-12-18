export interface ArcGisLayerSpec {
  id: string;
  snapshotFile: string;
  url: string;
  maxRecordCount: number;
  whereClause?: string;
}

export interface SnapshotLayerSpec {
  id: string;
  snapshotFile: string;
  provider: 'arcgis' | 'ocm' | 'osm-disabled';
  url?: string;
  maxRecordCount?: number;
  whereClause?: string;
}

export interface SimpleFeatureCollection {
  type: 'FeatureCollection';
  features: unknown[];
}

export const ARCGIS_LAYERS: Record<string, ArcGisLayerSpec>;
export const SNAPSHOT_LAYERS: SnapshotLayerSpec[];

export function cleanStr(val: unknown): string | null;
export function getPowerTier(maxPowerKw: number | null): string;

export function fetchOpenChargeMapGeoJson(options: {
  apiKey: string;
  userAgent?: string;
  timeoutMs?: number;
}): Promise<SimpleFeatureCollection>;

export function fetchDisabledBaysGeoJson(options?: {
  userAgent?: string;
  overpassTimeoutMs?: number;
  councilTimeoutMs?: number;
  raceMirrors?: boolean;
}): Promise<SimpleFeatureCollection>;

export function fetchArcGisLayerGeoJson(
  layer: ArcGisLayerSpec,
  options?: {
    userAgent?: string;
    timeoutMs?: number;
  },
): Promise<SimpleFeatureCollection>;
