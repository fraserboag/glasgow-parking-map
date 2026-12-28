/**
 * Pure data registry of Glasgow City Council / GlasgowGIS ArcGIS layer endpoints.
 * Shared by the browser app (`src/config/layers.ts`), the edge proxy (`api/parking-layer.ts`),
 * SSR (`lib/ssrData.mjs`), and snapshot updater (`scripts/update-snapshots.mjs`).
 */

export const ARCGIS_LAYERS = {
  'council-car-parks': {
    id: 'council-car-parks',
    snapshotFile: 'council-car-parks.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0',
    maxRecordCount: 1000,
  },
  'private-car-parks': {
    id: 'private-car-parks',
    snapshotFile: 'city-centre-mscp.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1',
    maxRecordCount: 1000,
  },
  'parking-meters': {
    id: 'parking-meters',
    snapshotFile: 'parking-meters.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0',
    maxRecordCount: 1000,
  },
  'lez-zone': {
    id: 'lez-zone',
    snapshotFile: 'lez-zone.geojson',
    url: 'https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0',
    maxRecordCount: 1000,
  },
  'park-and-ride': {
    id: 'park-and-ride',
    snapshotFile: 'park-and-ride.geojson',
    url: 'https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3',
    maxRecordCount: 2000,
  },
};
