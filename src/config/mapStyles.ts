import type maplibregl from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { GLASGOW_LANDMARKS_GEOJSON } from './landmarks';
import { GLASGOW_MAX_ZOOM, GLASGOW_MIN_ZOOM } from './layers';
import { PALETTE } from './palette';
import type { LayerId } from '../types/parking';

export const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

export const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

const OTHER_PARKING_LAYER_IDS = [
  'parking-meters',
  'disabled-bays',
  'ev-chargers',
];

const OTHER_PARKING_DOT_RADIUS: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  1.5,
  12,
  2,
  13.5,
  3.25,
  15,
  6,
  17,
  8,
];

const OTHER_PARKING_DOT_STROKE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12,
  0,
  14,
  1,
  16,
  1.5,
];

const OTHER_PARKING_DOT_OPACITY = 0.94;
const OTHER_PARKING_DOT_STROKE_COLOR = '#ffffff';
const OTHER_PARKING_DOT_STROKE_OPACITY = 0.96;
const OTHER_PARKING_ICON_MINZOOM = 15;

// Shared z15+ composite badge scale for EV Chargers & Blue Badge Bays (~6px→8px inner, ~7px→9.4px outer radius)
const OTHER_PARKING_PIN_SIZE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  15,
  0.54,
  17,
  0.72,
];

// Low-ceiling clustering for dense Other Parking layers: tidy at z13–14.9, fully unclustered at z15+
const OTHER_PARKING_CLUSTER_MAX_ZOOM = 14;
const OTHER_PARKING_CLUSTER_RADIUS = 32;
const OTHER_PARKING_CLUSTER_MIN_POINTS = 2;

const OTHER_PARKING_CLUSTER_OPTIONS = {
  cluster: true,
  clusterMaxZoom: OTHER_PARKING_CLUSTER_MAX_ZOOM,
  clusterRadius: OTHER_PARKING_CLUSTER_RADIUS,
  clusterMinPoints: OTHER_PARKING_CLUSTER_MIN_POINTS,
} as const;

const UNCLUSTERED_POINT_FILTER: maplibregl.ExpressionSpecification = ['!', ['has', 'point_count']];
const CLUSTER_POINT_FILTER: maplibregl.ExpressionSpecification = ['has', 'point_count'];

// Cap cluster bubbles at the "P" car park pin size (~10.6–11.5px outer radius at z13–14)
const OTHER_PARKING_CLUSTER_CIRCLE_RADIUS: maplibregl.ExpressionSpecification = [
  'step',
  ['get', 'point_count'],
  7.5,
  10,
  8.5,
  50,
  9.5,
];

const CAR_PARK_ICON_SIZE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  GLASGOW_MIN_ZOOM,
  0.72,
  GLASGOW_MAX_ZOOM,
  1.12,
];

export const CLICK_PRIORITY_MAP_LAYERS: Array<{
  mapLayerId: string;
  layerId: LayerId;
  clusterSourceId?: string;
}> = [
  { mapLayerId: 'layer-council-car-parks-pin', layerId: 'council-car-parks' },
  { mapLayerId: 'layer-private-car-parks-pin', layerId: 'private-car-parks' },
  { mapLayerId: 'layer-ev-chargers-label', layerId: 'ev-chargers' },
  { mapLayerId: 'layer-ev-chargers-circle', layerId: 'ev-chargers' },
  {
    mapLayerId: 'layer-ev-chargers-cluster',
    layerId: 'ev-chargers',
    clusterSourceId: 'src-ev-chargers',
  },
  { mapLayerId: 'layer-disabled-bays-label', layerId: 'disabled-bays' },
  { mapLayerId: 'layer-disabled-bays-circle', layerId: 'disabled-bays' },
  {
    mapLayerId: 'layer-disabled-bays-cluster',
    layerId: 'disabled-bays',
    clusterSourceId: 'src-disabled-bays',
  },
  { mapLayerId: 'layer-park-and-ride-pin', layerId: 'park-and-ride' },
  { mapLayerId: 'layer-parking-meters-circle', layerId: 'parking-meters' },
  {
    mapLayerId: 'layer-parking-meters-cluster',
    layerId: 'parking-meters',
    clusterSourceId: 'src-parking-meters',
  },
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
 * Draws a composite circular map pin (soft drop shadow + crisp white ring with hairline
 * edge + colored disc + centered white symbol) onto a 96x96 offscreen canvas (pixelRatio 3).
 * Rendering the badge as a single atomic image keeps pins crisp over white roads and lets
 * overlapping markers stack cleanly like coins.
 */
function createBadgePinImageData(
  fillColor: string,
  iconBox: number,
  drawGlyph: (ctx: CanvasRenderingContext2D) => void,
): ImageData | null {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const center = size / 2;
  const outerRadius = 39;
  const innerRadius = 33.5;

  // Grounded white outer disc with soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;
  ctx.beginPath();
  ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Subtle hairline outer stroke so pins remain distinct on white roads and when stacked
  ctx.beginPath();
  ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.stroke();

  // Colored inner disc
  ctx.beginPath();
  ctx.arc(center, center, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Centered white glyph (drawn in a 24x24 viewBox)
  const offset = (size - iconBox) / 2;
  ctx.save();
  ctx.translate(offset, offset);
  ctx.scale(iconBox / 24, iconBox / 24);
  drawGlyph(ctx);
  ctx.restore();

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Draws a composite Park & Ride pin (deep plum disc + white border + Lucide TrainFront icon).
 */
function createParkAndRidePinImageData(): ImageData | null {
  return createBadgePinImageData(PALETTE.parkAndRide, 42, (ctx) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Train body outline
    ctx.beginPath();
    ctx.moveTo(9, 19);
    ctx.arc(9, 14, 5, Math.PI / 2, Math.PI, false);
    ctx.lineTo(4, 10);
    ctx.arc(12, 10, 8, Math.PI, 0, false);
    ctx.lineTo(20, 14);
    ctx.arc(15, 14, 5, 0, Math.PI / 2, false);
    ctx.closePath();
    ctx.stroke();

    // Windshield arch
    ctx.beginPath();
    ctx.moveTo(8, 3.1);
    ctx.lineTo(8, 7);
    ctx.arc(12, 7, 4, Math.PI, 0, true);
    ctx.lineTo(16, 3.1);
    ctx.stroke();

    // Headlights
    ctx.beginPath();
    ctx.moveTo(9, 15);
    ctx.lineTo(8, 14);
    ctx.moveTo(15, 15);
    ctx.lineTo(16, 14);
    ctx.stroke();

    // Rails
    ctx.beginPath();
    ctx.moveTo(8, 19);
    ctx.lineTo(6, 22);
    ctx.moveTo(16, 19);
    ctx.lineTo(18, 22);
    ctx.stroke();
  });
}

/**
 * Draws a composite EV charger pin (shadowed white ring + power-tier disc + lightning bolt)
 * using the shared high-DPI badge renderer so EV pins match Blue Badge bays at z15+.
 */
function createEvPinImageData(fillColor: string, boltColor: string): ImageData | null {
  return createBadgePinImageData(fillColor, 44, (ctx) => {
    ctx.fillStyle = boltColor;
    ctx.beginPath();
    ctx.moveTo(13, 2);
    ctx.lineTo(3, 14);
    ctx.lineTo(12, 14);
    ctx.lineTo(11, 22);
    ctx.lineTo(21, 10);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fill();
  });
}

/**
 * Draws a composite cerulean Blue Badge pin (shadowed white ring + wheelchair symbol)
 * using the shared high-DPI badge renderer so adjacent bays stack cleanly at z15+.
 */
function createBlueBadgePinImageData(): ImageData | null {
  return createBadgePinImageData(PALETTE.disabledBay, 46, (ctx) => {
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
  });
}

/**
 * Draws a composite car park pin (deep heritage blue disc + white border + bold geometric white "P")
 * matching standard UK/EU road-sign parking symbols.
 */
function createParkingPinImageData(fillColor: string): ImageData | null {
  return createBadgePinImageData(fillColor, 40, (ctx) => {
    ctx.fillStyle = '#ffffff';

    ctx.beginPath();
    // Outer P silhouette (optically centered in 24x24)
    ctx.moveTo(5.2, 2.5);
    ctx.lineTo(13.4, 2.5);
    ctx.arc(13.4, 8.7, 6.2, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(9.6, 14.9);
    ctx.lineTo(9.6, 21.5);
    ctx.lineTo(5.2, 21.5);
    ctx.closePath();

    // Inner counter cutout
    ctx.moveTo(9.6, 6.0);
    ctx.lineTo(13.2, 6.0);
    ctx.arc(13.2, 8.7, 2.7, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(9.6, 11.4);
    ctx.closePath();

    ctx.fill('evenodd');
  });
}

/**
 * Adds the shared cluster bubble + count label layers for an Other Parking source.
 */
function addOtherParkingClusterLayers(
  map: maplibregl.Map,
  layerId: LayerId,
  sourceId: string,
  circleColor: string | maplibregl.ExpressionSpecification,
  textColor: string | maplibregl.ExpressionSpecification = '#ffffff',
): void {
  map.addLayer({
    id: `layer-${layerId}-cluster`,
    type: 'circle',
    source: sourceId,
    filter: CLUSTER_POINT_FILTER,
    paint: {
      'circle-radius': OTHER_PARKING_CLUSTER_CIRCLE_RADIUS,
      'circle-color': circleColor,
      'circle-opacity': 0.94,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.5,
      'circle-stroke-opacity': 0.96,
    },
  });
  map.addLayer({
    id: `layer-${layerId}-cluster-count`,
    type: 'symbol',
    source: sourceId,
    filter: CLUSTER_POINT_FILTER,
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
      'text-size': ['step', ['get', 'point_count'], 9.5, 100, 9],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': textColor,
    },
  });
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
      'fill-color': PALETTE.lezFill,
      'fill-opacity': 0.07,
    },
  });
  map.addLayer({
    id: 'layer-lez-zone-outline',
    type: 'line',
    source: 'src-lez-zone',
    paint: {
      'line-color': PALETTE.lezStroke,
      'line-width': 2.25,
      'line-dasharray': [4, 2.5],
    },
  });

  // 2. Major City Landmarks (reference orientation layer, rendered below parking pins)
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

  // 4. Parking Meters (921 individual points, shared Other Parking dot style)
  map.addSource('src-parking-meters', {
    type: 'geojson',
    data: EMPTY_FC,
    ...OTHER_PARKING_CLUSTER_OPTIONS,
  });
  map.addLayer({
    id: 'layer-parking-meters-circle',
    type: 'circle',
    source: 'src-parking-meters',
    filter: UNCLUSTERED_POINT_FILTER,
    paint: {
      'circle-radius': OTHER_PARKING_DOT_RADIUS,
      'circle-color': PALETTE.parkingMeter,
      'circle-opacity': OTHER_PARKING_DOT_OPACITY,
      'circle-stroke-color': OTHER_PARKING_DOT_STROKE_COLOR,
      'circle-stroke-width': OTHER_PARKING_DOT_STROKE_WIDTH,
      'circle-stroke-opacity': OTHER_PARKING_DOT_STROKE_OPACITY,
    },
  });
  addOtherParkingClusterLayers(
    map,
    'parking-meters',
    'src-parking-meters',
    PALETTE.parkingMeter,
    PALETTE.parkingMeterInk,
  );

  // 5. Park & Ride Sites (composite pin so overlapping sites stack cleanly)
  const parkAndRidePin = createParkAndRidePinImageData();
  if (parkAndRidePin && !map.hasImage('park-and-ride-pin-icon')) {
    map.addImage('park-and-ride-pin-icon', parkAndRidePin, { pixelRatio: 3 });
  }

  map.addSource('src-park-and-ride', { type: 'geojson', data: EMPTY_FC });
  if (map.hasImage('park-and-ride-pin-icon')) {
    map.addLayer({
      id: 'layer-park-and-ride-pin',
      type: 'symbol',
      source: 'src-park-and-ride',
      layout: {
        'icon-image': 'park-and-ride-pin-icon',
        'icon-size': CAR_PARK_ICON_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  // 6. Public EV Charging Stations (Open Charge Map: dots below z15, crisp composite lightning pin at z15+)
  const evPinVariants: Array<{ id: string; fill: string; bolt: string }> = [
    { id: 'ev-pin-ultra-rapid', fill: PALETTE.evUltraRapid, bolt: '#ffffff' },
    { id: 'ev-pin-rapid', fill: PALETTE.evRapid, bolt: '#ffffff' },
    { id: 'ev-pin-fast-slow', fill: PALETTE.evFastSlow, bolt: PALETTE.evLightInk },
    { id: 'ev-pin-offline', fill: PALETTE.evOffline, bolt: '#ffffff' },
  ];
  for (const variant of evPinVariants) {
    const pin = createEvPinImageData(variant.fill, variant.bolt);
    if (pin && !map.hasImage(variant.id)) {
      map.addImage(variant.id, pin, { pixelRatio: 3 });
    }
  }

  map.addSource('src-ev-chargers', {
    type: 'geojson',
    data: EMPTY_FC,
    ...OTHER_PARKING_CLUSTER_OPTIONS,
    clusterProperties: {
      maxTier: [
        'max',
        [
          'case',
          ['==', ['get', 'isOperational'], false],
          0,
          ['match', ['get', 'powerTier'], 'ultra-rapid', 3, 'rapid', 2, 1],
        ],
      ],
    },
  });
  map.addLayer({
    id: 'layer-ev-chargers-circle',
    type: 'circle',
    source: 'src-ev-chargers',
    maxzoom: OTHER_PARKING_ICON_MINZOOM,
    filter: UNCLUSTERED_POINT_FILTER,
    paint: {
      'circle-radius': OTHER_PARKING_DOT_RADIUS,
      'circle-color': [
        'case',
        ['==', ['get', 'isOperational'], false],
        PALETTE.evOffline,
        [
          'match',
          ['get', 'powerTier'],
          'ultra-rapid',
          PALETTE.evUltraRapid, // Deep spruce (100kW+)
          'rapid',
          PALETTE.evRapid, // Botanical forest (43-99kW)
          PALETTE.evFastSlow, // Muted emerald (Fast/Slow/Unknown)
        ],
      ],
      'circle-opacity': OTHER_PARKING_DOT_OPACITY,
      'circle-stroke-color': OTHER_PARKING_DOT_STROKE_COLOR,
      'circle-stroke-width': OTHER_PARKING_DOT_STROKE_WIDTH,
      'circle-stroke-opacity': OTHER_PARKING_DOT_STROKE_OPACITY,
    },
  });
  if (evPinVariants.every((v) => map.hasImage(v.id))) {
    map.addLayer({
      id: 'layer-ev-chargers-label',
      type: 'symbol',
      source: 'src-ev-chargers',
      minzoom: OTHER_PARKING_ICON_MINZOOM,
      filter: UNCLUSTERED_POINT_FILTER,
      layout: {
        'icon-image': [
          'case',
          ['==', ['get', 'isOperational'], false],
          'ev-pin-offline',
          [
            'match',
            ['get', 'powerTier'],
            'ultra-rapid',
            'ev-pin-ultra-rapid',
            'rapid',
            'ev-pin-rapid',
            'ev-pin-fast-slow',
          ],
        ],
        'icon-size': OTHER_PARKING_PIN_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
  addOtherParkingClusterLayers(
    map,
    'ev-chargers',
    'src-ev-chargers',
    [
      'match',
      ['get', 'maxTier'],
      3,
      PALETTE.evUltraRapid,
      2,
      PALETTE.evRapid,
      1,
      PALETTE.evFastSlow,
      PALETTE.evOffline,
    ],
    [
      'match',
      ['get', 'maxTier'],
      1,
      PALETTE.evLightInk,
      0,
      PALETTE.evOfflineInk,
      '#ffffff',
    ],
  );

  // 7. Blue Badge Bays (Official Council City Centre + Community OpenStreetMap: dots below z15, crisp composite wheelchair pin at z15+)
  const disabledBayPin = createBlueBadgePinImageData();
  if (disabledBayPin && !map.hasImage('disabled-bay-icon')) {
    map.addImage('disabled-bay-icon', disabledBayPin, { pixelRatio: 3 });
  }

  map.addSource('src-disabled-bays', {
    type: 'geojson',
    data: EMPTY_FC,
    ...OTHER_PARKING_CLUSTER_OPTIONS,
  });
  map.addLayer({
    id: 'layer-disabled-bays-circle',
    type: 'circle',
    source: 'src-disabled-bays',
    maxzoom: OTHER_PARKING_ICON_MINZOOM,
    filter: UNCLUSTERED_POINT_FILTER,
    paint: {
      'circle-radius': OTHER_PARKING_DOT_RADIUS,
      'circle-color': PALETTE.disabledBay,
      'circle-opacity': OTHER_PARKING_DOT_OPACITY,
      'circle-stroke-color': OTHER_PARKING_DOT_STROKE_COLOR,
      'circle-stroke-width': OTHER_PARKING_DOT_STROKE_WIDTH,
      'circle-stroke-opacity': OTHER_PARKING_DOT_STROKE_OPACITY,
    },
  });
  if (map.hasImage('disabled-bay-icon')) {
    map.addLayer({
      id: 'layer-disabled-bays-label',
      type: 'symbol',
      source: 'src-disabled-bays',
      minzoom: OTHER_PARKING_ICON_MINZOOM,
      filter: UNCLUSTERED_POINT_FILTER,
      layout: {
        'icon-image': 'disabled-bay-icon',
        'icon-size': OTHER_PARKING_PIN_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
  addOtherParkingClusterLayers(map, 'disabled-bays', 'src-disabled-bays', PALETTE.disabledBay);

  // 8. Private & Other Car Parks (composite pin sharing traditional deep heritage blue)
  const privateCarParkPin = createParkingPinImageData(PALETTE.carPark);
  if (privateCarParkPin && !map.hasImage('private-car-park-pin-icon')) {
    map.addImage('private-car-park-pin-icon', privateCarParkPin, { pixelRatio: 3 });
  }

  map.addSource('src-private-car-parks', { type: 'geojson', data: EMPTY_FC });
  if (map.hasImage('private-car-park-pin-icon')) {
    map.addLayer({
      id: 'layer-private-car-parks-pin',
      type: 'symbol',
      source: 'src-private-car-parks',
      layout: {
        'icon-image': 'private-car-park-pin-icon',
        'icon-size': CAR_PARK_ICON_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  // 9. Council Car Parks (topmost; composite pin in traditional deep heritage blue)
  const councilCarParkPin = createParkingPinImageData(PALETTE.carPark);
  if (councilCarParkPin && !map.hasImage('council-car-park-pin-icon')) {
    map.addImage('council-car-park-pin-icon', councilCarParkPin, { pixelRatio: 3 });
  }

  map.addSource('src-council-car-parks', { type: 'geojson', data: EMPTY_FC });
  if (map.hasImage('council-car-park-pin-icon')) {
    map.addLayer({
      id: 'layer-council-car-parks-pin',
      type: 'symbol',
      source: 'src-council-car-parks',
      layout: {
        'icon-image': 'council-car-park-pin-icon',
        'icon-size': CAR_PARK_ICON_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }

  // Selected feature highlight ring (scaled per layer & zoom, tinted to match the selected category)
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
        13,
        ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 6.2, 14],
        13.5,
        ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 7, 14.8],
        15,
        ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 9.5, 17],
        17,
        ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 12, 20],
      ],
      'circle-color': [
        'match',
        ['get', 'layerId'],
        'park-and-ride',
        'rgba(126, 87, 194, 0.18)',
        'parking-meters',
        'rgba(242, 156, 56, 0.22)',
        'disabled-bays',
        'rgba(25, 135, 189, 0.18)',
        'ev-chargers',
        'rgba(27, 163, 126, 0.18)',
        'rgba(30, 80, 181, 0.16)',
      ],
      'circle-stroke-color': [
        'match',
        ['get', 'layerId'],
        'park-and-ride',
        PALETTE.parkAndRide,
        'parking-meters',
        PALETTE.parkingMeter,
        'disabled-bays',
        PALETTE.disabledBay,
        'ev-chargers',
        PALETTE.evRapid,
        PALETTE.carPark,
      ],
      'circle-stroke-width': ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 2, 2.5],
    },
  });
}
