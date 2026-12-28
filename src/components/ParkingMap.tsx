import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { AlertTriangle } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import {
  GLASGOW_MAX_BOUNDS,
  GLASGOW_MAX_ZOOM,
  GLASGOW_MIN_ZOOM,
  GLASGOW_MOBILE_MIN_ZOOM,
  MOBILE_VIEWPORT_MEDIA_QUERY,
  PARKING_LAYERS,
  getDefaultViewport,
} from '../config/layers';
import {
  CARTO_VOYAGER_STYLE,
  CLICK_PRIORITY_MAP_LAYERS,
  DISABLED_CAR_PARK_FILTER,
  EMPTY_FC,
  EV_CAR_PARK_FILTER,
  EV_OR_DISABLED_CAR_PARK_FILTER,
  LANDMARK_INTERACTIVE_MAP_LAYERS,
  MAP_SUBLAYER_IDS_BY_LAYER,
  addParkingMapLayers,
  applyRoadFocusedBasemapStyle,
  transformRoadFocusedStyle,
} from '../config/mapStyles';
import { extractFeatureCoordinates, normalizeFeature } from '../services/normalizeFeature';
import { installExclusiveTouchZoomRotate } from '../utils/touchGestureLock';
import type { LayerId, ParkingFeature } from '../types/parking';

interface ParkingMapProps {
  visibility: Record<LayerId, boolean>;
  showLandmarks: boolean;
  layerData: Partial<Record<LayerId, FeatureCollection>>;
  selectedFeature: ParkingFeature | null;
  onSelectFeature: (feature: ParkingFeature | null) => void;
  onSelectLandmark?: (landmark: { name: string; lng: number; lat: number }) => void;
  flyToTarget: { lng: number; lat: number; zoom?: number } | null;
  searchMarker: [number, number] | null;
  userLocation: { lng: number; lat: number } | null;
}

function isWebGlSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

export function ParkingMap({
  visibility,
  showLandmarks,
  layerData,
  selectedFeature,
  onSelectFeature,
  onSelectLandmark,
  flyToTarget,
  searchMarker,
  userLocation,
}: ParkingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isStyleReadyRef = useRef(false);
  const hoveredLayersRef = useRef<Set<string>>(new Set());
  const syncedDataRef = useRef<Partial<Record<LayerId, FeatureCollection>>>({});
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const showLandmarksRef = useRef(showLandmarks);
  const onSelectRef = useRef(onSelectFeature);
  const onSelectLandmarkRef = useRef(onSelectLandmark);
  const [mapMountedTick, setMapMountedTick] = useState(0);
  const [mapStyleReadyTick, setMapStyleReadyTick] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(() =>
    typeof window !== 'undefined' && !isWebGlSupported()
      ? 'WebGL is unavailable or disabled in this browser.'
      : null,
  );

  showLandmarksRef.current = showLandmarks;
  onSelectRef.current = onSelectFeature;
  onSelectLandmarkRef.current = onSelectLandmark;

  // Initialize MapLibre map once (pre-transforming Carto Voyager style before first render)
  useEffect(() => {
    if (!containerRef.current || mapRef.current || webglError) return;

    let cancelled = false;
    let cleanupMap: (() => void) | null = null;
    const styleController = new AbortController();

    const mountMap = (
      style: string | maplibregl.StyleSpecification,
      needsRuntimeBasemapFallback: boolean,
    ) => {
      if (cancelled || !containerRef.current || mapRef.current) return;

      const mobileMediaQuery =
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia(MOBILE_VIEWPORT_MEDIA_QUERY)
          : null;
      const isMobileViewport = () =>
        mobileMediaQuery
          ? mobileMediaQuery.matches
          : typeof window !== 'undefined' && window.innerWidth < 768;
      const getMinZoom = () => (isMobileViewport() ? GLASGOW_MOBILE_MIN_ZOOM : GLASGOW_MIN_ZOOM);
      const defaultViewport = getDefaultViewport(isMobileViewport());

      let map: maplibregl.Map;
      try {
        map = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: defaultViewport.center,
          zoom: defaultViewport.zoom,
          minZoom: getMinZoom(),
          maxZoom: GLASGOW_MAX_ZOOM,
          maxBounds: GLASGOW_MAX_BOUNDS,
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          fadeDuration: 0,
          attributionControl: false,
        });
      } catch {
        setWebglError('Could not initialize the interactive WebGL map.');
        return;
      }

      const handleMobileMediaChange = () => {
        map.setMinZoom(getMinZoom());
      };
      mobileMediaQuery?.addEventListener('change', handleMobileMediaChange);

      const canvas = map.getCanvas();
      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('The browser graphics context (WebGL) was lost.');
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);

      const uninstallTouchGestureLock = installExclusiveTouchZoomRotate(map);

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      map.on('load', () => {
        if (needsRuntimeBasemapFallback) {
          applyRoadFocusedBasemapStyle(map);
        }
        addParkingMapLayers(map, showLandmarksRef.current);

        // Pointer cursor on hover via per-layer events (avoids queryRenderedFeatures on every mousemove)
        const hoverLayerIds = [
          ...CLICK_PRIORITY_MAP_LAYERS.map((entry) => entry.mapLayerId),
          ...LANDMARK_INTERACTIVE_MAP_LAYERS,
        ];
        for (const mapLayerId of hoverLayerIds) {
          if (!map.getLayer(mapLayerId)) continue;
          map.on('mouseenter', mapLayerId, () => {
            hoveredLayersRef.current.add(mapLayerId);
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', mapLayerId, () => {
            hoveredLayersRef.current.delete(mapLayerId);
            if (hoveredLayersRef.current.size === 0) {
              map.getCanvas().style.cursor = '';
            }
          });
        }

        isStyleReadyRef.current = true;
        setMapStyleReadyTick((t) => t + 1);
      });

      // Click handler: points/clusters first, then reference landmarks, then polygon zones
      map.on('click', (event) => {
        const isLayerVisible = (mapLayerId: string) => {
          if (!map.getLayer(mapLayerId)) return false;
          return map.getLayoutProperty(mapLayerId, 'visibility') !== 'none';
        };

        const activePointLayers = CLICK_PRIORITY_MAP_LAYERS.filter(
          (entry) => entry.layerId !== 'lez-zone' && isLayerVisible(entry.mapLayerId),
        );
        const activeLandmarkLayers = LANDMARK_INTERACTIVE_MAP_LAYERS.filter(isLayerVisible);
        const activePolygonLayers = CLICK_PRIORITY_MAP_LAYERS.filter(
          (entry) => entry.layerId === 'lez-zone' && isLayerVisible(entry.mapLayerId),
        );
        const queryLayerIds = [
          ...activePointLayers.map((entry) => entry.mapLayerId),
          ...activeLandmarkLayers,
          ...activePolygonLayers.map((entry) => entry.mapLayerId),
        ];

        if (queryLayerIds.length === 0) {
          onSelectRef.current(null);
          return;
        }

        const isCoarsePointer =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(pointer: coarse)').matches;
        const queryGeometry: maplibregl.PointLike | [maplibregl.PointLike, maplibregl.PointLike] =
          isCoarsePointer
            ? [
                [event.point.x - 8, event.point.y - 8],
                [event.point.x + 8, event.point.y + 8],
              ]
            : event.point;

        const hits = map.queryRenderedFeatures(queryGeometry, {
          layers: queryLayerIds,
        });

        const handleParkingHit = (
          entry: (typeof CLICK_PRIORITY_MAP_LAYERS)[number],
          hit: maplibregl.MapGeoJSONFeature,
        ) => {
          const coords = extractFeatureCoordinates(hit.geometry) ?? [
            event.lngLat.lng,
            event.lngLat.lat,
          ];

          if (entry.clusterSourceId) {
            const clusterId = Number(hit.properties?.cluster_id);
            const source = map.getSource(entry.clusterSourceId) as
              | maplibregl.GeoJSONSource
              | undefined;
            if (source && Number.isFinite(clusterId)) {
              void source
                .getClusterExpansionZoom(clusterId)
                .then((expansionZoom) => {
                  map.easeTo({
                    center: coords,
                    zoom: Math.min(Math.max(expansionZoom, map.getZoom() + 1), GLASGOW_MAX_ZOOM),
                  });
                })
                .catch(() => {
                  map.easeTo({
                    center: coords,
                    zoom: Math.min(map.getZoom() + 1.5, GLASGOW_MAX_ZOOM),
                  });
                });
            }
            return;
          }

          const normalized = normalizeFeature(
            entry.layerId,
            (hit.properties ?? {}) as Record<string, unknown>,
            coords,
          );

          onSelectRef.current(normalized);
        };

        for (const entry of activePointLayers) {
          const hit = hits.find((feature) => feature.layer.id === entry.mapLayerId);
          if (hit) {
            handleParkingHit(entry, hit);
            return;
          }
        }

        for (const landmarkLayerId of activeLandmarkLayers) {
          const hit = hits.find((feature) => feature.layer.id === landmarkLayerId);
          if (hit) {
            const coords = extractFeatureCoordinates(hit.geometry);
            const name = typeof hit.properties?.name === 'string' ? hit.properties.name : '';
            if (coords && name) {
              onSelectLandmarkRef.current?.({ name, lng: coords[0], lat: coords[1] });
              return;
            }
          }
        }

        for (const entry of activePolygonLayers) {
          const hit = hits.find((feature) => feature.layer.id === entry.mapLayerId);
          if (hit) {
            handleParkingHit(entry, hit);
            return;
          }
        }

        onSelectRef.current(null);
      });

      mapRef.current = map;
      setMapMountedTick((t) => t + 1);

      cleanupMap = () => {
        mobileMediaQuery?.removeEventListener('change', handleMobileMediaChange);
        uninstallTouchGestureLock();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        isStyleReadyRef.current = false;
        hoveredLayersRef.current.clear();
        syncedDataRef.current = {};
        searchMarkerRef.current?.remove();
        userMarkerRef.current?.remove();
        map.remove();
        mapRef.current = null;
      };
    };

    void (async () => {
      try {
        const res = await fetch(CARTO_VOYAGER_STYLE, { signal: styleController.signal });
        if (!res.ok) throw new Error(`Style HTTP ${res.status}`);
        const rawStyle = (await res.json()) as maplibregl.StyleSpecification;
        if (cancelled) return;
        mountMap(transformRoadFocusedStyle(rawStyle), false);
      } catch {
        if (cancelled) return;
        mountMap(CARTO_VOYAGER_STYLE, true);
      }
    })();

    return () => {
      cancelled = true;
      styleController.abort();
      cleanupMap?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync GeoJSON data to MapLibre sources only for layers whose data changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncData = () => {
      if (!isStyleReadyRef.current) return;

      for (const layer of PARKING_LAYERS) {
        const rawData = layerData[layer.id];
        if (!rawData || syncedDataRef.current[layer.id] === rawData) continue;

        const source = map.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined;
        if (!source) continue;

        source.setData(rawData);
        syncedDataRef.current[layer.id] = rawData;
      }
    };

    if (isStyleReadyRef.current) {
      syncData();
      return;
    }

    map.once('load', syncData);
    return () => {
      map.off('load', syncData);
    };
  }, [layerData, mapStyleReadyTick]);

  // Sync layer visibility & car park facility filters without re-uploading GeoJSON sources
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncVisibility = () => {
      if (!isStyleReadyRef.current) return;

      for (const layer of PARKING_LAYERS) {
        const isCarParkLayer =
          layer.id === 'council-car-parks' || layer.id === 'private-car-parks';
        const showEvCarParks = isCarParkLayer && !visibility[layer.id] && visibility['ev-chargers'];
        const showDisabledCarParks =
          isCarParkLayer && !visibility[layer.id] && visibility['disabled-bays'];
        const carParkFilter: maplibregl.FilterSpecification | null =
          showEvCarParks && showDisabledCarParks
            ? EV_OR_DISABLED_CAR_PARK_FILTER
            : showEvCarParks
              ? EV_CAR_PARK_FILTER
              : showDisabledCarParks
                ? DISABLED_CAR_PARK_FILTER
                : null;
        const vis =
          visibility[layer.id] || showEvCarParks || showDisabledCarParks ? 'visible' : 'none';
        const subLayerIds = MAP_SUBLAYER_IDS_BY_LAYER[layer.id];
        for (const mlId of subLayerIds) {
          if (map.getLayer(mlId)) {
            map.setLayoutProperty(mlId, 'visibility', vis);
            if (vis === 'none' && hoveredLayersRef.current.delete(mlId)) {
              if (hoveredLayersRef.current.size === 0) {
                map.getCanvas().style.cursor = '';
              }
            }
            if (isCarParkLayer) {
              map.setFilter(mlId, carParkFilter);
            }
          }
        }
      }
    };

    if (isStyleReadyRef.current) {
      syncVisibility();
      return;
    }

    map.once('load', syncVisibility);
    return () => {
      map.off('load', syncVisibility);
    };
  }, [visibility, mapStyleReadyTick]);

  // Sync City Landmarks reference layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncLandmarks = () => {
      if (!isStyleReadyRef.current) return;
      const vis = showLandmarks ? 'visible' : 'none';
      for (const id of LANDMARK_INTERACTIVE_MAP_LAYERS) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', vis);
          if (vis === 'none' && hoveredLayersRef.current.delete(id)) {
            if (hoveredLayersRef.current.size === 0) {
              map.getCanvas().style.cursor = '';
            }
          }
        }
      }
    };

    if (isStyleReadyRef.current) {
      syncLandmarks();
      return;
    }

    map.once('load', syncLandmarks);
    return () => {
      map.off('load', syncLandmarks);
    };
  }, [showLandmarks, mapStyleReadyTick]);

  // Sync selected feature highlight ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncHighlight = () => {
      if (!isStyleReadyRef.current) return;
      const src = map.getSource('src-selected-highlight') as maplibregl.GeoJSONSource | undefined;
      if (!src) return;

      if (selectedFeature?.coordinates && selectedFeature.kind !== 'parking_zone') {
        src.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'Point',
                coordinates: selectedFeature.coordinates,
              },
              properties: {
                layerId: selectedFeature.layerId,
              },
            },
          ],
        });
      } else {
        src.setData(EMPTY_FC);
      }
    };

    if (isStyleReadyRef.current) {
      syncHighlight();
      return;
    }

    map.once('load', syncHighlight);
    return () => {
      map.off('load', syncHighlight);
    };
  }, [selectedFeature, mapStyleReadyTick]);

  // Fly to search / selected target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;

    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? 15.5,
      essential: true,
    });
  }, [flyToTarget, mapMountedTick]);

  // Show or clear address search marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    searchMarkerRef.current?.remove();
    searchMarkerRef.current = null;

    if (!searchMarker) return;

    const el = document.createElement('div');
    el.className =
      'h-5 w-5 rounded-full border-2 border-white bg-[#E05363] shadow-lg ring-4 ring-[#E05363]/25';

    searchMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(searchMarker)
      .addTo(map);
  }, [searchMarker, mapMountedTick]);

  // Show user geolocation dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    userMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.className =
      'h-5 w-5 rounded-full border-2 border-white bg-[#1987BD] shadow-lg ring-4 ring-[#1987BD]/30';

    userMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
  }, [userLocation, mapMountedTick]);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">
            Interactive Map Unavailable
          </h2>
          <p className="mt-1.5 text-base text-slate-600">{webglError}</p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
