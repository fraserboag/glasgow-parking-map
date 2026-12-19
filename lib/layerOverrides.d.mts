export interface LayerOverrideRule {
  match: (props: Record<string, unknown>, feature: { id?: unknown }) => boolean;
  patch: Record<string, unknown>;
}

export const LAYER_OVERRIDES: Record<string, LayerOverrideRule[]>;

export function applyLayerOverrides<
  T extends { type: 'FeatureCollection'; features: unknown[] },
>(layerId: string, featureCollection: T): T;
