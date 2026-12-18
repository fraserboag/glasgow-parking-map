import type maplibregl from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { GLASGOW_LANDMARKS_GEOJSON } from './landmarks';
import { GLASGOW_MAX_ZOOM, GLASGOW_MIN_ZOOM, GLASGOW_MOBILE_MIN_ZOOM } from './layers';
import { PALETTE } from './palette';
import type { LayerId } from '../types/parking';

export const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

export const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

const OTHER_PARKING_LAYER_IDS = [
  'parking-meters',
  'disabled-bays',
  'ev-chargers',
];

const OTHER_PARKING_DOT_RADIUS_DESKTOP: maplibregl.ExpressionSpecification = [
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

// Slightly larger on mobile when zoomed out; close zoom levels (z15+) stay identical to desktop
const OTHER_PARKING_DOT_RADIUS_MOBILE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  2.2,
  12,
  3,
  13.5,
  4.25,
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

// Cap cluster bubbles at the "P" car park pin size (~10.6–11.5px outer radius at z13–14 on desktop)
const OTHER_PARKING_CLUSTER_CIRCLE_RADIUS_DESKTOP: maplibregl.ExpressionSpecification = [
  'step',
  ['get', 'point_count'],
  7.5,
  10,
  8.5,
  50,
  9.5,
];

const OTHER_PARKING_CLUSTER_CIRCLE_RADIUS_MOBILE: maplibregl.ExpressionSpecification = [
  'step',
  ['get', 'point_count'],
  9,
  10,
  10,
  50,
  11,
];

const OTHER_PARKING_CLUSTER_TEXT_SIZE_DESKTOP: maplibregl.ExpressionSpecification = [
  'step',
  ['get', 'point_count'],
  9.5,
  100,
  9,
];

const OTHER_PARKING_CLUSTER_TEXT_SIZE_MOBILE: maplibregl.ExpressionSpecification = [
  'step',
  ['get', 'point_count'],
  11,
  100,
  10,
];

const CAR_PARK_ICON_SIZE_DESKTOP: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  GLASGOW_MIN_ZOOM,
  0.72,
  GLASGOW_MAX_ZOOM,
  1.12,
];

const CAR_PARK_ICON_SIZE_MOBILE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  GLASGOW_MOBILE_MIN_ZOOM,
  0.82,
  GLASGOW_MIN_ZOOM,
  0.86,
  GLASGOW_MAX_ZOOM,
  1.28,
];

const LANDMARK_DOT_RADIUS_DESKTOP: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  3,
  15,
  4.5,
];

const LANDMARK_DOT_RADIUS_MOBILE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  3.75,
  15,
  5.25,
];

const LANDMARK_LABEL_SIZE_DESKTOP: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  10,
  14,
  11.5,
  16,
  12.5,
];

const LANDMARK_LABEL_SIZE_MOBILE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  11.5,
  14,
  13,
  16,
  14,
];

const SELECTED_HIGHLIGHT_RADIUS_DESKTOP: maplibregl.ExpressionSpecification = [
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
];

const SELECTED_HIGHLIGHT_RADIUS_MOBILE: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  12,
  ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 6.5, 16],
  13.5,
  ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 7.8, 16.6],
  15,
  ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 9.5, 19],
  17,
  ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 12, 22.2],
];

function getOtherParkingDotRadius(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile ? OTHER_PARKING_DOT_RADIUS_MOBILE : OTHER_PARKING_DOT_RADIUS_DESKTOP;
}

function getOtherParkingClusterRadius(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile
    ? OTHER_PARKING_CLUSTER_CIRCLE_RADIUS_MOBILE
    : OTHER_PARKING_CLUSTER_CIRCLE_RADIUS_DESKTOP;
}

function getOtherParkingClusterTextSize(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile
    ? OTHER_PARKING_CLUSTER_TEXT_SIZE_MOBILE
    : OTHER_PARKING_CLUSTER_TEXT_SIZE_DESKTOP;
}

function getCarParkIconSize(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile ? CAR_PARK_ICON_SIZE_MOBILE : CAR_PARK_ICON_SIZE_DESKTOP;
}

function getLandmarkDotRadius(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile ? LANDMARK_DOT_RADIUS_MOBILE : LANDMARK_DOT_RADIUS_DESKTOP;
}

function getLandmarkLabelSize(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile ? LANDMARK_LABEL_SIZE_MOBILE : LANDMARK_LABEL_SIZE_DESKTOP;
}

function getSelectedHighlightRadius(isMobile: boolean): maplibregl.ExpressionSpecification {
  return isMobile ? SELECTED_HIGHLIGHT_RADIUS_MOBILE : SELECTED_HIGHLIGHT_RADIUS_DESKTOP;
}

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
  isMobile = false,
): void {
  map.addLayer({
    id: `layer-${layerId}-cluster`,
    type: 'circle',
    source: sourceId,
    filter: CLUSTER_POINT_FILTER,
    paint: {
      'circle-radius': getOtherParkingClusterRadius(isMobile),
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
      'text-size': getOtherParkingClusterTextSize(isMobile),
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': textColor,
    },
  });
}

/**
 * Transforms Carto Voyager's warm building-heavy basemap into a crisp, road-first
 * parking map skin:
 * - Moves buildings beneath the road network, flattens the 2.5D extrusion, and softens
 *   their contrast so roads become the primary visual structure rather than negative space.
 * - Adds visible casings and clear hierarchy to minor, secondary, primary, and trunk/motorway
 *   roads starting at z13 so streets remain legible at zoomed-out city views.
 * - Lowers street-name minzooms (secondary from z15→z13, primary from z14→z12, minor from
 *   z16→z14) and sharpens label contrast so road names are readable without zooming all the way in.
 */
export function applyRoadFocusedBasemapStyle(map: maplibregl.Map): void {
  const setPaint = (layerId: string, prop: string, value: unknown) => {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, prop, value);
    }
  };
  const setLayout = (layerId: string, prop: string, value: unknown) => {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, prop, value);
    }
  };
  const setZoomRange = (layerId: string, minzoom: number, maxzoom = 24) => {
    if (map.getLayer(layerId)) {
      map.setLayerZoomRange(layerId, minzoom, maxzoom);
    }
  };

  // 1. Calm, neutral ground & subdued landcover so white/tinted roads pop as positive figure
  setPaint('background', 'background-color', '#eef1f4');
  setPaint('landuse_residential', 'fill-color', '#e7ebf0');
  setPaint('landuse_residential', 'fill-opacity', 0.45);
  for (const parkId of ['landcover', 'park_national_park', 'park_nature_reserve', 'landuse']) {
    setPaint(parkId, 'fill-color', '#dcead6');
  }
  setPaint('water', 'fill-color', '#bdd6e2');
  setPaint('water_shadow', 'fill-color', '#cde1ea');

  // 2. Recede buildings beneath roads and remove Voyager's 2.5D extruded top layer
  if (map.getLayer('building') && map.getLayer('tunnel_service_case')) {
    map.moveLayer('building', 'tunnel_service_case');
  }
  setPaint('building', 'fill-color', '#e2e6ec');
  setPaint('building', 'fill-opacity', 0.6);
  setLayout('building-top', 'visibility', 'none');

  // 3. Accentuate road network with crisp casings & clear hierarchy from z13–z17
  const minorCaseWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    1.2,
    13,
    2.6,
    14,
    4.2,
    15,
    6.2,
    16,
    9,
    17,
    13,
  ];
  const minorFillWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    0.5,
    13,
    1.3,
    14,
    2.6,
    15,
    4.4,
    16,
    6.8,
    17,
    10.4,
  ];
  const secCaseWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    2.5,
    13,
    4.8,
    14,
    6.8,
    15,
    9,
    16,
    11.8,
    17,
    15.5,
  ];
  const secFillWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    1.5,
    13,
    3.0,
    14,
    4.8,
    15,
    6.8,
    16,
    9.2,
    17,
    12.5,
  ];
  const priCaseWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    3.5,
    13,
    5.8,
    14,
    8,
    15,
    10.4,
    16,
    13.2,
    17,
    17,
  ];
  const priFillWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    2,
    13,
    3.8,
    14,
    5.8,
    15,
    8,
    16,
    10.6,
    17,
    14,
  ];
  const majorCaseWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    4.5,
    13,
    6.8,
    14,
    9.2,
    15,
    11.6,
    16,
    14.8,
    17,
    19,
  ];
  const majorFillWidth: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    12,
    2.8,
    13,
    4.6,
    14,
    6.8,
    15,
    9,
    16,
    12,
    17,
    16,
  ];

  // Minor & service roads (Voyager left minor_case white below z16 and hid minor_fill until z15)
  for (const id of ['road_minor_case', 'bridge_minor_case']) {
    setPaint(id, 'line-color', '#b6c0ce');
    setPaint(id, 'line-width', minorCaseWidth);
  }
  for (const id of ['road_minor_fill', 'bridge_minor_fill']) {
    setZoomRange(id, 13);
    setPaint(id, 'line-color', '#ffffff');
    setPaint(id, 'line-width', minorFillWidth);
  }
  for (const id of ['road_service_case', 'bridge_service_case']) {
    setPaint(id, 'line-color', '#c4cdd8');
  }
  for (const id of ['road_service_fill', 'bridge_service_fill']) {
    setPaint(id, 'line-color', '#ffffff');
  }

  // Secondary & tertiary roads
  for (const id of ['road_sec_case_noramp', 'bridge_sec_case']) {
    setPaint(id, 'line-color', '#c9ae72');
    setPaint(id, 'line-width', secCaseWidth);
  }
  for (const id of ['road_sec_fill_noramp', 'bridge_sec_fill']) {
    setPaint(id, 'line-color', '#fff8d8');
    setPaint(id, 'line-width', secFillWidth);
  }

  // Primary roads & ramps
  for (const id of ['road_pri_case_noramp', 'bridge_pri_case']) {
    setPaint(id, 'line-color', '#d19a3e');
    setPaint(id, 'line-width', priCaseWidth);
  }
  for (const id of ['road_pri_fill_noramp', 'bridge_pri_fill']) {
    setPaint(id, 'line-color', '#fde79c');
    setPaint(id, 'line-width', priFillWidth);
  }
  setPaint('road_pri_case_ramp', 'line-color', '#d19a3e');
  setPaint('road_pri_fill_ramp', 'line-color', '#fde79c');

  // Trunk & motorways (e.g. M8, Clydeside Expressway)
  for (const id of [
    'road_trunk_case_noramp',
    'road_mot_case_noramp',
    'bridge_trunk_case',
    'bridge_mot_case',
  ]) {
    setPaint(id, 'line-color', '#c98528');
    setPaint(id, 'line-width', majorCaseWidth);
  }
  for (const id of [
    'road_trunk_fill_noramp',
    'road_mot_fill_noramp',
    'bridge_trunk_fill',
    'bridge_mot_fill',
  ]) {
    setPaint(id, 'line-color', '#fcd283');
    setPaint(id, 'line-width', majorFillWidth);
  }
  for (const id of ['road_trunk_case_ramp', 'road_mot_case_ramp']) {
    setPaint(id, 'line-color', '#c98528');
  }
  for (const id of ['road_trunk_fill_ramp', 'road_mot_fill_ramp']) {
    setPaint(id, 'line-color', '#fcd283');
  }

  // Tunnels (muted versions of surface roads)
  setPaint('tunnel_minor_case', 'line-color', '#c5ced9');
  setZoomRange('tunnel_minor_fill', 13);
  setPaint('tunnel_minor_fill', 'line-color', '#f3f5f8');
  setPaint('tunnel_sec_case', 'line-color', '#d4be8e');
  setPaint('tunnel_sec_fill', 'line-color', '#f8f2dc');
  setPaint('tunnel_pri_case', 'line-color', '#d9ad64');
  setPaint('tunnel_pri_fill', 'line-color', '#f8e9b8');
  for (const id of ['tunnel_trunk_case', 'tunnel_mot_case']) {
    setPaint(id, 'line-color', '#d6a056');
  }
  for (const id of ['tunnel_trunk_fill', 'tunnel_mot_fill']) {
    setPaint(id, 'line-color', '#f7dda8');
  }

  // 4. Show street names earlier when zoomed out & sharpen contrast for quick scanning
  setZoomRange('roadname_major', 12);
  setPaint('roadname_major', 'text-color', '#334155');
  setPaint('roadname_major', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_major', 'text-halo-width', 1.6);
  setLayout('roadname_major', 'text-size', [
    'interpolate',
    ['linear'],
    ['zoom'],
    13,
    10.5,
    15,
    11.5,
    17,
    13,
  ]);

  setZoomRange('roadname_pri', 12);
  setPaint('roadname_pri', 'text-color', '#334155');
  setPaint('roadname_pri', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_pri', 'text-halo-width', 1.6);
  setLayout('roadname_pri', 'text-size', [
    'interpolate',
    ['linear'],
    ['zoom'],
    13,
    10,
    14.5,
    11,
    16,
    12,
    17,
    12.5,
  ]);

  setZoomRange('roadname_sec', 13);
  setPaint('roadname_sec', 'text-color', '#3f4c5e');
  setPaint('roadname_sec', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_sec', 'text-halo-width', 1.5);
  setLayout('roadname_sec', 'text-size', [
    'interpolate',
    ['linear'],
    ['zoom'],
    13,
    9.5,
    14.5,
    10.5,
    16,
    11.5,
    17,
    12.5,
  ]);
  setLayout('roadname_sec', 'symbol-spacing', 220);

  setZoomRange('roadname_minor', 14);
  setPaint('roadname_minor', 'text-color', '#475569');
  setPaint('roadname_minor', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_minor', 'text-halo-width', 1.5);
  setLayout('roadname_minor', 'text-size', [
    'interpolate',
    ['linear'],
    ['zoom'],
    14,
    9.5,
    15.5,
    10.5,
    17,
    12,
  ]);
  setLayout('roadname_minor', 'symbol-spacing', 220);
}

/**
 * Registers all GeoJSON sources, canvas icons, and MapLibre style layers in z-order.
 */
export function addParkingMapLayers(
  map: maplibregl.Map,
  showLandmarks: boolean,
  isMobile = false,
): void {
  const otherParkingDotRadius = getOtherParkingDotRadius(isMobile);
  const carParkIconSize = getCarParkIconSize(isMobile);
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
      'circle-radius': getLandmarkDotRadius(isMobile),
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
      'text-size': getLandmarkLabelSize(isMobile),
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
      'circle-radius': otherParkingDotRadius,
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
    isMobile,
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
        'icon-size': carParkIconSize,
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
      'circle-radius': otherParkingDotRadius,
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
    isMobile,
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
      'circle-radius': otherParkingDotRadius,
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
  addOtherParkingClusterLayers(
    map,
    'disabled-bays',
    'src-disabled-bays',
    PALETTE.disabledBay,
    '#ffffff',
    isMobile,
  );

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
        'icon-size': carParkIconSize,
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
        'icon-size': carParkIconSize,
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
      'circle-radius': getSelectedHighlightRadius(isMobile),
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

/**
 * Updates map marker and label sizes when switching between mobile and desktop viewports.
 */
export function applyResponsiveMapMarkerSizes(map: maplibregl.Map, isMobile: boolean): void {
  const carParkIconSize = getCarParkIconSize(isMobile);
  for (const id of [
    'layer-council-car-parks-pin',
    'layer-private-car-parks-pin',
    'layer-park-and-ride-pin',
  ]) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'icon-size', carParkIconSize);
    }
  }

  const otherParkingDotRadius = getOtherParkingDotRadius(isMobile);
  const otherParkingClusterRadius = getOtherParkingClusterRadius(isMobile);
  const otherParkingClusterTextSize = getOtherParkingClusterTextSize(isMobile);
  for (const layerId of OTHER_PARKING_LAYER_IDS) {
    const circleId = `layer-${layerId}-circle`;
    if (map.getLayer(circleId)) {
      map.setPaintProperty(circleId, 'circle-radius', otherParkingDotRadius);
    }
    const clusterId = `layer-${layerId}-cluster`;
    if (map.getLayer(clusterId)) {
      map.setPaintProperty(clusterId, 'circle-radius', otherParkingClusterRadius);
    }
    const clusterCountId = `layer-${layerId}-cluster-count`;
    if (map.getLayer(clusterCountId)) {
      map.setLayoutProperty(clusterCountId, 'text-size', otherParkingClusterTextSize);
    }
  }

  if (map.getLayer('layer-city-landmarks-dot')) {
    map.setPaintProperty('layer-city-landmarks-dot', 'circle-radius', getLandmarkDotRadius(isMobile));
  }
  if (map.getLayer('layer-city-landmarks-label')) {
    map.setLayoutProperty(
      'layer-city-landmarks-label',
      'text-size',
      getLandmarkLabelSize(isMobile),
    );
  }
  if (map.getLayer('layer-selected-highlight')) {
    map.setPaintProperty(
      'layer-selected-highlight',
      'circle-radius',
      getSelectedHighlightRadius(isMobile),
    );
  }
}
