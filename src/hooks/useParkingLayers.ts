import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import { LAYER_BY_ID, PARKING_LAYERS } from '../config/layers';
import { clearLayerCache, fetchLayerGeoJson, normalizeMatchKey } from '../services/arcgisProvider';
import {
  liveAvailabilityProvider,
  type LiveAvailabilityRecord,
} from '../services/liveAvailabilityProvider';
import type { LayerId, LayerLoadState, LiveAvailability } from '../types/parking';
import {
  reconcileCarParkLayers,
  reconcileCityCentreOnStreetLayer,
} from '../utils/spatial';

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
  const [rawLayerData, setRawLayerData] = useState<DataMap>({});
  const [rawLoadStates, setRawLoadStates] = useState<LoadStateMap>(buildInitialLoadStates);
  const [liveByMatchKey, setLiveByMatchKey] = useState<Map<string, LiveAvailability>>(new Map());
  const inFlightRef = useRef<Set<LayerId>>(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const { layerData, loadStates } = useMemo(() => {
    const { councilFc, privateFc } = reconcileCarParkLayers(
      rawLayerData['council-car-parks'],
      rawLayerData['private-car-parks'],
    );
    const onStreetFc = reconcileCityCentreOnStreetLayer(
      rawLayerData['city-centre-on-street-all'],
      rawLayerData['disabled-bays'],
    );
    const nextData: DataMap = {
      ...rawLayerData,
      ...(councilFc ? { 'council-car-parks': councilFc } : {}),
      ...(privateFc ? { 'private-car-parks': privateFc } : {}),
      ...(onStreetFc ? { 'city-centre-on-street-all': onStreetFc } : {}),
    };
    const nextStates: LoadStateMap = {
      ...rawLoadStates,
      ...(privateFc
        ? {
            'private-car-parks': {
              ...rawLoadStates['private-car-parks'],
              featureCount: privateFc.features.length,
            },
          }
        : {}),
      ...(onStreetFc
        ? {
            'city-centre-on-street-all': {
              ...rawLoadStates['city-centre-on-street-all'],
              featureCount: onStreetFc.features.length,
            },
          }
        : {}),
    };
    return { layerData: nextData, loadStates: nextStates };
  }, [rawLayerData, rawLoadStates]);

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
  // so LEZ classification is available for Nearest Car Parks even if the overlay is hidden.
  // Also preload car park layers when `ev-chargers` or `disabled-bays` is visible so
  // car parks with EV charging or Blue Badge bays can be shown.
  useEffect(() => {
    PARKING_LAYERS.forEach((layer) => {
      if (
        visibility[layer.id] ||
        layer.id === 'lez-zone' ||
        (layer.id === 'disabled-bays' && visibility['city-centre-on-street-all']) ||
        ((layer.id === 'council-car-parks' || layer.id === 'private-car-parks') &&
          (visibility['ev-chargers'] || visibility['disabled-bays']))
      ) {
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
      if (
        layerId === 'city-centre-on-street-all' &&
        !rawLayerData['disabled-bays'] &&
        rawLoadStates['disabled-bays'].status !== 'loading'
      ) {
        void loadLayer('disabled-bays');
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
    [layerData, loadLayer, loadStates, rawLayerData, rawLoadStates],
  );

  const toggleLayer = useCallback(
    (layerId: LayerId) => {
      setVisibility((prev) => {
        const nextVisible = !prev[layerId];
        if (nextVisible && !layerData[layerId] && loadStates[layerId].status !== 'loading') {
          void loadLayer(layerId);
        }
        if (
          nextVisible &&
          layerId === 'city-centre-on-street-all' &&
          !rawLayerData['disabled-bays'] &&
          rawLoadStates['disabled-bays'].status !== 'loading'
        ) {
          void loadLayer('disabled-bays');
        }
        if (nextVisible && (layerId === 'ev-chargers' || layerId === 'disabled-bays')) {
          for (const carParkLayerId of ['council-car-parks', 'private-car-parks'] as const) {
            if (
              !rawLayerData[carParkLayerId] &&
              rawLoadStates[carParkLayerId].status !== 'loading'
            ) {
              void loadLayer(carParkLayerId);
            }
          }
        }
        return { ...prev, [layerId]: nextVisible };
      });
    },
    [layerData, loadLayer, loadStates, rawLayerData, rawLoadStates],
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
