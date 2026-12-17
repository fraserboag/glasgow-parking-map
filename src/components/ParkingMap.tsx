import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { AlertTriangle, List } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import {
  GLASGOW_CENTER,
  GLASGOW_DEFAULT_ZOOM,
  PARKING_LAYERS,
} from '../config/layers';
import { extractFeatureCoordinates, normalizeFeature } from '../services/arcgisProvider';
import type {
  LayerId,
  LiveAvailability,
  ParkingFeature,
  QuickFilterId,
} from '../types/parking';
import { filterLayerGeoJson } from '../utils/spatial';

const CARTO_POSITRON_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

interface ParkingMapProps {
  initialCenter?: [number, number];
  initialZoom?: number;
  visibility: Record<LayerId, boolean>;
  layerData: Partial<Record<LayerId, FeatureCollection>>;
  activeFilter: QuickFilterId;
  liveByMatchKey: Map<string, LiveAvailability>;
  selectedFeature: ParkingFeature | null;
  onSelectFeature: (feature: ParkingFeature | null) => void;
  onViewportChange: (viewport: { lng: number; lat: number; zoom: number }) => void;
  onOpenListView?: () => void;
  flyToTarget: { lng: number; lat: number; zoom?: number; label?: string } | null;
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

const CLUSTERED_LAYER_CONFIG: Array<{
  layerId: LayerId;
  sourceId: string;
  clusterLayerId: string;
  countLayerId: string;
  color: string;
  maxZoom: number;
  radius: number;
}> = [
  {
    layerId: 'parking-meters',
    sourceId: 'src-parking-meters',
    clusterLayerId: 'layer-parking-meters-cluster',
    countLayerId: 'layer-parking-meters-cluster-count',
    color: '#d97706',
    maxZoom: 14,
    radius: 42,
  },
  {
    layerId: 'ev-chargers',
    sourceId: 'src-ev-chargers',
    clusterLayerId: 'layer-ev-chargers-cluster',
    countLayerId: 'layer-ev-chargers-cluster-count',
    color: '#65a30d',
    maxZoom: 14,
    radius: 42,
  },
  {
    layerId: 'city-centre-on-street-all',
    sourceId: 'src-city-centre-on-street-all',
    clusterLayerId: 'layer-city-centre-on-street-all-cluster',
    countLayerId: 'layer-city-centre-on-street-all-cluster-count',
    color: '#7c3aed',
    maxZoom: 15,
    radius: 45,
  },
];

const CLICK_PRIORITY_MAP_LAYERS: Array<{ mapLayerId: string; layerId: LayerId }> = [
  { mapLayerId: 'layer-council-car-parks-circle', layerId: 'council-car-parks' },
  { mapLayerId: 'layer-city-centre-mscp-circle', layerId: 'city-centre-mscp' },
  { mapLayerId: 'layer-park-and-ride-circle', layerId: 'park-and-ride' },
  { mapLayerId: 'layer-on-street-bays-line', layerId: 'on-street-bays' },
  { mapLayerId: 'layer-parking-meters-circle', layerId: 'parking-meters' },
  { mapLayerId: 'layer-ev-chargers-circle', layerId: 'ev-chargers' },
  { mapLayerId: 'layer-city-centre-on-street-all-circle', layerId: 'city-centre-on-street-all' },
  { mapLayerId: 'layer-lez-zone-fill', layerId: 'lez-zone' },
];

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

export function ParkingMap({
  initialCenter,
  initialZoom,
  visibility,
  layerData,
  activeFilter,
  liveByMatchKey,
  selectedFeature,
  onSelectFeature,
  onViewportChange,
  onOpenListView,
  flyToTarget,
  userLocation,
}: ParkingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isStyleReadyRef = useRef(false);
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const liveMapRef = useRef(liveByMatchKey);
  const onSelectRef = useRef(onSelectFeature);
  const onViewportRef = useRef(onViewportChange);
  const [webglError, setWebglError] = useState<string | null>(() =>
    typeof window !== 'undefined' && !isWebGlSupported()
      ? 'WebGL is unavailable or disabled in this browser.'
      : null,
  );

  liveMapRef.current = liveByMatchKey;
  onSelectRef.current = onSelectFeature;
  onViewportRef.current = onViewportChange;

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current || webglError) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: CARTO_POSITRON_STYLE,
        center: initialCenter ?? GLASGOW_CENTER,
        zoom: initialZoom ?? GLASGOW_DEFAULT_ZOOM,
        minZoom: 10,
        maxZoom: 19,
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
        customAttribution: 'Glasgow City Council (OGL v3)',
      }),
      'bottom-right',
    );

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

      // 2. All City Centre On-Street Spaces (clustered)
      map.addSource('src-city-centre-on-street-all', {
        type: 'geojson',
        data: EMPTY_FC,
        cluster: true,
        clusterMaxZoom: 15,
        clusterRadius: 45,
      });
      map.addLayer({
        id: 'layer-city-centre-on-street-all-cluster',
        type: 'circle',
        source: 'src-city-centre-on-street-all',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#7c3aed',
          'circle-radius': ['step', ['get', 'point_count'], 14, 50, 18, 250, 22],
          'circle-opacity': 0.85,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'layer-city-centre-on-street-all-cluster-count',
        type: 'symbol',
        source: 'src-city-centre-on-street-all',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': 11,
        },
        paint: { 'text-color': '#ffffff' },
      });
      map.addLayer({
        id: 'layer-city-centre-on-street-all-circle',
        type: 'circle',
        source: 'src-city-centre-on-street-all',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 5.5],
          'circle-color': [
            'case',
            ['==', ['to-string', ['get', 'disabled']], '1'],
            '#0284c7',
            '#7c3aed',
          ],
          'circle-opacity': 0.85,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1,
        },
      });

      // 3. PfZ On-Street Parking Bays (lines)
      map.addSource('src-on-street-bays', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-on-street-bays-line',
        type: 'line',
        source: 'src-on-street-bays',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'case',
            ['in', 'Disabled', ['coalesce', ['get', 'Type'], '']],
            '#2563eb',
            '#0284c7',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 6],
        },
      });

      // 4. Parking Meters (921 points — clustered!)
      map.addSource('src-parking-meters', {
        type: 'geojson',
        data: EMPTY_FC,
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 42,
      });
      map.addLayer({
        id: 'layer-parking-meters-cluster',
        type: 'circle',
        source: 'src-parking-meters',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#d97706',
          'circle-radius': ['step', ['get', 'point_count'], 13, 25, 16, 100, 20],
          'circle-opacity': 0.88,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'layer-parking-meters-cluster-count',
        type: 'symbol',
        source: 'src-parking-meters',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': 11,
        },
        paint: { 'text-color': '#ffffff' },
      });
      map.addLayer({
        id: 'layer-parking-meters-circle',
        type: 'circle',
        source: 'src-parking-meters',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 4, 15, 6, 17, 7.5],
          'circle-color': '#d97706',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.92,
        },
      });

      // 5. Planned EV Charging Locations (EVCI — clustered!)
      map.addSource('src-ev-chargers', {
        type: 'geojson',
        data: EMPTY_FC,
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 42,
      });
      map.addLayer({
        id: 'layer-ev-chargers-cluster',
        type: 'circle',
        source: 'src-ev-chargers',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#65a30d',
          'circle-radius': ['step', ['get', 'point_count'], 13, 25, 16, 100, 20],
          'circle-opacity': 0.88,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'layer-ev-chargers-cluster-count',
        type: 'symbol',
        source: 'src-ev-chargers',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
          'text-size': 11,
        },
        paint: { 'text-color': '#ffffff' },
      });
      map.addLayer({
        id: 'layer-ev-chargers-circle',
        type: 'circle',
        source: 'src-ev-chargers',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4.5, 15, 7],
          'circle-color': '#65a30d',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      // 6. Park & Ride Sites
      map.addSource('src-park-and-ride', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-park-and-ride-circle',
        type: 'circle',
        source: 'src-park-and-ride',
        paint: {
          'circle-radius': 10,
          'circle-color': '#0f766e',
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

      // 9. City Centre Multi-Storey Car Parks
      map.addSource('src-city-centre-mscp', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-city-centre-mscp-circle',
        type: 'circle',
        source: 'src-city-centre-mscp',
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
        id: 'layer-city-centre-mscp-label',
        type: 'symbol',
        source: 'src-city-centre-mscp',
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

      // Selected feature highlight ring
      map.addSource('src-selected-highlight', { type: 'geojson', data: EMPTY_FC });
      map.addLayer({
        id: 'layer-selected-highlight',
        type: 'circle',
        source: 'src-selected-highlight',
        paint: {
          'circle-radius': 17,
          'circle-color': 'rgba(37, 99, 235, 0.15)',
          'circle-stroke-color': '#2563eb',
          'circle-stroke-width': 2.5,
        },
      });

      isStyleReadyRef.current = true;
    });

    // Click handler: clusters zoom in, individual features open detail panel
    map.on('click', async (event) => {
      // 1. Check clustered layers first
      for (const cl of CLUSTERED_LAYER_CONFIG) {
        if (!map.getLayer(cl.clusterLayerId)) continue;
        if (map.getLayoutProperty(cl.clusterLayerId, 'visibility') === 'none') continue;
        const clusterHits = map.queryRenderedFeatures(event.point, {
          layers: [cl.clusterLayerId],
        });
        if (clusterHits.length > 0) {
          const clusterId = clusterHits[0].properties?.cluster_id as number | undefined;
          const coords = extractFeatureCoordinates(clusterHits[0].geometry);
          const src = map.getSource(cl.sourceId) as maplibregl.GeoJSONSource | undefined;
          if (src && clusterId !== undefined && coords) {
            try {
              const zoom = await src.getClusterExpansionZoom(clusterId);
              map.easeTo({ center: coords, zoom: Math.min(zoom + 0.5, 17.5) });
            } catch {
              map.easeTo({ center: coords, zoom: map.getZoom() + 2 });
            }
          }
          return;
        }
      }

      // 2. Check individual features in priority order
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
      const interactiveIds = [
        ...CLUSTERED_LAYER_CONFIG.map((c) => c.clusterLayerId),
        ...CLICK_PRIORITY_MAP_LAYERS.map((l) => l.mapLayerId),
      ].filter((id) => Boolean(map.getLayer(id)));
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
          `layer-${layer.id}-cluster`,
          `layer-${layer.id}-cluster-count`,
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

  // Sync selected feature highlight ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isStyleReadyRef.current) return;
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
            properties: {},
          },
        ],
      });
    } else {
      src.setData(EMPTY_FC);
    }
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

    if (flyToTarget.label) {
      searchMarkerRef.current?.remove();
      const el = document.createElement('div');
      el.className =
        'h-4 w-4 rounded-full border-2 border-white bg-rose-600 shadow-lg ring-4 ring-rose-500/25';

      searchMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([flyToTarget.lng, flyToTarget.lat])
        .addTo(map);
    }
  }, [flyToTarget]);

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
          <p className="mt-1 text-xs text-slate-500">
            You can still browse all Glasgow car parks, capacities, and directions in the
            accessible list view.
          </p>
          {onOpenListView && (
            <button
              type="button"
              onClick={onOpenListView}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <List className="h-4 w-4" />
              Open Car Park List
            </button>
          )}
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
