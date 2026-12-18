import type { GeocodeResult } from '../types/parking';

// Bounding box covering Greater Glasgow (west, north, east, south)
const GLASGOW_VIEWBOX = '-4.45,55.94,-4.05,55.77';

const USE_EDGE_PROXY =
  import.meta.env.VITE_USE_EDGE_PROXY === 'true' ||
  (import.meta.env.PROD && import.meta.env.VITE_USE_EDGE_PROXY !== 'false');

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type: string;
}

async function searchDirectNominatim(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    countrycodes: 'gb',
    viewbox: GLASGOW_VIEWBOX,
    bounded: '1',
    limit: '6',
    addressdetails: '1',
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Search unavailable (HTTP ${response.status})`);
  }

  const items = (await response.json()) as NominatimItem[];
  return items.map((item) => {
    const parts = item.display_name.split(',').map((p) => p.trim());
    const shortName = parts.slice(0, 2).join(', ');
    return {
      id: String(item.place_id),
      displayName: item.display_name,
      shortName,
      lat: Number(item.lat),
      lng: Number(item.lon),
      type: item.type.replace(/_/g, ' '),
    };
  });
}

/**
 * Searches Glasgow streets, postcodes, and landmarks.
 * In production on Vercel, routes through `/api/geocode` (24h edge-cached Photon/Nominatim proxy)
 * so high traffic never hits public Nominatim rate limits.
 */
export async function searchGlasgowLocations(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  if (USE_EDGE_PROXY) {
    const normalizedQuery = trimmed.replace(/\s+/g, ' ').toLowerCase();
    try {
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(normalizedQuery)}`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const data = (await response.json()) as { results?: GeocodeResult[] };
        if (Array.isArray(data.results)) {
          return data.results;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Fall back to direct Nominatim if edge proxy is unavailable (e.g. `vite preview`)
    }
  }

  return searchDirectNominatim(trimmed, signal);
}
