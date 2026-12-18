/**
 * Vercel Serverless Function: Edge-cached Glasgow Geocoding Proxy
 *
 * Route: GET /api/geocode?q=<query>
 *
 * - Protects upstream geocoders under high traffic via 24h Vercel CDN edge caching.
 * - Queries Photon (Komoot) first and falls back to OpenStreetMap Nominatim when Photon
 *   errors or returns no results (e.g. UK postcodes).
 */

const GLASGOW_BBOX = {
  west: -4.45,
  south: 55.77,
  east: -4.05,
  north: 55.94,
  centerLat: 55.8642,
  centerLng: -4.2518,
};

interface GeocodeResult {
  id: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
  type: string;
}

const CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};
const EMPTY_CACHE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

async function searchPhoton(query: string): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q: query,
    lat: String(GLASGOW_BBOX.centerLat),
    lon: String(GLASGOW_BBOX.centerLng),
    bbox: `${GLASGOW_BBOX.west},${GLASGOW_BBOX.south},${GLASGOW_BBOX.east},${GLASGOW_BBOX.north}`,
    limit: '6',
    lang: 'en',
  });

  const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'GlasgowParkingMap/1.0 (+https://glasgow-parking-map.vercel.app)',
    },
    signal: AbortSignal.timeout(5_000),
  });

  if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);

  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        osm_id?: number;
        name?: string;
        street?: string;
        housenumber?: string;
        postcode?: string;
        city?: string;
        district?: string;
        osm_value?: string;
      };
    }>;
  };

  return (data.features ?? [])
    .filter((f) => Array.isArray(f.geometry?.coordinates))
    .map((f, idx) => {
      const [lng, lat] = f.geometry!.coordinates!;
      const p = f.properties ?? {};
      const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
      const primary = p.name || streetLine || p.postcode || query;
      const secondary = [streetLine !== primary ? streetLine : '', p.district, p.postcode, p.city]
        .filter(Boolean)
        .join(', ');

      return {
        id: `photon-${p.osm_id ?? 'x'}-${idx}`,
        shortName: primary,
        displayName: secondary ? `${primary}, ${secondary}` : primary,
        lat,
        lng,
        type: (p.osm_value ?? 'place').replace(/_/g, ' '),
      };
    });
}

async function searchNominatim(query: string): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    countrycodes: 'gb',
    viewbox: `${GLASGOW_BBOX.west},${GLASGOW_BBOX.north},${GLASGOW_BBOX.east},${GLASGOW_BBOX.south}`,
    bounded: '1',
    limit: '6',
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'GlasgowParkingMap/1.0 (+https://glasgow-parking-map.vercel.app)',
    },
    signal: AbortSignal.timeout(6_000),
  });

  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);

  const items = (await res.json()) as Array<{
    place_id: number;
    display_name: string;
    lat: string;
    lon: string;
    type: string;
  }>;

  return items.map((item) => {
    const parts = item.display_name.split(',').map((s) => s.trim());
    return {
      id: `nom-${item.place_id}`,
      shortName: parts.slice(0, 2).join(', '),
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      type: item.type.replace(/_/g, ' '),
    };
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rawQuery = url.searchParams.get('q') ?? '';
  const query = rawQuery.replace(/\s+/g, ' ').trim();

  if (query.length < 2 || query.length > 100) {
    return new Response(JSON.stringify({ results: [] }), {
      status: 200,
      headers: EMPTY_CACHE_HEADERS,
    });
  }

  let photonFailed = false;
  try {
    const photonResults = await searchPhoton(query);
    if (photonResults.length > 0) {
      return new Response(JSON.stringify({ results: photonResults, provider: 'photon' }), {
        status: 200,
        headers: CACHE_HEADERS,
      });
    }
  } catch {
    photonFailed = true;
  }

  try {
    const nominatimResults = await searchNominatim(query);
    return new Response(JSON.stringify({ results: nominatimResults, provider: 'nominatim' }), {
      status: 200,
      headers: nominatimResults.length > 0 ? CACHE_HEADERS : EMPTY_CACHE_HEADERS,
    });
  } catch {
    if (!photonFailed) {
      return new Response(JSON.stringify({ results: [], provider: 'photon' }), {
        status: 200,
        headers: EMPTY_CACHE_HEADERS,
      });
    }
    return new Response(JSON.stringify({ error: 'Geocoding service temporarily unavailable' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}
