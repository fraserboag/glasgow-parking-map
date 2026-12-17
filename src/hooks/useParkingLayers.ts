import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import { LAYER_BY_ID, PARKING_LAYERS } from '../config/layers';
import { clearLayerCache, fetchLayerGeoJson, normalizeMatchKey } from '../services/arcgisProvider';
import {
  liveAvailabilityProvider,
  type LiveAvailabilityRecord,
} from '../services/liveAvailabilityProvider';
import type { LayerId, LayerLoadState, LiveAvailability } from '../types/parking';

type VisibilityMap = Record<LayerId, boolean>;
type DataMap = Partial<Record<LayerId, FeatureCollection>>;
type LoadStateMap = Record<LayerId, LayerLoadState>;

function buildInitialVisibility(initialLayers?: LayerId[]): VisibilityMap {
  if (initialLayers) {
    const activeSet = new Set(initialLayers);
    return Object.fromEntries(
      PARKING_LAYERS.map((layer) => [layer.id, activeSet.has(layer.id)]),
    ) as VisibilityMap;
  }
  return Object.fromEntries(
    PARKING_LAYERS.map((layer) => [layer.id, layer.defaultVisible]),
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

export function useParkingLayers(initialLayers?: LayerId[]) {
  const [visibility, setVisibility] = useState<VisibilityMap>(() =>
    buildInitialVisibility(initialLayers),
  );
  const [layerData, setLayerData] = useState<DataMap>({});
  const [loadStates, setLoadStates] = useState<LoadStateMap>(buildInitialLoadStates);
  const [liveByMatchKey, setLiveByMatchKey] = useState<Map<string, LiveAvailability>>(new Map());
  const inFlightRef = useRef<Set<LayerId>>(new Set());

  const loadLayer = useCallback(async (layerId: LayerId, bypassCache = false) => {
    const config = LAYER_BY_ID[layerId];
    if (!config) return;
    if (inFlightRef.current.has(layerId)) return;

    inFlightRef.current.add(layerId);
    setLoadStates((prev) => ({
      ...prev,
      [layerId]: { ...prev[layerId], status: 'loading', error: undefined, isFallback: false },
    }));

    try {
      const { data: geojson, isFallback } = await fetchLayerGeoJson(config, undefined, bypassCache);
      setLayerData((prev) => ({ ...prev, [layerId]: geojson }));
      setLoadStates((prev) => ({
        ...prev,
        [layerId]: {
          status: 'loaded',
          featureCount: geojson.features.length,
          lastFetched: new Date().toISOString(),
          isFallback,
        },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load layer';
      setLoadStates((prev) => ({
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
  // so LEZ classification is available for Nearest Car Parks and filters even if the overlay is hidden.
  useEffect(() => {
    PARKING_LAYERS.forEach((layer) => {
      if (visibility[layer.id] || layer.id === 'lez-zone') {
        void loadLayer(layer.id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // V2 Live availability hook (no-op unless VITE_ENABLE_LIVE_AVAILABILITY=true)
  useEffect(() => {
    if (!liveAvailabilityProvider.isEnabled()) return;
    const controller = new AbortController();

    liveAvailabilityProvider
      .fetchAll(controller.signal)
      .then((records: LiveAvailabilityRecord[]) => {
        const nextMap = new Map<string, LiveAvailability>();
        for (const rec of records) {
          if (rec.carParkId) nextMap.set(rec.carParkId, rec.availability);
          const key = normalizeMatchKey(rec.carParkName);
          if (key) nextMap.set(key, rec.availability);
        }
        setLiveByMatchKey(nextMap);
      })
      .catch(() => {
        // Live availability failure is non-fatal; V1 static map continues normally
      });

    return () => controller.abort();
  }, []);

  const ensureLayerVisible = useCallback(
    (layerId: LayerId) => {
      setVisibility((prev) => {
        if (prev[layerId]) return prev;
        return { ...prev, [layerId]: true };
      });
      if (!layerData[layerId] && loadStates[layerId].status !== 'loading') {
        void loadLayer(layerId);
      }
    },
    [layerData, loadLayer, loadStates],
  );

  const toggleLayer = useCallback(
    (layerId: LayerId) => {
      setVisibility((prev) => {
        const nextVisible = !prev[layerId];
        if (nextVisible && !layerData[layerId] && loadStates[layerId].status !== 'loading') {
          void loadLayer(layerId);
        }
        return { ...prev, [layerId]: nextVisible };
      });
    },
    [layerData, loadLayer, loadStates],
  );

  const retryLayer = useCallback(
    (layerId: LayerId) => {
      clearLayerCache(layerId);
      void loadLayer(layerId, true);
    },
    [loadLayer],
  );

  const refreshVisibleLayers = useCallback(() => {
    clearLayerCache();
    PARKING_LAYERS.forEach((layer) => {
      if (visibility[layer.id]) {
        void loadLayer(layer.id, true);
      }
    });
  }, [loadLayer, visibility]);

  return {
    visibility,
    layerData,
    loadStates,
    liveByMatchKey,
    isLiveEnabled: liveAvailabilityProvider.isEnabled(),
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
    refreshVisibleLayers,
  };
}
