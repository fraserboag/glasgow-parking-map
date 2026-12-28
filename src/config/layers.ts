import { ARCGIS_LAYERS } from '../../lib/arcgisLayers.mjs';
import type { LayerConfig } from '../types/parking';
import { PALETTE } from './palette';

export const GLASGOW_CENTER: [number, number] = [-4.25879, 55.8627];
export const GLASGOW_DEFAULT_ZOOM = 14.1;
export const GLASGOW_MOBILE_CENTER: [number, number] = [-4.25505, 55.86295];
export const GLASGOW_MOBILE_DEFAULT_ZOOM = 13.3;
export const GLASGOW_MIN_ZOOM = 13.5;
export const GLASGOW_MOBILE_MIN_ZOOM = 12;
export const GLASGOW_MAX_ZOOM = 17;
export const MOBILE_VIEWPORT_MEDIA_QUERY = '(max-width: 767px)';

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(MOBILE_VIEWPORT_MEDIA_QUERY).matches;
  }
  return window.innerWidth < 768;
}

export function getDefaultViewport(mobile = isMobileViewport()): {
  center: [number, number];
  zoom: number;
} {
  return mobile
    ? { center: GLASGOW_MOBILE_CENTER, zoom: GLASGOW_MOBILE_DEFAULT_ZOOM }
    : { center: GLASGOW_CENTER, zoom: GLASGOW_DEFAULT_ZOOM };
}
/**
 * Maximum pannable map bounds [[west, south], [east, north]] covering Greater Glasgow
 * with a ~20–25 km buffer around the city centre so users in outer suburbs can still
 * centre the map on their location while preventing unrestricted panning.
 */
export const GLASGOW_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-4.65, 55.68],
  [-3.85, 56.04],
];

export const PARKING_LAYERS: LayerConfig[] = [
  {
    id: 'council-car-parks',
    name: 'Council Car Parks',
    shortName: 'Council Car Parks',
    description: 'Glasgow City Council surface & multi-storey car parks',
    category: 'car-parks',
    url: ARCGIS_LAYERS['council-car-parks'].url,
    fallbackUrl: `/data/fallback/${ARCGIS_LAYERS['council-car-parks'].snapshotFile}`,
    geometryType: 'point',
    color: PALETTE.carPark, // Deep Heritage Navy (traditional car park blue)
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: ARCGIS_LAYERS['council-car-parks'].maxRecordCount,
    sourceLabel: 'Glasgow City Council Open Data',
  },
  {
    id: 'private-car-parks',
    name: 'Private & Other Car Parks',
    shortName: 'Private & Other Car Parks',
    description: 'Private multi-storey car parks (NCP, Q-Park, shopping centres) & NHS',
    category: 'car-parks',
    url: ARCGIS_LAYERS['private-car-parks'].url,
    fallbackUrl: `/data/fallback/${ARCGIS_LAYERS['private-car-parks'].snapshotFile}`,
    geometryType: 'point',
    color: PALETTE.privateCarPark, // Distinct Slate Indigo for Private/Other car parks
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: ARCGIS_LAYERS['private-car-parks'].maxRecordCount,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'parking-meters',
    name: 'Parking Meters',
    shortName: 'Parking Meters',
    description: 'Pay & display machines with their parking zone name',
    category: 'other-parking',
    url: ARCGIS_LAYERS['parking-meters'].url,
    fallbackUrl: `/data/fallback/${ARCGIS_LAYERS['parking-meters'].snapshotFile}`,
    geometryType: 'point',
    color: PALETTE.parkingMeter, // Burnished Ochre
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: ARCGIS_LAYERS['parking-meters'].maxRecordCount,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'disabled-bays',
    name: 'All Blue Badge Parking',
    shortName: 'Blue Badge Bay',
    description: 'Official city centre Blue Badge bays & community-mapped bays across Greater Glasgow',
    category: 'other-parking',
    url: '/api/parking-layer?id=disabled-bays',
    proxyOnly: true,
    fallbackUrl: '/data/fallback/disabled-bays.geojson',
    geometryType: 'point',
    color: PALETTE.disabledBay, // Deep Cerulean
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS & OpenStreetMap',
    licenseLabel: 'OGL v3 / ODbL',
  },
  {
    id: 'ev-chargers',
    name: 'EV Charging Stations',
    shortName: 'EV Charger',
    description: 'Public EV chargers at petrol stations, supermarkets, car parks & on-street bays',
    category: 'other-parking',
    url: '/api/parking-layer?id=ev-chargers',
    proxyOnly: true,
    fallbackUrl: '/data/fallback/ev-chargers.geojson',
    geometryType: 'point',
    color: PALETTE.evRapid, // Botanical Forest
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'Open Charge Map',
    licenseLabel: 'CC BY 4.0',
  },
  {
    id: 'lez-zone',
    name: 'Low Emission Zone (LEZ)',
    shortName: 'LEZ Boundary',
    description: 'Glasgow City Centre Low Emission Zone enforcement boundary',
    category: 'misc',
    url: ARCGIS_LAYERS['lez-zone'].url,
    fallbackUrl: `/data/fallback/${ARCGIS_LAYERS['lez-zone'].snapshotFile}`,
    geometryType: 'polygon',
    color: PALETTE.lezFill, // Terracotta Crimson
    strokeColor: PALETTE.lezStroke,
    defaultVisible: false,
    maxRecordCount: ARCGIS_LAYERS['lez-zone'].maxRecordCount,
    sourceLabel: 'Glasgow City Council Open Data',
  },
  {
    id: 'park-and-ride',
    name: 'Park & Ride',
    shortName: 'Park & Ride',
    description: 'Current rail and subway Park & Ride facilities across Glasgow',
    category: 'car-parks',
    url: ARCGIS_LAYERS['park-and-ride'].url,
    fallbackUrl: `/data/fallback/${ARCGIS_LAYERS['park-and-ride'].snapshotFile}`,
    geometryType: 'point',
    color: PALETTE.parkAndRide, // Deep Plum
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: ARCGIS_LAYERS['park-and-ride'].maxRecordCount,
    sourceLabel: 'GlasgowGIS Transport Strategy',
  },
];

export const LAYER_BY_ID: Record<string, LayerConfig> = Object.fromEntries(
  PARKING_LAYERS.map((layer) => [layer.id, layer]),
);

export const CATEGORY_LABELS: Record<LayerConfig['category'], string> = {
  'car-parks': 'Car Parks',
  'other-parking': 'Other Parking',
  misc: 'Misc',
};
