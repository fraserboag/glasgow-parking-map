import type { CarPark, LiveAvailability } from '../types/parking';
import { normalizeMatchKey } from './arcgisProvider';

/**
 * Shape returned by the future V2 backend proxy (`/api/live-parking`).
 * The backend proxy will authenticate against Glasgow City Council's DATEX II /
 * Traffic & Parking API (`developer.glasgow.gov.uk`) using a server-side API key,
 * parse occupancy records, and serve normalized JSON to the browser.
 */
export interface LiveAvailabilityRecord {
  /** Optional exact CarPark ID (e.g. "council-2" or "private-1") */
  carParkId?: string;
  /** Car park name from DATEX II feed, matched via `normalizeMatchKey` */
  carParkName: string;
  availability: LiveAvailability;
}

export interface LiveAvailabilityProvider {
  isEnabled(): boolean;
  fetchAll(signal?: AbortSignal): Promise<LiveAvailabilityRecord[]>;
}

const LIVE_ENABLED = import.meta.env.VITE_ENABLE_LIVE_AVAILABILITY === 'true';
const LIVE_API_URL =
  (import.meta.env.VITE_LIVE_PARKING_API_URL as string | undefined) || '/api/live-parking';

/**
 * V2-ready Live Availability Provider.
 *
 * - In Version 1 (`VITE_ENABLE_LIVE_AVAILABILITY=false`), `fetchAll()` is a safe no-op
 *   returning `[]` with zero network overhead.
 * - In Version 2 (`VITE_ENABLE_LIVE_AVAILABILITY=true`), it fetches normalized occupancy
 *   records from `VITE_LIVE_PARKING_API_URL` (default `/api/live-parking`).
 */
export const liveAvailabilityProvider: LiveAvailabilityProvider = {
  isEnabled(): boolean {
    return LIVE_ENABLED;
  },

  async fetchAll(signal?: AbortSignal): Promise<LiveAvailabilityRecord[]> {
    if (!LIVE_ENABLED) {
      return [];
    }

    const response = await fetch(LIVE_API_URL, {
      signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Live parking proxy returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { records?: LiveAvailabilityRecord[] } | LiveAvailabilityRecord[];
    return Array.isArray(payload) ? payload : payload.records ?? [];
  },
};

/**
 * Merges V2 live availability records onto normalized `CarPark` objects by
 * matching exact `carParkId` first, then falling back to `normalizedMatchKey`.
 */
export function mergeLiveAvailability(
  carParks: CarPark[],
  records: LiveAvailabilityRecord[],
): CarPark[] {
  if (records.length === 0) return carParks;

  const byId = new Map<string, LiveAvailability>();
  const byNameKey = new Map<string, LiveAvailability>();

  for (const record of records) {
    if (record.carParkId) {
      byId.set(record.carParkId, record.availability);
    }
    const key = normalizeMatchKey(record.carParkName);
    if (key) {
      byNameKey.set(key, record.availability);
    }
  }

  return carParks.map((cp) => {
    const liveStatus = byId.get(cp.id) ?? byNameKey.get(cp.normalizedMatchKey);
    return liveStatus ? { ...cp, liveStatus } : cp;
  });
}

export interface AvailabilityBadgeMeta {
  label: string;
  bgClass: string;
  textClass: string;
  dotClass: string;
}

export function getAvailabilityBadgeMeta(liveStatus: LiveAvailability): AvailabilityBadgeMeta {
  switch (liveStatus.status) {
    case 'available':
      return {
        label:
          liveStatus.spacesAvailable !== null
            ? `${liveStatus.spacesAvailable} spaces available`
            : 'Spaces available',
        bgClass: 'bg-emerald-50 border-emerald-200',
        textClass: 'text-emerald-800',
        dotClass: 'bg-emerald-500',
      };
    case 'nearly_full':
      return {
        label:
          liveStatus.spacesAvailable !== null
            ? `${liveStatus.spacesAvailable} spaces left`
            : 'Nearly full',
        bgClass: 'bg-amber-50 border-amber-200',
        textClass: 'text-amber-800',
        dotClass: 'bg-amber-500',
      };
    case 'full':
      return {
        label: 'Car park full',
        bgClass: 'bg-red-50 border-red-200',
        textClass: 'text-red-800',
        dotClass: 'bg-red-500',
      };
    case 'closed':
      return {
        label: 'Closed',
        bgClass: 'bg-slate-100 border-slate-300',
        textClass: 'text-slate-700',
        dotClass: 'bg-slate-500',
      };
    default:
      return {
        label: 'Live status unavailable',
        bgClass: 'bg-slate-50 border-slate-200',
        textClass: 'text-slate-600',
        dotClass: 'bg-slate-400',
      };
  }
}

export function formatRelativeTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  const diffSec = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
