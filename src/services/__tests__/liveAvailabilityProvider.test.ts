import { describe, expect, it } from 'vitest';
import type { CarPark, LiveAvailability } from '../../types/parking';
import {
  formatRelativeTimestamp,
  getAvailabilityBadgeMeta,
  mergeLiveAvailability,
  type LiveAvailabilityRecord,
} from '../liveAvailabilityProvider';

const BASE_CAR_PARKS: CarPark[] = [
  {
    kind: 'car_park',
    id: 'council-2',
    layerId: 'council-car-parks',
    name: 'Cadogan Square',
    coordinates: [-4.262, 55.86],
    address: 'Cadogan St',
    postcode: null,
    operator: 'Glasgow City Council',
    ownership: 'Council',
    controlType: 'Barrier Control',
    nearbyLandmarks: null,
    totalCapacity: 400,
    disabledSpaces: 12,
    evSpaces: 4,
    infoUrl: null,
    normalizedMatchKey: 'cadogan square',
  },
  {
    kind: 'car_park',
    id: 'private-1',
    layerId: 'private-car-parks',
    name: 'Buchanan Galleries',
    coordinates: [-4.251, 55.865],
    address: 'North Hanover St',
    postcode: 'G1 2FF',
    operator: 'Buchanan Galleries',
    ownership: 'Private',
    controlType: 'Multi-Storey Car Park',
    nearbyLandmarks: null,
    totalCapacity: 1939,
    disabledSpaces: 68,
    evSpaces: 2,
    infoUrl: null,
    normalizedMatchKey: 'buchanan galleries',
  },
];

describe('liveAvailabilityProvider', () => {
  it('merges live availability records by exact ID and normalized car park name', () => {
    const records: LiveAvailabilityRecord[] = [
      {
        carParkName: 'Cadogan Square Multi-Storey Car Park',
        availability: {
          spacesAvailable: 142,
          totalCapacity: 400,
          occupancyPercent: 65,
          status: 'available',
          lastUpdated: '2026-12-17T11:00:00Z',
          source: 'GCC DATEX II',
        },
      },
      {
        carParkId: 'private-1',
        carParkName: 'Different Name',
        availability: {
          spacesAvailable: 0,
          totalCapacity: 1939,
          occupancyPercent: 100,
          status: 'full',
          lastUpdated: '2026-12-17T11:05:00Z',
          source: 'GCC DATEX II',
        },
      },
    ];

    const merged = mergeLiveAvailability(BASE_CAR_PARKS, records);
    expect(merged[0].liveStatus?.spacesAvailable).toBe(142);
    expect(merged[0].liveStatus?.status).toBe('available');
    expect(merged[1].liveStatus?.spacesAvailable).toBe(0);
    expect(merged[1].liveStatus?.status).toBe('full');
  });

  it('produces accessible badge metadata for each availability status', () => {
    const avail: LiveAvailability = {
      spacesAvailable: 25,
      totalCapacity: 200,
      status: 'nearly_full',
      lastUpdated: new Date().toISOString(),
      source: 'DATEX II',
    };
    const meta = getAvailabilityBadgeMeta(avail);
    expect(meta.label).toBe('25 spaces left');
    expect(meta.dotClass).toContain('amber');
  });

  it('formats relative timestamps cleanly', () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    expect(formatRelativeTimestamp(fiveMinAgo)).toBe('5m ago');
    expect(formatRelativeTimestamp('not-a-date')).toBe('Unknown time');
  });
});
