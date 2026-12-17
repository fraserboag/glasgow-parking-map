# Glasgow Interactive Parking Map — Data Sources & API Discovery

> **Discovery Date:** December 2026  
> **ArcGIS Org:** Glasgow City Council (`GlasgowGIS`, Org ID: `Ne8d9gKn5SJ3eAaw`)  
> **Licence:** Public Sector Information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)

---

## 1. Legacy Web AppBuilder Audit

- **Deprecated Web AppBuilder Item:** `c7573c30724645c7861698125682b78a` (`Parking`)
- **Underlying Web Map Item:** `f3dc5a7226e44e8a892aa749782527b4` (`Public City Parking Car Parks, Parking Meters and Parking Zones`)

### Why the Legacy Map Broke
Every operational layer in the legacy Web Map points to an `utility.arcgis.com/usrsvcs/servers/...` stored-credential proxy URL. All 5 endpoints currently return **HTTP 500** with ArcGIS error code `CONT_0044` (`Error invoking service — Error generating token`):

| Legacy Layer Title | Broken Proxy URL | Status |
|---|---|---|
| Glasgow (City Boundary) | `https://utility.arcgis.com/usrsvcs/servers/4c3221b423374023a3d5149c69e1abf1/rest/services/AGOL/Pub_City_Boundary/MapServer` | Dead (`500 CONT_0044`) |
| City Parking Zones | `https://utility.arcgis.com/usrsvcs/servers/1724995637c24e5d8eeee5118a886db4/rest/services/AGOL/FeatureAccess_Car_Parks_and_Zones/FeatureServer/2` | Dead (`500 CONT_0044`) |
| City Parking Car Park Locations | `https://utility.arcgis.com/usrsvcs/servers/1724995637c24e5d8eeee5118a886db4/rest/services/AGOL/FeatureAccess_Car_Parks_and_Zones/FeatureServer/1` | Dead (`500 CONT_0044`) |
| Motorcycle Parking Bays | `https://utility.arcgis.com/usrsvcs/servers/1724995637c24e5d8eeee5118a886db4/rest/services/AGOL/FeatureAccess_Car_Parks_and_Zones/FeatureServer/0` | Dead (`500 CONT_0044`) |
| ParkingMeterLocations | `https://utility.arcgis.com/usrsvcs/servers/21644b2cf5254575aabc510f9ceb7531/rest/services/AGOL/ParkingMeterLocations/FeatureServer/0` | Dead (`500 CONT_0044`) |

### Other Checked Fallbacks (Not Usable)
- `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/TEST1806/FeatureServer/0` (`CITY_PARKING_ZONES`): Returns HTTP 200 and valid schema, but currently contains **0 features** (empty test layer).
- `https://data.glasgow.gov.uk/api/download/v1/items/ea63fcac577e4cefb6e632cd8d84365b/csv?layers=0`: Returns HTTP 400 (`ea63fcac577e4cefb6e632cd8d84365b` resolves to `OPEN_DATA/Public_Buildings`, not Car Parks).
- **Motorcycle Parking Bays** & **CPZ/RPZ Polygon Boundaries**: No live public hosted replacement currently exists in `GlasgowGIS` outside the expired `utility.arcgis.com` proxies. Parking Zone names *are* preserved on every Parking Meter (`ZONE` attribute), which we surface in the UI and use for zone-based inspection/filtering.

---

## 2. Verified Live Public Endpoints (Used in Version 1)

All endpoints below were verified to return **HTTP 200**, valid **GeoJSON** (`f=geojson`), and permissive **CORS** headers for direct browser fetching.

### 1. Council Car Parks (`council-car-parks`)
- **URL:** `https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Car_Parks/MapServer/0`
- **Geometry:** `Point`
- **Feature Count:** 18 (single request)
- **Default Visibility:** On
- **V2 Live Availability Target:** Yes (official Glasgow City Council Pay & Display and Barrier Control car parks)
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID_1` | ID | Unique feature ID |
| `NAME` | Car Park Name | e.g., `Cadogan Square`, `Cambridge Street`, `Concert Square` |
| `LOCATION` | Street / Location | Primary street location |
| `WHATS_LOCA` | Nearby Landmarks | Nearby venues/areas |
| `TYPE` / `WORKTEXT` | Control Type | `Pay and Display` or `Barrier Control` |
| `HYPERLINK` | Council Info Page | Official `glasgow.gov.uk` tariff/info link |

### 2. City Centre Multi-Storey Car Parks (`city-centre-mscp`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/1`
- **Geometry:** `Point`
- **Feature Count:** 23 (`maxRecordCount: 1000`, single request)
- **Default Visibility:** On
- **V2 Live Availability Target:** Yes (includes both Council & major private multi-storey car parks)
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` / `Id` | ID | Unique feature ID |
| `Name` | Car Park Name | e.g., `Buchanan Galleries`, `St Enoch Shopping Centre` |
| `Operator` | Operator | Operating organisation |
| `Address` | Address | Street address |
| `Postcode` | Postcode | UK postcode |
| `Ownership` | Ownership | `Private` or `Council` |
| `Total` | Total Spaces | Total capacity |
| `Disabled` | Disabled Bays | Blue Badge spaces |
| `EV_spaces` | EV Charging Bays | Number of EV spaces |

### 3. Parking Meters (`parking-meters`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/ParkingMeters/FeatureServer/0`
- **Geometry:** `Point`
- **Feature Count:** 921 (`maxRecordCount: 1000`, single request)
- **Default Visibility:** On
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` | ID | Unique feature ID |
| `STREET` | Street | Street name |
| `LOCATION` | Exact Location | e.g., `@ 282 Kilmarnock Road Glasgow G43 2XS` |
| `SIDEOFSTREET` | Side of Street | Compass side (`North`, `South`, `East`, `West`) |
| `ZONE` | Parking Zone | Controlled/Restricted Parking Zone name |
| `MACHINENUMBER` | Machine Number | Pay & Display machine ID |
| `MODEL` | Meter Model | e.g., `Stelio` |

### 4. Low Emission Zone (`lez-zone`)
- **URL:** `https://www.mapping.glasgow.gov.uk/arcgis_web/rest/services/OPEN_DATA/Low_Emission_Zone/MapServer/0`
- **Geometry:** `MultiPolygon`
- **Feature Count:** 1
- **Default Visibility:** On
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` | ID | Boundary ID |
| `SHAPE.AREA` | Area | Converted to km² in UI |

### 5. Park & Ride Sites (`park-and-ride`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Park_and_Ride/FeatureServer/3`
- **Geometry:** `Point`
- **Feature Count:** 10 (`maxRecordCount: 2000`, single request)
- **Default Visibility:** On
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `FID` | ID | Unique ID |
| `Location` | Site Name | e.g., `Easterhouse Park and Ride` |
| `Status` | Status | `Current` |

### 6. City Centre On-Street Parking Bays (`on-street-bays`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/PfZ_On_Street_Parking/FeatureServer/1`
- **Geometry:** `LineString`
- **Feature Count:** 61 (`maxRecordCount: 2000`, single request)
- **Default Visibility:** On
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` | ID | Unique ID |
| `Street` | Street | Street name |
| `Type` | Bay Type | `Disabled On Street`, `On Street Parking`, etc. |
| `Spaces` | Number of Spaces | Bay capacity |
| `Location` | Area | e.g., `Central Core` |

### 7. EV Charging Locations — Planned EVCI Network (`ev-chargers`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Proposed_EVCI_Locations/FeatureServer/0`
- **Geometry:** `Point`
- **Feature Count:** 689 (`maxRecordCount: 1000`, single request)
- **Default Visibility:** Off (user-toggleable)
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` | ID | Unique ID |
| `Name` | Site Name | Community hall, car park, or street location |
| `Postcode` | Postcode | UK postcode |
| `Type` / `Location` | Site Type | e.g., `Car-Park`, `On-Street` |
| `No_7` | 7 kW Chargers | Standard charging bays |
| `No_22` | 22 kW Chargers | Fast charging bays |
| `No_50` | 50 kW Rapid Chargers | Rapid charging bays |
| `In_Scope` | Programme Status | Whether site is currently in scope |

### 8. City Centre On-Street Spaces — Full Inventory (`city-centre-on-street-all`)
- **URL:** `https://services2.arcgis.com/Ne8d9gKn5SJ3eAaw/arcgis/rest/services/Parking_spaces_city_centre/FeatureServer/2`
- **Geometry:** `Point`
- **Feature Count:** 3,273 (`maxRecordCount: 1000` → **requires ArcGIS `resultOffset` pagination across 4 pages**)
- **Default Visibility:** Off (lazy-loaded on toggle to keep initial load fast)
- **Field Mapping:**

| Raw ArcGIS Field | Friendly Label | Notes |
|---|---|---|
| `OBJECTID` | ID | Unique ID |
| `type` | Space Type | `regular`, etc. |
| `disabled` | Disabled Bay | `"1"` / `"0"` |
| `total` | Spaces | Space count at location |

---

## 3. Pagination, Caching & Static Fallback Strategy

- **Pagination:** `src/services/arcgisProvider.ts` queries ArcGIS endpoints with `resultOffset` and `resultRecordCount` in a loop whenever `properties.exceededTransferLimit` (or feature count matching `maxRecordCount`) indicates additional pages, capping safely to prevent runaway loops.
- **Session Caching:** Fetched GeoJSON collections are cached in memory and `sessionStorage` with a 30-minute TTL so toggling layers or reloading during a session is instantaneous.
- **Static Fallback Snapshots:** Three core layers (`council-car-parks`, `city-centre-mscp`, `lez-zone`) include bundled GeoJSON snapshots under `public/data/fallback/`. If a live council ArcGIS endpoint times out (>12s) or returns an error, the provider serves the local snapshot automatically and surfaces a subtle `Snapshot · Retry` badge in the sidebar.
- **Independent Loading:** Every layer is fetched independently so a timeout or outage on one council server never blocks the remaining layers.

---

## 4. Version 2 Live Availability Data Source (Planned)

- **API Portal:** `developer.glasgow.gov.uk` (Glasgow City Council DATEX II / Traffic & Parking Car Park Occupancy API)
- **Integration Path:** Because the API requires a secret API key and returns DATEX II XML/JSON, V2 will introduce a lightweight backend proxy endpoint (`/api/live-parking`) that polls DATEX II, normalizes car park occupancy into `LiveAvailability[]`, and exposes CORS-safe JSON to `src/services/liveAvailabilityProvider.ts` (controlled by `VITE_ENABLE_LIVE_AVAILABILITY=true`).
