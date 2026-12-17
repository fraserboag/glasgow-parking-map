export type LayerId =
  | 'council-car-parks'
  | 'city-centre-mscp'
  | 'parking-meters'
  | 'on-street-bays'
  | 'park-and-ride'
  | 'lez-zone'
  | 'ev-chargers'
  | 'city-centre-on-street-all';

export type QuickFilterId = 'all' | 'multi-storey' | 'disabled' | 'ev' | 'council' | 'outside-lez';

export type LayerCategory = 'car-parks' | 'on-street' | 'zones' | 'ev-transit';

export type LayerGeometryType = 'point' | 'line' | 'polygon';

export interface LayerConfig {
  id: LayerId;
  name: string;
  shortName: string;
  description: string;
  category: LayerCategory;
  url: string;
  /** Optional ArcGIS SQL WHERE clause (defaults to '1=1') */
  whereClause?: string;
  /** Optional local static GeoJSON snapshot used automatically if the live council server fails */
  fallbackUrl?: string;
  geometryType: LayerGeometryType;
  color: string;
  strokeColor?: string;
  defaultVisible: boolean;
  maxRecordCount: number;
  sourceLabel: string;
  v2LiveEnabled?: boolean;
}

export type LayerStatus = 'idle' | 'loading' | 'loaded' | 'error';

export interface LayerLoadState {
  status: LayerStatus;
  featureCount: number;
  error?: string;
  lastFetched?: string;
  /** True when the layer was served from its bundled static fallback snapshot */
  isFallback?: boolean;
}

/**
 * Version 2 live car park availability model.
 * Populated by `src/services/liveAvailabilityProvider.ts` when
 * `VITE_ENABLE_LIVE_AVAILABILITY=true` and the DATEX II proxy is active.
 */
export interface LiveAvailability {
  spacesAvailable: number | null;
  totalCapacity: number | null;
  occupancyPercent?: number | null;
  status: 'available' | 'nearly_full' | 'full' | 'closed' | 'unknown';
  lastUpdated: string; // ISO timestamp
  source: string;
}

export interface BaseParkingFeature {
  id: string;
  layerId: LayerId;
  name: string;
  coordinates: [number, number] | null; // [lng, lat]
}

export interface CarPark extends BaseParkingFeature {
  kind: 'car_park';
  address: string | null;
  postcode: string | null;
  operator: string | null;
  ownership: 'Council' | 'Private' | 'Unknown';
  controlType: string | null;
  nearbyLandmarks: string | null;
  totalCapacity: number | null;
  disabledSpaces: number | null;
  evSpaces: number | null;
  infoUrl: string | null;
  /** Normalized name key used to match V2 DATEX II occupancy feeds */
  normalizedMatchKey: string;
  /** Optional V2 live availability data (undefined in V1 static mode) */
  liveStatus?: LiveAvailability;
}

export interface ParkingMeter extends BaseParkingFeature {
  kind: 'parking_meter';
  street: string | null;
  location: string | null;
  sideOfStreet: string | null;
  zone: string | null;
  machineNumber: string | null;
  model: string | null;
}

export interface ParkingZone extends BaseParkingFeature {
  kind: 'parking_zone';
  zoneType: string;
  areaSqKm: number | null;
  description: string;
  infoUrl: string | null;
}

export interface ParkingBay extends BaseParkingFeature {
  kind: 'parking_bay';
  street: string | null;
  bayType: string;
  spaces: number | null;
  area: string | null;
  isDisabled: boolean;
}

export interface ParkAndRideSite extends BaseParkingFeature {
  kind: 'park_and_ride';
  status: string;
}

export interface EvCharger extends BaseParkingFeature {
  kind: 'ev_charger';
  postcode: string | null;
  siteType: string | null;
  chargers7kW: number;
  chargers22kW: number;
  chargers50kW: number;
  inScope: boolean;
  connectivity: string | null;
}

export type ParkingFeature =
  | CarPark
  | ParkingMeter
  | ParkingZone
  | ParkingBay
  | ParkAndRideSite
  | EvCharger;

export interface GeocodeResult {
  id: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
  type: string;
}
