import type maplibregl from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { GLASGOW_LANDMARKS_GEOJSON } from './landmarks';
import type { LayerId } from '../types/parking';

export const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

export const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

export const CLICK_PRIORITY_MAP_LAYERS: Array<{ mapLayerId: string; layerId: LayerId }> = [
  { mapLayerId: 'layer-council-car-parks-circle', layerId: 'council-car-parks' },
  { mapLayerId: 'layer-private-car-parks-circle', layerId: 'private-car-parks' },
  { mapLayerId: 'layer-ev-chargers-circle', layerId: 'ev-chargers' },
  { mapLayerId: 'layer-disabled-bays-circle', layerId: 'disabled-bays' },
  { mapLayerId: 'layer-park-and-ride-circle', layerId: 'park-and-ride' },
  { mapLayerId: 'layer-parking-meters-circle', layerId: 'parking-meters' },
  { mapLayerId: 'layer-city-centre-on-street-all-circle', layerId: 'city-centre-on-street-all' },
  { mapLayerId: 'layer-lez-zone-fill', layerId: 'lez-zone' },
];

export const EV_CAR_PARK_FILTER: maplibregl.FilterSpecification = [
  '>',
  ['to-number', ['coalesce', ['get', 'EV_spaces'], 0], 0],
  0,
];

export const DISABLED_CAR_PARK_FILTER: maplibregl.FilterSpecification = [
  '>',
  ['to-number', ['coalesce', ['get', 'Disabled'], 0], 0],
  0,
];

export const EV_OR_DISABLED_CAR_PARK_FILTER: maplibregl.FilterSpecification = [
  'any',
  EV_CAR_PARK_FILTER,
  DISABLED_CAR_PARK_FILTER,
];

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

/**
 * Draws a composite sky-blue circle + white border + white wheelchair symbol onto an offscreen canvas.
 * Rendering the circle and icon as one atomic image lets adjacent bays stack cleanly like coins
 * without wheelchair strokes tangling across neighbouring dots or disappearing under collision checks.
 */
function createBlueBadgePinImageData(): ImageData | null {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const center = size / 2;
  const radius = 25;

  // Sky-blue disc + crisp white border
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#0284c7';
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // White wheelchair symbol centered inside the disc (24x24 viewBox mapped to 34x34 inner area)
  const iconBox = 34;
  const offset = (size - iconBox) / 2;
  ctx.save();
  ctx.translate(offset, offset);
  ctx.scale(iconBox / 24, iconBox / 24);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(11.5, 4.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Torso, seat, and leg
  ctx.beginPath();
  ctx.moveTo(11.5, 8.2);
  ctx.lineTo(11.5, 13.5);
  ctx.lineTo(16.2, 13.5);
  ctx.lineTo(18.2, 18.4);
  ctx.stroke();

  // Arm
  ctx.beginPath();
  ctx.moveTo(11.5, 10.6);
  ctx.lineTo(15.2, 10.6);
  ctx.stroke();

  // Wheel
  ctx.beginPath();
  ctx.arc(10.4, 16.4, 4.1, 0.12 * Math.PI, 1.38 * Math.PI);
  ctx.stroke();
  ctx.restore();

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Registers all GeoJSON sources, canvas icons, and MapLibre style layers in z-order.
 */
export function addParkingMapLayers(map: maplibregl.Map, showLandmarks: boolean): void {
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

  // 2. City Centre On-Street Spaces (zoom-scaled; Blue Badge spaces use composite badge at z16+)
  const disabledBayPin = createBlueBadgePinImageData();
  if (disabledBayPin && !map.hasImage('disabled-bay-icon')) {
    map.addImage('disabled-bay-icon', disabledBayPin, { pixelRatio: 2 });
  }

  const isCityCentreDisabled: maplibregl.ExpressionSpecification = [
    'any',
    ['==', ['to-string', ['get', 'disabled']], '1'],
    ['==', ['downcase', ['coalesce', ['get', 'type'], '']], 'disabled'],
  ];

  map.addSource('src-city-centre-on-street-all', {
    type: 'geojson',
    data: EMPTY_FC,
  });
  map.addLayer({
    id: 'layer-city-centre-on-street-all-circle',
    type: 'circle',
    source: 'src-city-centre-on-street-all',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 13.5, 2, 15, 3.5, 17, 7.5, 18, 9.5, 19, 11],
      'circle-color': ['case', isCityCentreDisabled, '#0284c7', '#7c3aed'],
      'circle-opacity': 0.85,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 15, 0.75, 17, 1.5, 19, 2],
      'circle-stroke-opacity': 0.9,
    },
  });
  if (map.hasImage('disabled-bay-icon')) {
    map.addLayer({
      id: 'layer-city-centre-on-street-all-label',
      type: 'symbol',
      source: 'src-city-centre-on-street-all',
      minzoom: 16,
      filter: isCityCentreDisabled,
      layout: {
        'icon-image': 'disabled-bay-icon',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 16, 0.44, 17, 0.6, 18, 0.76, 19, 0.88],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  // 3. Major City Landmarks (reference orientation layer, rendered below parking pins)
  const initialLandmarkVisibility = showLandmarks ? 'visible' : 'none';
  map.addSource('src-city-landmarks', {
    type: 'geojson',
    data: GLASGOW_LANDMARKS_GEOJSON,
  });
  map.addLayer({
    id: 'layer-city-landmarks-dot',
    type: 'circle',
    source: 'src-city-landmarks',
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

  // 4. Parking Meters (921 individual points, zoom-scaled)
  map.addSource('src-parking-meters', {
    type: 'geojson',
    data: EMPTY_FC,
  });
  map.addLayer({
    id: 'layer-parking-meters-circle',
    type: 'circle',
    source: 'src-parking-meters',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 12, 2, 13.5, 3.25, 15, 5, 17, 7],
      'circle-color': '#d97706',
      'circle-opacity': 0.88,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 1, 16, 1.5],
      'circle-stroke-opacity': 0.9,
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

  // 6. Public EV Charging Stations (Open Charge Map: forecourts, supermarkets, car parks & on-street)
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

  // 7. Blue Badge Bays (Official Council City Centre + Community OpenStreetMap)
  const isMultiBlueBadgeBay: maplibregl.ExpressionSpecification = [
    '>',
    ['coalesce', ['to-number', ['get', 'capacity']], 0],
    1,
  ];

  map.addSource('src-disabled-bays', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'layer-disabled-bays-circle',
    type: 'circle',
    source: 'src-disabled-bays',
    paint: {
      'circle-radius': [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        ['case', isMultiBlueBadgeBay, 2.5, 1.5],
        13.5,
        ['case', isMultiBlueBadgeBay, 4, 2],
        15,
        ['case', isMultiBlueBadgeBay, 6.5, 3.5],
        17,
        ['case', isMultiBlueBadgeBay, 9.5, 7.5],
        18,
        ['case', isMultiBlueBadgeBay, 11, 9.5],
        19,
        ['case', isMultiBlueBadgeBay, 12.5, 11],
      ],
      'circle-color': '#0284c7', // Sky 600 (distinct from deep blue/indigo P car parks)
      'circle-opacity': 0.88,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': [
        'interpolate',
        ['linear'],
        ['zoom'],
        13.5,
        0,
        15,
        ['case', isMultiBlueBadgeBay, 1.5, 0.75],
        17,
        ['case', isMultiBlueBadgeBay, 2, 1.5],
        19,
        ['case', isMultiBlueBadgeBay, 2.2, 2],
      ],
      'circle-stroke-opacity': 0.9,
    },
  });
  if (map.hasImage('disabled-bay-icon')) {
    map.addLayer({
      id: 'layer-disabled-bays-label',
      type: 'symbol',
      source: 'src-disabled-bays',
      minzoom: 16,
      filter: ['!', isMultiBlueBadgeBay],
      layout: {
        'icon-image': 'disabled-bay-icon',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 16, 0.44, 17, 0.6, 18, 0.76, 19, 0.88],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
  map.addLayer({
    id: 'layer-disabled-bays-count',
    type: 'symbol',
    source: 'src-disabled-bays',
    minzoom: 14.5,
    filter: isMultiBlueBadgeBay,
    layout: {
      'text-field': ['to-string', ['get', 'capacity']],
      'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 14.5, 8.5, 17, 10.5, 19, 12],
      'text-allow-overlap': false,
      'text-ignore-placement': false,
      'text-padding': 2,
    },
    paint: {
      'text-color': '#ffffff',
    },
  });

  // 8. Private & Other Car Parks
  map.addSource('src-private-car-parks', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'layer-private-car-parks-circle',
    type: 'circle',
    source: 'src-private-car-parks',
    paint: {
      'circle-radius': 11,
      'circle-color': '#4338ca',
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

  // 9. Council Car Parks (topmost)
  map.addSource('src-council-car-parks', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'layer-council-car-parks-circle',
    type: 'circle',
    source: 'src-council-car-parks',
    paint: {
      'circle-radius': 11,
      'circle-color': '#1d4ed8',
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
          'disabled-bays',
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
          5.5,
          'disabled-bays',
          5.5,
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
          'disabled-bays',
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
          12,
          'disabled-bays',
          12,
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
          16,
          'disabled-bays',
          16,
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
        'disabled-bays',
        2,
        2.5,
      ],
    },
  });
}
