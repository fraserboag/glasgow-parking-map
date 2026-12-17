export type LayerId =
  | 'council-car-parks'
  | 'private-car-parks'
  | 'parking-meters'
  | 'park-and-ride'
  | 'ev-chargers'
  | 'disabled-bays'
  | 'lez-zone'
  | 'city-centre-on-street-all';

export type LayerCategory = 'car-parks' | 'on-street' | 'other';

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
  /** When true, live fetches only go through `/api/parking-layer` (never direct client-side ArcGIS) */
  proxyOnly?: boolean;
  /** Optional local static GeoJSON snapshot used automatically if the live server fails */
  fallbackUrl?: string;
  geometryType: LayerGeometryType;
  color: string;
  strokeColor?: string;
  defaultVisible: boolean;
  maxRecordCount: number;
  sourceLabel: string;
  /** Licence string shown in feature attribution (defaults to 'OGL v3') */
  licenseLabel?: string;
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
  ownership: 'Council' | 'Private' | 'Public' | 'Unknown';
  controlType: string | null;
  nearbyLandmarks: string | null;
  totalCapacity: number | null;
  disabledSpaces: number | null;
  evSpaces: number | null;
  infoUrl: string | null;
  /** Normalized name key used for car park deduplication and lookup */
  normalizedMatchKey: string;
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
  access?: string | null;
  surface?: string | null;
  fee?: string | null;
  maxStay?: string | null;
  operator?: string | null;
  infoUrl?: string | null;
  isCommunityMapped?: boolean;
}

export interface ParkAndRideSite extends BaseParkingFeature {
  kind: 'park_and_ride';
  status: string;
}

export type EvPowerTier = 'ultra-rapid' | 'rapid' | 'fast' | 'slow' | 'unknown';

export interface EvConnector {
  type: string;
  powerKw: number | null;
  quantity: number | null;
  currentType: string | null;
}

export interface EvChargerSite extends BaseParkingFeature {
  kind: 'ev_charger';
  ocmId: number | null;
  address: string | null;
  postcode: string | null;
  operator: string | null;
  usageType: string | null;
  usageCost: string | null;
  status: string | null;
  isOperational: boolean;
  numberOfPoints: number | null;
  maxPowerKw: number | null;
  powerTier: EvPowerTier;
  connectors: EvConnector[];
  connectorsSummary: string | null;
  accessComments: string | null;
  infoUrl: string | null;
  operatorUrl: string | null;
  lastVerified: string | null;
}

export type ParkingFeature =
  | CarPark
  | ParkingMeter
  | ParkingZone
  | ParkingBay
  | ParkAndRideSite
  | EvChargerSite;

export interface GeocodeResult {
  id: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
  type: string;
}
