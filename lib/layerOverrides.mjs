/**
 * Declarative property overrides for upstream GeoJSON layers.
 *
 * Used to correct typos or data quality issues in third-party datasets
 * (e.g. Glasgow City Council ArcGIS layers) without mutating upstream sources
 * or losing fixes when snapshots or live caches refresh.
 */

/** @type {Record<string, Array<{ match: (props: Record<string, unknown>, feature: { id?: unknown }) => boolean; patch: Record<string, unknown> }>>} */
export const LAYER_OVERRIDES = {
  'council-car-parks': [
    {
      match: (props) =>
        props.OBJECTID_1 === 24 ||
        (typeof props.NAME === 'string' && props.NAME.trim() === 'Kelvingove Rear'),
      patch: {
        NAME: 'Kelvingrove Rear',
        LOCATION: 'Kelvingrove Museum and Art Gallery',
        LINKTEXT: 'Kelvingrove Rear',
      },
    },
    {
      match: (props) =>
        props.OBJECTID_1 === 25 ||
        (typeof props.NAME === 'string' && props.NAME.trim() === 'Kelvingove Side'),
      patch: {
        NAME: 'Kelvingrove Side',
        LOCATION: 'Kelvingrove Museum and Art Gallery',
        LINKTEXT: 'Kelvingrove Side',
      },
    },
  ],
};

/**
 * Applies any configured property overrides for `layerId` to a GeoJSON FeatureCollection.
 * Idempotent: returns the original FeatureCollection reference if no overrides apply or
 * all target properties already match.
 */
export function applyLayerOverrides(layerId, featureCollection) {
  const rules = LAYER_OVERRIDES[layerId];
  if (
    !rules ||
    rules.length === 0 ||
    !featureCollection ||
    !Array.isArray(featureCollection.features)
  ) {
    return featureCollection;
  }

  let anyChanged = false;
  const patchedFeatures = featureCollection.features.map((feature) => {
    const props = feature?.properties;
    if (!props || typeof props !== 'object') {
      return feature;
    }

    let nextProps = props;
    let featureChanged = false;

    for (const rule of rules) {
      if (!rule.match(nextProps, feature)) continue;

      for (const [key, value] of Object.entries(rule.patch)) {
        if (nextProps[key] !== value) {
          if (!featureChanged) {
            nextProps = { ...nextProps };
            featureChanged = true;
          }
          nextProps[key] = value;
        }
      }
    }

    if (!featureChanged) {
      return feature;
    }

    anyChanged = true;
    return {
      ...feature,
      properties: nextProps,
    };
  });

  if (!anyChanged) {
    return featureCollection;
  }

  return {
    ...featureCollection,
    features: patchedFeatures,
  };
}
