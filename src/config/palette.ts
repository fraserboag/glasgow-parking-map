/**
 * Centralized Google Material / pastel-modern colour palette for Glasgow Parking Map.
 *
 * Balances lively, contemporary Material hues and soft pastel tones with strong
 * legibility and category differentiation over Carto Voyager's warm basemap.
 */
export const PALETTE = {
  /** Traditional deep blue (Material Cobalt) for Council car parks */
  carPark: '#1E50B5',
  /** Distinct deep slate-indigo for Private & Other multi-storey car parks */
  privateCarPark: '#3B4A6B',
  /** Hover shade for primary Material Cobalt controls */
  brandHover: '#174099',
  /** Soft Material Iris / Violet for rail & subway Park & Ride facilities */
  parkAndRide: '#7E57C2',
  /** Sunny Warm Marigold for on-street pay & display parking meters */
  parkingMeter: '#F29C38',
  /** Deep warm ink for high-contrast text on pastel/marigold surfaces */
  parkingMeterInk: '#451A03',
  /** Bright Material Cerulean for Blue Badge accessible bays */
  disabledBay: '#1987BD',
  /** Fresh Material Teal -> Jade -> Pastel Mint ramp for EV charging speed tiers */
  evUltraRapid: '#0D7A67',
  evRapid: '#1BA37E',
  evFastSlow: '#72DBB5',
  /** Deep emerald ink for crisp contrast on Pastel Mint EV dots & clusters */
  evLightInk: '#064E3B',
  evOffline: '#94A3B8',
  evOfflineInk: '#1E293B',
  /** Expressive Material Coral-Rose for the Low Emission Zone boundary */
  lezFill: '#E05363',
  lezStroke: '#D64556',
  /** Reference landmark dots & labels */
  landmarkDot: '#334155',
  landmarkLabel: '#1E293B',
  /** Map pins for geocoded search & user geolocation */
  searchPin: '#E05363',
  userLocation: '#1987BD',
} as const;
