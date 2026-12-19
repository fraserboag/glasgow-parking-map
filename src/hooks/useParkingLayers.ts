import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import { LAYER_BY_ID, PARKING_LAYERS } from '../config/layers';
import { clearLayerCache, fetchLayerGeoJson } from '../services/arcgisProvider';
import type { LayerId, LayerLoadState } from '../types/parking';
import { reconcileCarParkLayers } from '../utils/spatial';

type VisibilityMap = Record<LayerId, boolean>;
type DataMap = Partial<Record<LayerId, FeatureCollection>>;
type LoadStateMap = Record<LayerId, LayerLoadState>;

export interface InitialLayerOptions {
  /** When non-empty, replaces default visibility with this exact set of layers. */
  exactLayers?: LayerId[];
  /** Additional layer to ensure visible (e.g. inferred from `?id=`). */
  extraLayer?: LayerId | null;
}

function buildInitialVisibility(options?: InitialLayerOptions): VisibilityMap {
  const hasExact = Boolean(options?.exactLayers && options.exactLayers.length > 0);
  const exactSet = hasExact ? new Set<LayerId>(options!.exactLayers) : null;
  if (exactSet && options?.extraLayer) {
    exactSet.add(options.extraLayer);
  }

  return Object.fromEntries(
    PARKING_LAYERS.map((layer) => [
      layer.id,
      exactSet
        ? exactSet.has(layer.id)
        : layer.defaultVisible || layer.id === options?.extraLayer,
    ]),
  ) as VisibilityMap;
}

function buildInitialLoadStates(): LoadStateMap {
  return Object.fromEntries(
    PARKING_LAYERS.map((layer) => [
      layer.id,
      { status: 'idle', featureCount: 0 } satisfies LayerLoadState,
    ]),
  ) as LoadStateMap;
}

export function useParkingLayers(options?: InitialLayerOptions) {
  const [visibility, setVisibility] = useState<VisibilityMap>(() =>
    buildInitialVisibility(options),
  );
  const [rawLayerData, setRawLayerData] = useState<DataMap>({});
  const [rawLoadStates, setRawLoadStates] = useState<LoadStateMap>(buildInitialLoadStates);
  const inFlightRef = useRef<Set<LayerId>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const layerData = useMemo<DataMap>(() => {
    const { councilFc, privateFc } = reconcileCarParkLayers(
      rawLayerData['council-car-parks'],
      rawLayerData['private-car-parks'],
    );
    return {
      ...rawLayerData,
      ...(councilFc ? { 'council-car-parks': councilFc } : {}),
      ...(privateFc ? { 'private-car-parks': privateFc } : {}),
    };
  }, [rawLayerData]);

  const loadStates = useMemo<LoadStateMap>(() => {
    const privateFc = layerData['private-car-parks'];
    if (!privateFc) return rawLoadStates;
    return {
      ...rawLoadStates,
      'private-car-parks': {
        ...rawLoadStates['private-car-parks'],
        featureCount: privateFc.features.length,
      },
    };
  }, [rawLoadStates, layerData]);

  const loadLayer = useCallback(async (layerId: LayerId, bypassCache = false) => {
    const config = LAYER_BY_ID[layerId];
    if (!config) return;
    if (inFlightRef.current.has(layerId)) return;

    inFlightRef.current.add(layerId);
    setRawLoadStates((prev) => ({
      ...prev,
      [layerId]: { ...prev[layerId], status: 'loading', error: undefined, isFallback: false },
    }));

    try {
      const { data: geojson, isFallback } = await fetchLayerGeoJson(
        config,
        undefined,
        bypassCache,
        (updatedGeoJson) => {
          if (!isMountedRef.current) return;
          setRawLayerData((prev) => ({ ...prev, [layerId]: updatedGeoJson }));
          setRawLoadStates((prev) => ({
            ...prev,
            [layerId]: {
              ...prev[layerId],
              status: 'loaded',
              featureCount: updatedGeoJson.features.length,
              lastFetched: new Date().toISOString(),
              isFallback: false,
            },
          }));
        },
      );
      if (!isMountedRef.current) return;
      setRawLayerData((prev) => ({ ...prev, [layerId]: geojson }));
      setRawLoadStates((prev) => ({
        ...prev,
        [layerId]: {
          status: 'loaded',
          featureCount: geojson.features.length,
          lastFetched: new Date().toISOString(),
          isFallback,
        },
      }));
    } catch (err) {
      if (!isMountedRef.current) return;
      const message = err instanceof Error ? err.message : 'Failed to load layer';
      setRawLoadStates((prev) => ({
        ...prev,
        [layerId]: {
          ...prev[layerId],
          status: 'error',
          error: message,
          isFallback: false,
        },
      }));
    } finally {
      inFlightRef.current.delete(layerId);
    }
  }, []);

  // Load all initially visible layers independently on mount, plus `lez-zone`
  // and the two lightweight car park layers (~16 KB combined) so LEZ classification
  // and Nearest Car Parks always work even on shared URLs with car parks toggled off.
  useEffect(() => {
    PARKING_LAYERS.forEach((layer) => {
      if (
        visibility[layer.id] ||
        layer.id === 'lez-zone' ||
        layer.id === 'council-car-parks' ||
        layer.id === 'private-car-parks'
      ) {
        void loadLayer(layer.id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadLayerWithDependencies = useCallback(
    (layerId: LayerId) => {
      if (!rawLayerData[layerId] && rawLoadStates[layerId].status !== 'loading') {
        void loadLayer(layerId);
      }
      if (layerId === 'ev-chargers' || layerId === 'disabled-bays') {
        for (const carParkLayerId of ['council-car-parks', 'private-car-parks'] as const) {
          if (
            !rawLayerData[carParkLayerId] &&
            rawLoadStates[carParkLayerId].status !== 'loading'
          ) {
            void loadLayer(carParkLayerId);
          }
        }
      }
    },
    [loadLayer, rawLayerData, rawLoadStates],
  );

  const ensureLayerVisible = useCallback(
    (layerId: LayerId) => {
      setVisibility((prev) => {
        if (prev[layerId]) return prev;
        return { ...prev, [layerId]: true };
      });
      loadLayerWithDependencies(layerId);
    },
    [loadLayerWithDependencies],
  );

  const toggleLayer = useCallback(
    (layerId: LayerId) => {
      const nextVisible = !visibility[layerId];
      setVisibility((prev) => ({ ...prev, [layerId]: nextVisible }));
      if (nextVisible) {
        loadLayerWithDependencies(layerId);
      }
    },
    [loadLayerWithDependencies, visibility],
  );

  const retryLayer = useCallback(
    (layerId: LayerId) => {
      clearLayerCache(layerId);
      void loadLayer(layerId, true);
    },
    [loadLayer],
  );

  return {
    visibility,
    layerData,
    loadStates,
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
  };
}
