import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { AlertTriangle } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import {
  GLASGOW_CENTER,
  GLASGOW_DEFAULT_ZOOM,
  GLASGOW_MAX_BOUNDS,
  GLASGOW_MAX_ZOOM,
  GLASGOW_MIN_ZOOM,
  GLASGOW_MOBILE_MIN_ZOOM,
  PARKING_LAYERS,
} from '../config/layers';
import {
  CARTO_VOYAGER_STYLE,
  CLICK_PRIORITY_MAP_LAYERS,
  DISABLED_CAR_PARK_FILTER,
  EMPTY_FC,
  EV_CAR_PARK_FILTER,
  EV_OR_DISABLED_CAR_PARK_FILTER,
  addParkingMapLayers,
  applyResponsiveMapMarkerSizes,
  applyRoadFocusedBasemapStyle,
} from '../config/mapStyles';
import { extractFeatureCoordinates, normalizeFeature } from '../services/arcgisProvider';
import { installExclusiveTouchZoomRotate } from '../utils/touchGestureLock';
import type { LayerId, ParkingFeature } from '../types/parking';

interface ParkingMapProps {
  initialCenter?: [number, number];
  initialZoom?: number;
  visibility: Record<LayerId, boolean>;
  showLandmarks: boolean;
  layerData: Partial<Record<LayerId, FeatureCollection>>;
  selectedFeature: ParkingFeature | null;
  onSelectFeature: (feature: ParkingFeature | null) => void;
  onViewportChange: (viewport: { lng: number; lat: number; zoom: number }) => void;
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
  initialCenter,
  initialZoom,
  visibility,
  showLandmarks,
  layerData,
  selectedFeature,
  onSelectFeature,
  onViewportChange,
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
  const onViewportRef = useRef(onViewportChange);
  const [webglError, setWebglError] = useState<string | null>(() =>
    typeof window !== 'undefined' && !isWebGlSupported()
      ? 'WebGL is unavailable or disabled in this browser.'
      : null,
  );

  showLandmarksRef.current = showLandmarks;
  onSelectRef.current = onSelectFeature;
  onViewportRef.current = onViewportChange;

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current || webglError) return;

    const mobileMediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 767px)')
        : null;
    const isMobileViewport = () =>
      mobileMediaQuery
        ? mobileMediaQuery.matches
        : typeof window !== 'undefined' && window.innerWidth < 768;
    const getMinZoom = () => (isMobileViewport() ? GLASGOW_MOBILE_MIN_ZOOM : GLASGOW_MIN_ZOOM);

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: CARTO_VOYAGER_STYLE,
        center: initialCenter ?? GLASGOW_CENTER,
        zoom: initialZoom ?? GLASGOW_DEFAULT_ZOOM,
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
      const mobile = isMobileViewport();
      map.setMinZoom(mobile ? GLASGOW_MOBILE_MIN_ZOOM : GLASGOW_MIN_ZOOM);
      if (isStyleReadyRef.current) {
        applyResponsiveMapMarkerSizes(map, mobile);
      }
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

    map.on('moveend', () => {
      const center = map.getCenter();
      onViewportRef.current({ lng: center.lng, lat: center.lat, zoom: map.getZoom() });
    });

    map.on('load', () => {
      applyRoadFocusedBasemapStyle(map);
      addParkingMapLayers(map, showLandmarksRef.current, isMobileViewport());

      // Pointer cursor on hover via per-layer events (avoids queryRenderedFeatures on every mousemove)
      for (const { mapLayerId } of CLICK_PRIORITY_MAP_LAYERS) {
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
    });

    // Click handler: individual features open detail panel in priority order
    map.on('click', (event) => {
      const activeLayers = CLICK_PRIORITY_MAP_LAYERS.filter((entry) => {
        const lyr = map.getLayer(entry.mapLayerId);
        if (!lyr) return false;
        return map.getLayoutProperty(entry.mapLayerId, 'visibility') !== 'none';
      });
      if (activeLayers.length === 0) {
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
        layers: activeLayers.map((entry) => entry.mapLayerId),
      });

      for (const entry of activeLayers) {
        const hit = hits.find((feature) => feature.layer.id === entry.mapLayerId);
        if (hit) {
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
          return;
        }
      }

      onSelectRef.current(null);
    });

    mapRef.current = map;

    return () => {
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
  }, [layerData]);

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
        const suffixIds = [
          `layer-${layer.id}-pin`,
          `layer-${layer.id}-circle`,
          `layer-${layer.id}-label`,
          `layer-${layer.id}-cluster`,
          `layer-${layer.id}-cluster-count`,
          `layer-${layer.id}-line`,
          `layer-${layer.id}-fill`,
          `layer-${layer.id}-outline`,
        ];
        for (const mlId of suffixIds) {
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
  }, [visibility]);

  // Sync City Landmarks reference layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncLandmarks = () => {
      if (!isStyleReadyRef.current) return;
      const vis = showLandmarks ? 'visible' : 'none';
      for (const id of ['layer-city-landmarks-dot', 'layer-city-landmarks-label']) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', vis);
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
  }, [showLandmarks]);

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
  }, [selectedFeature]);

  // Fly to search / selected target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;

    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? 15.5,
      essential: true,
    });
  }, [flyToTarget]);

  // Show or clear address search marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    searchMarkerRef.current?.remove();
    searchMarkerRef.current = null;

    if (!searchMarker) return;

    const el = document.createElement('div');
    el.className =
      'h-5 w-5 rounded-full border-2 border-white bg-[#E05363] shadow-lg ring-4 ring-[#E05363]/25 sm:h-4 sm:w-4';

    searchMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(searchMarker)
      .addTo(map);
  }, [searchMarker]);

  // Show user geolocation dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    userMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.className =
      'h-5 w-5 rounded-full border-2 border-white bg-[#1987BD] shadow-lg ring-4 ring-[#1987BD]/30 sm:h-4 sm:w-4';

    userMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
  }, [userLocation]);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-900 sm:text-base">
            Interactive Map Unavailable
          </h2>
          <p className="mt-1.5 text-base text-slate-600 sm:text-sm">{webglError}</p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
