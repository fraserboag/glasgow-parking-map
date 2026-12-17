import type { LayerConfig } from '../types/parking';

export const GLASGOW_CENTER: [number, number] = [-4.2518, 55.8642];
export const GLASGOW_DEFAULT_ZOOM = 13;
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
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0',
    fallbackUrl: '/data/fallback/council-car-parks.geojson',
    geometryType: 'point',
    color: '#1d4ed8', // Blue 700
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 1000,
    sourceLabel: 'Glasgow City Council Open Data',
    v2LiveEnabled: true,
  },
  {
    id: 'private-car-parks',
    name: 'Private & Other Car Parks',
    shortName: 'Private & Other',
    description: 'Private multi-storey car parks (NCP, Q-Park, shopping centres) & NHS',
    category: 'car-parks',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    fallbackUrl: '/data/fallback/city-centre-mscp.geojson',
    geometryType: 'point',
    color: '#4338ca', // Indigo 700
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS',
    v2LiveEnabled: true,
  },
  {
    id: 'parking-meters',
    name: 'Parking Meters',
    shortName: 'Parking Meters',
    description: 'Pay & display machines with their parking zone name',
    category: 'on-street',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    fallbackUrl: '/data/fallback/parking-meters.geojson',
    geometryType: 'point',
    color: '#d97706', // Amber 600
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'city-centre-on-street-all',
    name: 'City Centre On-Street Spaces',
    shortName: 'On-Street Spaces',
    description: 'Full city centre inventory of on-street parking spaces',
    category: 'on-street',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2',
    fallbackUrl: '/data/fallback/city-centre-on-street-all.geojson',
    geometryType: 'point',
    color: '#7c3aed', // Violet 600
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'disabled-bays',
    name: 'Blue Badge Bays',
    shortName: 'Blue Badge Bay',
    description: 'Official city centre Blue Badge bays & community-mapped bays across Greater Glasgow',
    category: 'on-street',
    url: '/api/parking-layer?id=disabled-bays',
    proxyOnly: true,
    fallbackUrl: '/data/fallback/disabled-bays.geojson',
    geometryType: 'point',
    color: '#0284c7', // Sky 600
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS & OpenStreetMap',
    licenseLabel: 'OGL v3 / ODbL',
  },
  {
    id: 'lez-zone',
    name: 'Low Emission Zone (LEZ)',
    shortName: 'LEZ Boundary',
    description: 'Glasgow City Centre Low Emission Zone enforcement boundary',
    category: 'other',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0',
    fallbackUrl: '/data/fallback/lez-zone.geojson',
    geometryType: 'polygon',
    color: '#dc2626', // Red 600
    strokeColor: '#b91c1c',
    defaultVisible: true,
    maxRecordCount: 1000,
    sourceLabel: 'Glasgow City Council Open Data',
  },
  {
    id: 'ev-chargers',
    name: 'EV Charging Stations',
    shortName: 'EV Charger',
    description: 'Public EV chargers at petrol stations, supermarkets, car parks & on-street bays',
    category: 'other',
    url: '/api/parking-layer?id=ev-chargers',
    proxyOnly: true,
    fallbackUrl: '/data/fallback/ev-chargers.geojson',
    geometryType: 'point',
    color: '#16a34a', // Green 600
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'Open Charge Map',
    licenseLabel: 'CC BY 4.0',
  },
  {
    id: 'park-and-ride',
    name: 'Park & Ride Sites',
    shortName: 'Park & Ride',
    description: 'Current rail and subway Park & Ride facilities across Glasgow',
    category: 'other',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    fallbackUrl: '/data/fallback/park-and-ride.geojson',
    geometryType: 'point',
    color: '#be185d', // Pink 700
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 2000,
    sourceLabel: 'GlasgowGIS Transport Strategy',
  },
];

export const LAYER_BY_ID: Record<string, LayerConfig> = Object.fromEntries(
  PARKING_LAYERS.map((layer) => [layer.id, layer]),
);

export const CATEGORY_LABELS: Record<LayerConfig['category'], string> = {
  'car-parks': 'Car Parks',
  'on-street': 'On-Street & Meters',
  other: 'Other',
};
