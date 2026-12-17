import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { AlertTriangle } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import {
  GLASGOW_CENTER,
  GLASGOW_DEFAULT_ZOOM,
  GLASGOW_MAX_BOUNDS,
  PARKING_LAYERS,
} from '../config/layers';
import { GLASGOW_LANDMARKS_GEOJSON } from '../config/landmarks';
import { extractFeatureCoordinates, normalizeFeature } from '../services/arcgisProvider';
import type {
  LayerId,
  LiveAvailability,
  ParkingFeature,
  QuickFilterId,
} from '../types/parking';
import { filterLayerGeoJson } from '../utils/spatial';

const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

interface ParkingMapProps {
  initialCenter?: [number, number];
  initialZoom?: number;
  visibility: Record<LayerId, boolean>;
  showLandmarks: boolean;
  layerData: Partial<Record<LayerId, FeatureCollection>>;
  activeFilter: QuickFilterId;
  liveByMatchKey: Map<string, LiveAvailability>;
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

/**
 * Draws a crisp white lightning bolt (matching the Lucide Zap icon in the sidebar legend)
 * onto an offscreen canvas so MapLibre renders it reliably without depending on basemap font glyphs.
 */
function createZapIconImageData(): ImageData | null {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Scale Lucide's 24x24 viewBox to 32x32
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(13, 2);
  ctx.lineTo(3, 14);
  ctx.lineTo(12, 14);
  ctx.lineTo(11, 22);
  ctx.lineTo(21, 10);
  ctx.lineTo(12, 10);
  ctx.closePath();
  ctx.fill();

  return ctx.getImageData(0, 0, size, size);
}

const CLICK_PRIORITY_MAP_LAYERS: Array<{ mapLayerId: string; layerId: LayerId }> = [
  { mapLayerId: 'layer-council-car-parks-circle', layerId: 'council-car-parks' },
  { mapLayerId: 'layer-private-car-parks-circle', layerId: 'private-car-parks' },
  { mapLayerId: 'layer-ev-chargers-circle', layerId: 'ev-chargers' },
  { mapLayerId: 'layer-park-and-ride-circle', layerId: 'park-and-ride' },
  { mapLayerId: 'layer-parking-meters-circle', layerId: 'parking-meters' },
  { mapLayerId: 'layer-city-centre-on-street-all-circle', layerId: 'city-centre-on-street-all' },
  { mapLayerId: 'layer-lez-zone-fill', layerId: 'lez-zone' },
];

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

export function ParkingMap({
  initialCenter,
  initialZoom,
  visibility,
  showLandmarks,
  layerData,
  activeFilter,
  liveByMatchKey,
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
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const liveMapRef = useRef(liveByMatchKey);
  const showLandmarksRef = useRef(showLandmarks);
  const onSelectRef = useRef(onSelectFeature);
  const onViewportRef = useRef(onViewportChange);
  const [webglError, setWebglError] = useState<string | null>(() =>
    typeof window !== 'undefined' && !isWebGlSupported()
      ? 'WebGL is unavailable or disabled in this browser.'
      : null,
  );

  liveMapRef.current = liveByMatchKey;
  showLandmarksRef.current = showLandmarks;
  onSelectRef.current = onSelectFeature;
  onViewportRef.current = onViewportChange;

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current || webglError) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: CARTO_VOYAGER_STYLE,
        center: initialCenter ?? GLASGOW_CENTER,
        zoom: initialZoom ?? GLASGOW_DEFAULT_ZOOM,
        minZoom: 10,
        maxZoom: 19,
        maxBounds: GLASGOW_MAX_BOUNDS,
        attributionControl: false,
      });
    } catch {
      setWebglError('Could not initialize the interactive WebGL map.');
      return;
    }

    const canvas = map.getCanvas();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('The browser graphics context (WebGL) was lost.');
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: 'Glasgow City Council (OGL v3) · Open Charge Map (CC BY 4.0)',
      }),
      'bottom-right',
    );

    // MapLibre opens compact attribution by default; start collapsed on initial load
    const attribEl = containerRef.current.querySelector('.maplibregl-ctrl-attrib');
    if (attribEl) {
      attribEl.classList.remove('maplibregl-compact-show');
      attribEl.removeAttribute('open');
    }

    map.on('moveend', () => {
      const center = map.getCenter();
      onViewportRef.current({ lng: center.lng, lat: center.lat, zoom: map.getZoom() });
    });

    map.on('load', () => {
      // 1. LEZ Polygon (bottom)
      map.addSource('src-lez-zone', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-lez-zone-fill',
        type: 'fill',
        source: 'src-lez-zone',
        paint: {
          'fill-color': '#dc2626',
          'fill-opacity': 0.08,
        },
      });
      map.addLayer({
        id: 'layer-lez-zone-outline',
        type: 'line',
        source: 'src-lez-zone',
        paint: {
          'line-color': '#b91c1c',
          'line-width': 2.5,
          'line-dasharray': [4, 2],
        },
      });

      // 2. City Centre On-Street Spaces (individual points, scaled & hidden when zoomed out)
      map.addSource('src-city-centre-on-street-all', {
        type: 'geojson',
        data: EMPTY_FC,
      });
      map.addLayer({
        id: 'layer-city-centre-on-street-all-circle',
        type: 'circle',
        source: 'src-city-centre-on-street-all',
        minzoom: 13.5,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 2, 15, 3.5, 17, 5.5, 19, 7],
          'circle-color': [
            'case',
            ['==', ['to-string', ['get', 'disabled']], '1'],
            '#0284c7',
            '#7c3aed',
          ],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.2, 0.82],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 15, 0.75, 17, 1.25],
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 0.9],
        },
      });

      // 3. Major City Landmarks (reference orientation layer, rendered below parking pins)
      const initialLandmarkVisibility = showLandmarksRef.current ? 'visible' : 'none';
      map.addSource('src-city-landmarks', {
        type: 'geojson',
        data: GLASGOW_LANDMARKS_GEOJSON,
      });
      map.addLayer({
        id: 'layer-city-landmarks-dot',
        type: 'circle',
        source: 'src-city-landmarks',
        minzoom: 11,
        layout: {
          visibility: initialLandmarkVisibility,
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 4.5],
          'circle-color': '#334155',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'layer-city-landmarks-label',
        type: 'symbol',
        source: 'src-city-landmarks',
        minzoom: 11,
        layout: {
          visibility: initialLandmarkVisibility,
          'text-field': ['get', 'name'],
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 11.5, 16, 12.5],
          'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
          'text-radial-offset': 0.65,
          'text-max-width': 11,
          'symbol-sort-key': ['get', 'priority'],
        },
        paint: {
          'text-color': '#1e293b',
          'text-halo-color': 'rgba(255, 255, 255, 0.94)',
          'text-halo-width': 2,
          'text-halo-blur': 0.5,
        },
      });

      // 4. Parking Meters (921 individual points, scaled & hidden when zoomed out)
      map.addSource('src-parking-meters', {
        type: 'geojson',
        data: EMPTY_FC,
      });
      map.addLayer({
        id: 'layer-parking-meters-circle',
        type: 'circle',
        source: 'src-parking-meters',
        minzoom: 12,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 1.75, 13.5, 3.25, 15, 5, 17, 7],
          'circle-color': '#d97706',
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 12.8, 0.88],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 1, 16, 1.5],
          'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13.5, 0.9],
        },
      });

      // 5. Park & Ride Sites
      map.addSource('src-park-and-ride', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-park-and-ride-circle',
        type: 'circle',
        source: 'src-park-and-ride',
        paint: {
          'circle-radius': 10,
          'circle-color': '#be185d',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
      map.addLayer({
        id: 'layer-park-and-ride-label',
        type: 'symbol',
        source: 'src-park-and-ride',
        layout: {
          'text-field': 'P+R',
          'text-size': 8.5,
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-allow-overlap': true,
        },
        paint: { 'text-color': '#ffffff' },
      });

      // 5b. Public EV Charging Stations (Open Charge Map: forecourts, supermarkets, car parks & on-street)
      const zapIcon = createZapIconImageData();
      if (zapIcon && !map.hasImage('ev-zap-icon')) {
        map.addImage('ev-zap-icon', zapIcon, { pixelRatio: 2 });
      }

      map.addSource('src-ev-chargers', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-ev-chargers-circle',
        type: 'circle',
        source: 'src-ev-chargers',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 4.5, 13, 7.5, 16, 10],
          'circle-color': [
            'case',
            ['==', ['get', 'isOperational'], false],
            '#94a3b8',
            [
              'match',
              ['get', 'powerTier'],
              'ultra-rapid',
              '#064e3b', // Deep forest green (100kW+)
              'rapid',
              '#16a34a', // Vivid mid green (43-99kW)
              '#4ade80', // Bright light green (Fast/Slow/Unknown)
            ],
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 13, 2, 16, 2.5],
        },
      });
      if (map.hasImage('ev-zap-icon')) {
        map.addLayer({
          id: 'layer-ev-chargers-label',
          type: 'symbol',
          source: 'src-ev-chargers',
          minzoom: 12,
          layout: {
            'icon-image': 'ev-zap-icon',
            'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 13.5, 0.65, 16, 0.82],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      // 6. Private & Other Car Parks
      map.addSource('src-private-car-parks', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-private-car-parks-circle',
        type: 'circle',
        source: 'src-private-car-parks',
        paint: {
          'circle-radius': 11,
          'circle-color': [
            'match',
            ['coalesce', ['get', '_liveStatus'], 'none'],
            'available',
            '#059669',
            'nearly_full',
            '#d97706',
            'full',
            '#dc2626',
            'closed',
            '#64748b',
            '#4338ca',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
      map.addLayer({
        id: 'layer-private-car-parks-label',
        type: 'symbol',
        source: 'src-private-car-parks',
        layout: {
          'text-field': 'P',
          'text-size': 11,
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-allow-overlap': true,
        },
        paint: { 'text-color': '#ffffff' },
      });

      // 10. Council Car Parks (topmost)
      map.addSource('src-council-car-parks', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-council-car-parks-circle',
        type: 'circle',
        source: 'src-council-car-parks',
        paint: {
          'circle-radius': 11,
          'circle-color': [
            'match',
            ['coalesce', ['get', '_liveStatus'], 'none'],
            'available',
            '#059669',
            'nearly_full',
            '#d97706',
            'full',
            '#dc2626',
            'closed',
            '#64748b',
            '#1d4ed8',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
      map.addLayer({
        id: 'layer-council-car-parks-label',
        type: 'symbol',
        source: 'src-council-car-parks',
        layout: {
          'text-field': 'P',
          'text-size': 11,
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-allow-overlap': true,
        },
        paint: { 'text-color': '#ffffff' },
      });

      // Selected feature highlight ring (scaled per layer & zoom to match each icon's size)
      map.addSource('src-selected-highlight', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-selected-highlight',
        type: 'circle',
        source: 'src-selected-highlight',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12,
            [
              'match',
              ['get', 'layerId'],
              'parking-meters',
              5,
              'city-centre-on-street-all',
              5,
              'ev-chargers',
              11,
              'park-and-ride',
              16,
              17,
            ],
            13.5,
            [
              'match',
              ['get', 'layerId'],
              'parking-meters',
              7,
              'city-centre-on-street-all',
              5,
              'ev-chargers',
              13,
              'park-and-ride',
              16,
              17,
            ],
            15,
            [
              'match',
              ['get', 'layerId'],
              'parking-meters',
              9.5,
              'city-centre-on-street-all',
              7.25,
              'ev-chargers',
              15,
              'park-and-ride',
              16,
              17,
            ],
            17,
            [
              'match',
              ['get', 'layerId'],
              'parking-meters',
              11.5,
              'city-centre-on-street-all',
              9.75,
              'ev-chargers',
              16,
              'park-and-ride',
              16,
              17,
            ],
            19,
            [
              'match',
              ['get', 'layerId'],
              'parking-meters',
              11.5,
              'city-centre-on-street-all',
              11.25,
              'ev-chargers',
              16,
              'park-and-ride',
              16,
              17,
            ],
          ],
          'circle-color': 'rgba(37, 99, 235, 0.15)',
          'circle-stroke-color': '#2563eb',
          'circle-stroke-width': [
            'match',
            ['get', 'layerId'],
            'parking-meters',
            2,
            'city-centre-on-street-all',
            2,
            2.5,
          ],
        },
      });

      isStyleReadyRef.current = true;
    });

    // Click handler: individual features open detail panel in priority order
    map.on('click', (event) => {
      const activeLayers = CLICK_PRIORITY_MAP_LAYERS.filter((entry) => {
        const lyr = map.getLayer(entry.mapLayerId);
        if (!lyr) return false;
        return map.getLayoutProperty(entry.mapLayerId, 'visibility') !== 'none';
      });

      for (const entry of activeLayers) {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: [entry.mapLayerId],
        });
        if (hits.length > 0) {
          const hit = hits[0];
          const coords = extractFeatureCoordinates(hit.geometry) ?? [
            event.lngLat.lng,
            event.lngLat.lat,
          ];
          const normalized = normalizeFeature(
            entry.layerId,
            (hit.properties ?? {}) as Record<string, unknown>,
            coords,
          );

          if (normalized.kind === 'car_park') {
            const liveStatus =
              liveMapRef.current.get(normalized.id) ??
              liveMapRef.current.get(normalized.normalizedMatchKey);
            if (liveStatus) {
              normalized.liveStatus = liveStatus;
            }
          }

          onSelectRef.current(normalized);
          return;
        }
      }

      onSelectRef.current(null);
    });

    // Pointer cursor on hover
    map.on('mousemove', (event) => {
      const interactiveIds = CLICK_PRIORITY_MAP_LAYERS.map((l) => l.mapLayerId).filter((id) =>
        Boolean(map.getLayer(id)),
      );
      if (interactiveIds.length === 0) return;
      const hits = map.queryRenderedFeatures(event.point, { layers: interactiveIds });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
    });

    mapRef.current = map;

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      isStyleReadyRef.current = false;
      searchMarkerRef.current?.remove();
      userMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync filtered GeoJSON data & visibility to MapLibre sources/layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sync = () => {
      if (!isStyleReadyRef.current) return;
      const lezFc = layerData['lez-zone'];

      for (const layer of PARKING_LAYERS) {
        const sourceId = `src-${layer.id}`;
        const source = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
        const rawData = layerData[layer.id];

        if (source && rawData) {
          let filtered = filterLayerGeoJson(layer.id, rawData, activeFilter, lezFc);

          if (layer.v2LiveEnabled && liveByMatchKey.size > 0) {
            filtered = {
              ...filtered,
              features: filtered.features.map((feat) => {
                const normalized = normalizeFeature(
                  layer.id,
                  (feat.properties ?? {}) as Record<string, unknown>,
                  null,
                );
                if (normalized.kind === 'car_park') {
                  const live =
                    liveByMatchKey.get(normalized.id) ??
                    liveByMatchKey.get(normalized.normalizedMatchKey);
                  if (live) {
                    return {
                      ...feat,
                      properties: { ...feat.properties, _liveStatus: live.status },
                    };
                  }
                }
                return feat;
              }),
            };
          }

          source.setData(filtered);
        }

        const vis = visibility[layer.id] ? 'visible' : 'none';
        const suffixIds = [
          `layer-${layer.id}-circle`,
          `layer-${layer.id}-label`,
          `layer-${layer.id}-line`,
          `layer-${layer.id}-fill`,
          `layer-${layer.id}-outline`,
        ];
        for (const mlId of suffixIds) {
          if (map.getLayer(mlId)) {
            map.setLayoutProperty(mlId, 'visibility', vis);
          }
        }
      }
    };

    if (isStyleReadyRef.current) {
      sync();
    } else {
      map.once('load', sync);
    }
  }, [activeFilter, layerData, liveByMatchKey, visibility]);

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
      'h-4 w-4 rounded-full border-2 border-white bg-rose-600 shadow-lg ring-4 ring-rose-500/25';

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
      'h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-lg ring-4 ring-blue-500/35';

    userMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
  }, [userLocation]);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Interactive Map Unavailable
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">{webglError}</p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
