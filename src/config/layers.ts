import type { LayerConfig } from '../types/parking';

export const GLASGOW_CENTER: [number, number] = [-4.2518, 55.8642];
export const GLASGOW_DEFAULT_ZOOM = 13;

export const PARKING_LAYERS: LayerConfig[] = [
  {
    id: 'council-car-parks',
    name: 'Council Car Parks',
    shortName: 'Council Car Parks',
    description: 'Glasgow City Council pay & display and barrier-controlled car parks',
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
    id: 'city-centre-mscp',
    name: 'City Centre Multi-Storey Car Parks',
    shortName: 'Multi-Storey',
    description: 'City centre multi-storey car parks with total, disabled & EV bay counts',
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
    description: '921 pay & display machines (clustered) with their parking zone name',
    category: 'on-street',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    geometryType: 'point',
    color: '#d97706', // Amber 600
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'on-street-bays',
    name: 'City Centre On-Street Bays',
    shortName: 'On-Street Bays',
    description: 'Marked central core on-street bays including Blue Badge disabled bays',
    category: 'on-street',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/PfZ_On_Street_Parking/FeatureServer/1',
    geometryType: 'line',
    color: '#0284c7', // Sky 600
    strokeColor: '#0369a1',
    defaultVisible: true,
    maxRecordCount: 2000,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'city-centre-on-street-all',
    name: 'All City Centre On-Street Spaces',
    shortName: 'All On-Street',
    description: 'Full city centre inventory of 3,273 spaces (clustered & paginated)',
    category: 'on-street',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2',
    geometryType: 'point',
    color: '#7c3aed', // Violet 600
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS',
  },
  {
    id: 'lez-zone',
    name: 'Low Emission Zone (LEZ)',
    shortName: 'LEZ Boundary',
    description: 'Glasgow City Centre Low Emission Zone enforcement boundary',
    category: 'zones',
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
    id: 'park-and-ride',
    name: 'Park & Ride Sites',
    shortName: 'Park & Ride',
    description: 'Current rail and subway Park & Ride facilities across Glasgow',
    category: 'ev-transit',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    geometryType: 'point',
    color: '#0f766e', // Teal 700
    strokeColor: '#ffffff',
    defaultVisible: true,
    maxRecordCount: 2000,
    sourceLabel: 'GlasgowGIS Transport Strategy',
  },
  {
    id: 'ev-chargers',
    name: 'Planned EV Charging Network (EVCI)',
    shortName: 'Planned EVCI',
    description: '689 planned Glasgow EVCI locations (clustered)',
    category: 'ev-transit',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Proposed_EVCI_Locations/FeatureServer/0',
    geometryType: 'point',
    color: '#65a30d', // Lime 600
    strokeColor: '#ffffff',
    defaultVisible: false,
    maxRecordCount: 1000,
    sourceLabel: 'GlasgowGIS EVCI',
  },
];

export const LAYER_BY_ID: Record<string, LayerConfig> = Object.fromEntries(
  PARKING_LAYERS.map((layer) => [layer.id, layer]),
);

export const CATEGORY_LABELS: Record<LayerConfig['category'], string> = {
  'car-parks': 'Car Parks',
  'on-street': 'On-Street & Meters',
  zones: 'Zones & Restrictions',
  'ev-transit': 'EV & Park & Ride',
};
