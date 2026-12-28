export interface ArcGisLayerSpec {
  id: string;
  snapshotFile: string;
  url: string;
  maxRecordCount: number;
  whereClause?: string;
}

export const ARCGIS_LAYERS: Record<string, ArcGisLayerSpec>;
