# Glasgow Interactive Parking Map

A fast, mobile-friendly rebuild of Glasgow City Council's legacy ArcGIS Web AppBuilder parking map (`c7573c30724645c7861698125682b78a`), built with **Vite, React, TypeScript, Tailwind CSS, and MapLibre GL JS**.

## Quick Start

```bash
npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173).

### Production Build & Tests

```bash
npm test
npm run build
npm run preview
```

### Deploying to Vercel (High-Traffic Ready)

This repository includes production Vercel configuration out of the box:

- **[`vercel.json`](./vercel.json):** Security headers (`CSP`, `X-Content-Type-Options`, `Permissions-Policy`) and immutable asset caching.
- **[`api/parking-layer.ts`](./api/parking-layer.ts):** Allowlisted, 24-hour CDN edge-cached proxy (`s-maxage=86400, stale-while-revalidate=604800`) that handles ArcGIS pagination and Open Charge Map (`ev-chargers`) server-side so traffic spikes never overload upstream servers and `OCM_API_KEY` stays secret.
- **[`api/geocode.ts`](./api/geocode.ts):** 24-hour CDN edge-cached Glasgow geocoding proxy (`s-maxage=86400, stale-while-revalidate=604800`) using Photon with Nominatim fallback so high traffic never hits public Nominatim rate limits.
- **Bundled Fallback Snapshots (`public/data/fallback/`):** Core layers seamlessly fall back to local snapshots if an upstream council server is temporarily down.
- **Vendor Chunk Splitting:** `vite.config.ts` splits `maplibre-gl`, `react`, and `lucide-react` into separate long-term-cached bundles.

---

## Features

- **Verified Live Council Data Layers** (all loaded independently with per-layer status & retry):
  - **Council Car Parks** (18 Glasgow City Council surface & multi-storey car parks, enriched with total, disabled, and EV bay counts)
  - **Private & Other Car Parks** (17 private multi-storey car parks & NHS sites with total, disabled, and EV bay counts, deduplicated against council sites)
  - **Parking Meters & Zones** (921 pay & display machines including their Controlled/Restricted Parking Zone name)
  - **Park & Ride Sites** (10 current rail & subway Park & Ride locations)
  - **EV Charging Stations** (city-wide public EV chargers at petrol stations, supermarkets, car parks & on-street bays via Open Charge Map, colour-coded by charging speed)
  - **Blue Badge Bays** (official city centre Blue Badge bays combined with community-mapped OpenStreetMap bays across Greater Glasgow, plus car park Blue Badge bay filtering)
  - **Low Emission Zone (LEZ)** (official Glasgow City Centre LEZ boundary)
  - **City Centre On-Street Spaces** (3,273 spaces, lazy-loaded with automatic ArcGIS `resultOffset` pagination)
- **Rich Inspection Panel:** Clean, human-readable labels (no raw uppercase GIS field names), capacity summaries, direct Google Maps directions, and official `glasgow.gov.uk` links.
- **Glasgow Address & Postcode Search:** Debounced Glasgow-bounded search via `/api/geocode` (Photon with Nominatim fallback), plus a **Locate Me** geolocation button.
- **Snapshot-First Caching & Pagination:** Instant render from bundled GeoJSON snapshots with 7-day `localStorage` background revalidation, diff-only updates, and automatic ArcGIS `exceededTransferLimit` pagination.

See [DATA_SOURCES.md](./DATA_SOURCES.md) for the full Phase 1 API audit, broken legacy proxy findings, verified endpoints, and field mappings.

---

## Configuring Data Layers

All layers are declaratively registered in [`src/config/layers.ts`](./src/config/layers.ts) and normalized into typed domain models (`CarPark`, `ParkingMeter`, `ParkingBay`, `ParkingZone`, `ParkAndRideSite`) inside [`src/services/arcgisProvider.ts`](./src/services/arcgisProvider.ts).

To add or replace a layer (for example, if Glasgow City Council publishes a new public CPZ polygon or Motorcycle Bays FeatureServer):
1. Add the layer config entry in `src/config/layers.ts`.
2. Add its normalizer case in `src/services/arcgisProvider.ts`.
3. Register its MapLibre source/layer styling in `src/config/mapStyles.ts`.

---

## Attribution & Licence

Contains Glasgow City Council public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).  
EV charging station data provided by [Open Charge Map](https://openchargemap.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).  
Community-mapped Blue Badge bays, geocoding, and basemap data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors ([ODbL](https://opendatacommons.org/licenses/odbl/)), © CARTO.
