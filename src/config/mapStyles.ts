import type maplibregl from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import {
  CARTO_VOYAGER_STYLE,
  applyRoadFocusedBasemapStyle,
  transformRoadFocusedStyle,
} from './basemapStyle';
import { GLASGOW_LANDMARKS_GEOJSON } from './landmarks';
import { GLASGOW_MAX_ZOOM, GLASGOW_MIN_ZOOM, GLASGOW_MOBILE_MIN_ZOOM } from './layers';
import {
  createBlueBadgePinImageData,
  createEvPinImageData,
  createParkAndRidePinImageData,
  createParkingMeterPinImageData,
  createParkingPinImageData,
} from './mapIcons';
import { PALETTE } from './palette';
import type { LayerId } from '../types/parking';

export { CARTO_VOYAGER_STYLE, applyRoadFocusedBasemapStyle, transformRoadFocusedStyle };

export const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

const OTHER_PARKING_LAYER_IDS = ['parking-meters', 'disabled-bays', 'ev-chargers'];

const OTHER_PARKING_DOT_RADIUS: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  10, 2.2, 12, 3, 13.5, 4.25, 15, 6, 17, 8,
];

const OTHER_PARKING_DOT_STROKE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 0, 14, 1, 16, 1.5,
];

const OTHER_PARKING_DOT_OPACITY = 0.94;
const OTHER_PARKING_DOT_STROKE_COLOR = '#ffffff';
const OTHER_PARKING_DOT_STROKE_OPACITY = 0.96;
const OTHER_PARKING_ICON_MINZOOM = 15;

const OTHER_PARKING_PIN_SIZE: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  15, 0.54, 17, 0.72,
];

const OTHER_PARKING_CLUSTER_OPTIONS = {
  cluster: true,
  clusterMaxZoom: 14,
  clusterRadius: 32,
  clusterMinPoints: 2,
} as const;

const UNCLUSTERED_POINT_FILTER: maplibregl.ExpressionSpecification = ['!', ['has', 'point_count']];
const CLUSTER_POINT_FILTER: maplibregl.ExpressionSpecification = ['has', 'point_count'];

const OTHER_PARKING_CLUSTER_CIRCLE_RADIUS: maplibregl.ExpressionSpecification = [
  'step', ['get', 'point_count'], 9, 10, 10, 50, 11,
];

const OTHER_PARKING_CLUSTER_TEXT_SIZE: maplibregl.ExpressionSpecification = [
  'step', ['get', 'point_count'], 11, 100, 10,
];

const CAR_PARK_ICON_SIZE: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  GLASGOW_MOBILE_MIN_ZOOM, 0.82,
  GLASGOW_MIN_ZOOM, 0.86,
  GLASGOW_MAX_ZOOM, 1.28,
];

const LANDMARK_DOT_RADIUS: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  11, 3.25, 15, 5,
];

const LANDMARK_LABEL_SIZE: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  11, 10.5, 15, 12.5,
];

/**
 * Default semibold/bold font stack hosted by Carto Voyager's glyph endpoint.
 * Carto serves pre-rendered static PBF directories keyed by exact font-stack strings,
 * so custom symbol layers must use a font stack present in the active basemap style.
 */
export const CARTO_VOYAGER_SEMIBOLD_FONT_STACK: string[] = [
  'Montserrat SemiBold',
  'Open Sans Bold',
  'Noto Sans Regular',
  'Noto Sans CJK JP Regular',
];

/**
 * Resolves a valid `text-font` stack from the loaded basemap style so custom symbol
 * layers never request missing glyph PBF ranges if the basemap updates its font stacks.
 * Prefers a non-italic semibold/bold stack, then any non-italic stack, then the first
 * stack present, falling back to `CARTO_VOYAGER_SEMIBOLD_FONT_STACK`.
 */
export function resolveBasemapLabelFontStack(
  layers: ReadonlyArray<{ type: string; layout?: Record<string, unknown> }> | undefined,
): string[] {
  if (!layers) return [...CARTO_VOYAGER_SEMIBOLD_FONT_STACK];

  const stacks: string[][] = [];
  for (const layer of layers) {
    if (layer.type !== 'symbol') continue;
    const raw = layer.layout?.['text-font'];
    if (
      Array.isArray(raw) &&
      raw.length > 0 &&
      raw.every((entry): entry is string => typeof entry === 'string')
    ) {
      stacks.push(raw);
    }
  }

  const isItalic = (stack: string[]) => stack.some((font) => /italic/i.test(font));
  const isBoldOrSemibold = (stack: string[]) =>
    stack.some((font) => /(semibold|bold)/i.test(font));

  const preferred =
    stacks.find((stack) => !isItalic(stack) && isBoldOrSemibold(stack)) ??
    stacks.find((stack) => !isItalic(stack)) ??
    stacks[0];

  return preferred ? [...preferred] : [...CARTO_VOYAGER_SEMIBOLD_FONT_STACK];
}

const SELECTED_HIGHLIGHT_RADIUS: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 6.5, 16],
  13.5, ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 7.8, 16.6],
  15, ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 9.5, 19],
  17, ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 12, 22.2],
];

/**
 * Authoritative mapping from logical parking LayerId to its MapLibre style layer IDs.
 * Keeps visibility/filter syncing in `ParkingMap.tsx` explicitly coupled to registered layers.
 */
export const MAP_SUBLAYER_IDS_BY_LAYER: Record<LayerId, readonly string[]> = {
  'council-car-parks': ['layer-council-car-parks-pin'],
  'private-car-parks': ['layer-private-car-parks-pin'],
  'park-and-ride': ['layer-park-and-ride-pin'],
  'parking-meters': [
    'layer-parking-meters-circle',
    'layer-parking-meters-label',
    'layer-parking-meters-cluster',
    'layer-parking-meters-cluster-count',
  ],
  'disabled-bays': [
    'layer-disabled-bays-circle',
    'layer-disabled-bays-label',
    'layer-disabled-bays-cluster',
    'layer-disabled-bays-cluster-count',
  ],
  'ev-chargers': [
    'layer-ev-chargers-circle',
    'layer-ev-chargers-label',
    'layer-ev-chargers-cluster',
    'layer-ev-chargers-cluster-count',
  ],
  'lez-zone': ['layer-lez-zone-fill', 'layer-lez-zone-outline'],
};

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
  { mapLayerId: 'layer-parking-meters-label', layerId: 'parking-meters' },
  { mapLayerId: 'layer-parking-meters-circle', layerId: 'parking-meters' },
  {
    mapLayerId: 'layer-parking-meters-cluster',
    layerId: 'parking-meters',
    clusterSourceId: 'src-parking-meters',
  },
  { mapLayerId: 'layer-lez-zone-fill', layerId: 'lez-zone' },
];

export const LANDMARK_INTERACTIVE_MAP_LAYERS = [
  'layer-city-landmarks-dot',
  'layer-city-landmarks-label',
] as const;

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
      'text-size': OTHER_PARKING_CLUSTER_TEXT_SIZE,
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

  // 2. Parking Meters
  const parkingMeterPin = createParkingMeterPinImageData();
  if (parkingMeterPin && !map.hasImage('parking-meter-icon')) {
    map.addImage('parking-meter-icon', parkingMeterPin, { pixelRatio: 3 });
  }

  map.addSource('src-parking-meters', {
    type: 'geojson',
    data: EMPTY_FC,
    ...OTHER_PARKING_CLUSTER_OPTIONS,
  });
  map.addLayer({
    id: 'layer-parking-meters-circle',
    type: 'circle',
    source: 'src-parking-meters',
    maxzoom: OTHER_PARKING_ICON_MINZOOM,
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
  if (map.hasImage('parking-meter-icon')) {
    map.addLayer({
      id: 'layer-parking-meters-label',
      type: 'symbol',
      source: 'src-parking-meters',
      minzoom: OTHER_PARKING_ICON_MINZOOM,
      filter: UNCLUSTERED_POINT_FILTER,
      layout: {
        'icon-image': 'parking-meter-icon',
        'icon-size': OTHER_PARKING_PIN_SIZE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
  addOtherParkingClusterLayers(
    map,
    'parking-meters',
    'src-parking-meters',
    PALETTE.parkingMeter,
    PALETTE.parkingMeterInk,
  );

  // 3. Park & Ride Sites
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

  // 4. Public EV Charging Stations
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
          'ultra-rapid', PALETTE.evUltraRapid,
          'rapid', PALETTE.evRapid,
          PALETTE.evFastSlow,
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
            'ultra-rapid', 'ev-pin-ultra-rapid',
            'rapid', 'ev-pin-rapid',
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
      'match', ['get', 'maxTier'],
      3, PALETTE.evUltraRapid,
      2, PALETTE.evRapid,
      1, PALETTE.evFastSlow,
      PALETTE.evOffline,
    ],
    [
      'match', ['get', 'maxTier'],
      1, PALETTE.evLightInk,
      0, PALETTE.evOfflineInk,
      '#ffffff',
    ],
  );

  // 5. Blue Badge Bays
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

  // 6. Private & Other Car Parks (distinct slate-indigo pin)
  const privateCarParkPin = createParkingPinImageData(PALETTE.privateCarPark);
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

  // 7. Council Car Parks (traditional deep heritage blue pin)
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

  // 8. Reference Glasgow Landmarks (rendered on top for crisp legibility; parking pins retain tap priority)
  const initialLandmarkVisibility = showLandmarks ? 'visible' : 'none';
  const labelFontStack = resolveBasemapLabelFontStack(map.getStyle()?.layers);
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
      'circle-radius': LANDMARK_DOT_RADIUS,
      'circle-color': PALETTE.landmarkDot,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.5,
    },
  });
  map.addLayer({
    id: 'layer-city-landmarks-label',
    type: 'symbol',
    source: 'src-city-landmarks',
    layout: {
      visibility: initialLandmarkVisibility,
      'text-field': ['get', 'name'],
      'text-font': labelFontStack,
      'text-size': LANDMARK_LABEL_SIZE,
      'text-offset': [0, 1.15],
      'text-anchor': 'top',
      'symbol-sort-key': ['get', 'priority'],
    },
    paint: {
      'text-color': PALETTE.landmarkLabel,
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.6,
    },
  });

  // Selected feature highlight ring
  map.addSource('src-selected-highlight', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'layer-selected-highlight',
    type: 'circle',
    source: 'src-selected-highlight',
    paint: {
      'circle-radius': SELECTED_HIGHLIGHT_RADIUS,
      'circle-color': [
        'match', ['get', 'layerId'],
        'park-and-ride', 'rgba(126, 87, 194, 0.18)',
        'parking-meters', 'rgba(242, 156, 56, 0.22)',
        'disabled-bays', 'rgba(25, 135, 189, 0.18)',
        'ev-chargers', 'rgba(27, 163, 126, 0.18)',
        'private-car-parks', 'rgba(59, 74, 107, 0.18)',
        'rgba(30, 80, 181, 0.16)',
      ],
      'circle-stroke-color': [
        'match', ['get', 'layerId'],
        'park-and-ride', PALETTE.parkAndRide,
        'parking-meters', PALETTE.parkingMeter,
        'disabled-bays', PALETTE.disabledBay,
        'ev-chargers', PALETTE.evRapid,
        'private-car-parks', PALETTE.privateCarPark,
        PALETTE.carPark,
      ],
      'circle-stroke-width': ['match', ['get', 'layerId'], OTHER_PARKING_LAYER_IDS, 2, 2.5],
    },
  });
}
