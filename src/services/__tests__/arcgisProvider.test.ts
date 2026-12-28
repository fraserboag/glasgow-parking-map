import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLayerOverrides } from '../../../lib/layerOverrides.mjs';
import type { LayerConfig } from '../../types/parking';
import {
  clearLayerCache,
  fetchLayerGeoJson,
  hasFeatureCollectionChanged,
  normalizeFeature,
  normalizeMatchKey,
} from '../arcgisProvider';

const TEST_LAYER: LayerConfig = {
  id: 'council-car-parks',
  name: 'Council Car Parks',
  shortName: 'Council Car Parks',
  description: 'Test layer',
  category: 'car-parks',
  url: 'https://example.test/FeatureServer/0',
  fallbackUrl: '/data/fallback/council-car-parks.geojson',
  geometryType: 'point',
  color: '#1d4ed8',
  defaultVisible: true,
  maxRecordCount: 2,
  sourceLabel: 'Test',
};

describe('arcgisProvider', () => {
  beforeEach(() => {
    clearLayerCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('paginates across multiple pages when exceededTransferLimit is true', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            properties: { exceededTransferLimit: true },
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Site A' } },
              { type: 'Feature', geometry: { type: 'Point', coordinates: [-4.26, 55.86] }, properties: { OBJECTID_1: 2, NAME: 'Site B' } },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            properties: { exceededTransferLimit: false },
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [-4.27, 55.86] }, properties: { OBJECTID_1: 3, NAME: 'Site C' } },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchLayerGeoJson(TEST_LAYER, undefined, true);
    expect(result.isFallback).toBe(false);
    expect(result.data.features).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('resultOffset=0');
    expect(String(fetchMock.mock.calls[1][0])).toContain('resultOffset=2');
  });

  it('falls back to static snapshot when live ArcGIS endpoint returns HTTP 500', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('Server Error', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Fallback Site' } },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchLayerGeoJson(TEST_LAYER, undefined, true);
    expect(result.isFallback).toBe(true);
    expect(result.data.features).toHaveLength(1);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/data/fallback/council-car-parks.geojson',
      expect.anything(),
    );
  });

  it('normalizes messy ArcGIS attributes into clean domain models', () => {
    const mscp = normalizeFeature(
      'private-car-parks',
      {
        OBJECTID: 1,
        Name: '  Buchanan   Galleries  ',
        Operator: 'Buchanan Galleries',
        Address: 'North Hanover Street, Glasgow',
        Postcode: 'G1 2FF',
        Ownership: 'Private',
        Total: '1939',
        Disabled: 68,
        EV_spaces: '2',
      },
      [-4.251, 55.865],
    );

    expect(mscp.kind).toBe('car_park');
    if (mscp.kind === 'car_park') {
      expect(mscp.name).toBe('Buchanan Galleries');
      expect(mscp.totalCapacity).toBe(1939);
      expect(mscp.disabledSpaces).toBe(68);
      expect(mscp.evSpaces).toBe(2);
      expect(mscp.ownership).toBe('Private');
      expect(mscp.normalizedMatchKey).toBe('buchanan galleries');
    }

    const placeholderMscp = normalizeFeature(
      'private-car-parks',
      {
        OBJECTID: 9,
        Name: 'Glasgow Royal Infirmary',
        Operator: 'NHS Greater Glasgow and Clyde',
        Address: 'Warnock Street, Glasgow',
        Postcode: 'G31 2ET',
        Ownership: 'Public',
        Total: 1,
        Disabled: 0,
        EV_spaces: 0,
      },
      [-4.234, 55.865],
    );

    expect(placeholderMscp.kind).toBe('car_park');
    if (placeholderMscp.kind === 'car_park') {
      expect(placeholderMscp.totalCapacity).toBeNull();
      expect(placeholderMscp.disabledSpaces).toBeNull();
      expect(placeholderMscp.evSpaces).toBeNull();
    }

    const validZeroSubcounts = normalizeFeature(
      'private-car-parks',
      {
        OBJECTID: 23,
        Name: 'Ingram Street',
        Operator: 'NCP',
        Ownership: 'Private',
        Total: 53,
        Disabled: 0,
        EV_spaces: 0,
      },
      [-4.244, 55.859],
    );

    expect(validZeroSubcounts.kind).toBe('car_park');
    if (validZeroSubcounts.kind === 'car_park') {
      expect(validZeroSubcounts.totalCapacity).toBe(53);
      expect(validZeroSubcounts.disabledSpaces).toBe(0);
      expect(validZeroSubcounts.evSpaces).toBe(0);
    }

    const osmBay = normalizeFeature(
      'disabled-bays',
      {
        osmId: 'way/987654',
        name: null,
        street: 'Byres Road',
        capacity: 2,
        access: 'customers',
        parkingType: 'street_side',
        osmUrl: 'https://www.openstreetmap.org/way/987654',
      },
      [-4.296, 55.875],
    );

    expect(osmBay.kind).toBe('parking_bay');
    if (osmBay.kind === 'parking_bay') {
      expect(osmBay.id).toBe('disabled-bay-way-987654');
      expect(osmBay.name).toBe('Blue Badge Bay (Byres Road)');
      expect(osmBay.bayType).toBe('Street Side Blue Badge Bay');
      expect(osmBay.spaces).toBe(2);
      expect(osmBay.isDisabled).toBe(true);
      expect(osmBay.isCommunityMapped).toBe(true);
      expect(osmBay.access).toBe('Customers');
      expect(osmBay.infoUrl).toBe('https://www.openstreetmap.org/way/987654');
    }

    const councilBay = normalizeFeature(
      'disabled-bays',
      {
        source: 'council',
        sourceId: 'gcc/117',
        name: 'Blue Badge On-Street Space',
        capacity: 1,
        area: 'Glasgow City Centre',
        operator: 'Glasgow City Council',
      },
      [-4.252, 55.861],
    );

    expect(councilBay.kind).toBe('parking_bay');
    if (councilBay.kind === 'parking_bay') {
      expect(councilBay.id).toBe('disabled-bay-gcc-117');
      expect(councilBay.name).toBe('Blue Badge On-Street Space');
      expect(councilBay.area).toBe('Glasgow City Centre');
      expect(councilBay.isDisabled).toBe(true);
      expect(councilBay.isCommunityMapped).toBe(false);
    }
  });

  it('serves snapshot immediately and dynamically updates when background live data differs', async () => {
    const snapshotFc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 1, geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Old Name' } },
      ],
    };
    const liveFc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 1, geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Updated Name' } },
      ],
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(snapshotFc), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(liveFc), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    const onLiveUpdate = vi.fn();
    const initial = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);

    // Immediately served from snapshot
    expect(initial.isFallback).toBe(false);
    expect(initial.data.features[0].properties?.NAME).toBe('Old Name');

    // Wait for background revalidation to settle
    await vi.waitFor(() => {
      expect(onLiveUpdate).toHaveBeenCalledTimes(1);
    });
    expect(onLiveUpdate.mock.calls[0][0].features[0].properties?.NAME).toBe('Updated Name');

    // Next load within TTL should serve cached live data with ZERO additional fetches
    const second = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);
    expect(second.data.features[0].properties?.NAME).toBe('Updated Name');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not trigger dynamic update or re-query live API within TTL when live matches snapshot', async () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 1, geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Site A' } },
      ],
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(fc), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(fc), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    const onLiveUpdate = vi.fn();
    const first = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);
    expect(first.data.features).toHaveLength(1);

    // Wait for background live check to complete
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    // Flush microtasks
    await Promise.resolve();
    expect(onLiveUpdate).not.toHaveBeenCalled();

    // Subsequent load should NOT hit the live API again
    const second = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);
    expect(second.data.features).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stays on snapshot and backs off when background live check fails', async () => {
    const snapshotFc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 1, geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, properties: { OBJECTID_1: 1, NAME: 'Snapshot Site' } },
      ],
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(snapshotFc), { status: 200 }))
      .mockResolvedValueOnce(new Response('Timeout', { status: 504 }));

    vi.stubGlobal('fetch', fetchMock);

    const onLiveUpdate = vi.fn();
    const first = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);
    expect(first.data.features[0].properties?.NAME).toBe('Snapshot Site');

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    await Promise.resolve();
    expect(onLiveUpdate).not.toHaveBeenCalled();

    // Next load during cooldown should reuse snapshot without hitting live API again
    const second = await fetchLayerGeoJson(TEST_LAYER, undefined, false, onLiveUpdate);
    expect(second.data.features[0].properties?.NAME).toBe('Snapshot Site');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('detects FeatureCollection changes regardless of feature order', () => {
    const a = {
      type: 'FeatureCollection' as const,
      features: [
        { type: 'Feature' as const, id: 1, geometry: { type: 'Point' as const, coordinates: [-4.25, 55.86] }, properties: { NAME: 'A' } },
        { type: 'Feature' as const, id: 2, geometry: { type: 'Point' as const, coordinates: [-4.26, 55.87] }, properties: { NAME: 'B' } },
      ],
    };
    const reordered = {
      type: 'FeatureCollection' as const,
      features: [a.features[1], a.features[0]],
    };
    const modified = {
      type: 'FeatureCollection' as const,
      features: [
        a.features[0],
        { ...a.features[1], properties: { NAME: 'B Updated' } },
      ],
    };

    expect(hasFeatureCollectionChanged(a, reordered)).toBe(false);
    expect(hasFeatureCollectionChanged(a, modified)).toBe(true);
  });

  it('normalizes car park names consistently for deduplication and matching', () => {
    expect(normalizeMatchKey('Cadogan Square Multi-Storey Car Park')).toBe('cadogan square');
    expect(normalizeMatchKey('  CADOGAN SQUARE  ')).toBe('cadogan square');
    expect(normalizeMatchKey('Cambridge Street Car Park')).toBe('cambridge street');
  });

  it('normalizes Open Charge Map EV charger features including connector badges', () => {
    const charger = normalizeFeature(
      'ev-chargers',
      {
        ocmId: 123456,
        name: 'Shell Recharge Sauchiehall',
        address: '123 Sauchiehall Street, Glasgow',
        postcode: 'G2 3ER',
        operator: 'Shell Recharge',
        usageType: 'Public - Pay At Location',
        usageCost: '£0.79/kWh',
        status: 'Operational',
        isOperational: true,
        numberOfPoints: 4,
        maxPowerKw: 150,
        powerTier: 'ultra-rapid',
        connectorsSummary: '2× CCS (Type 2) (150 kW), 2× CHAdeMO (50 kW)',
        connectorsJson: JSON.stringify([
          { type: 'CCS (Type 2)', powerKw: 150, quantity: 2, currentType: 'DC' },
          { type: 'CHAdeMO', powerKw: 50, quantity: 2, currentType: 'DC' },
        ]),
        infoUrl: 'https://openchargemap.org/site/poi/details/123456',
      },
      [-4.262, 55.865],
    );

    expect(charger.kind).toBe('ev_charger');
    if (charger.kind === 'ev_charger') {
      expect(charger.id).toBe('ev-123456');
      expect(charger.operator).toBe('Shell Recharge');
      expect(charger.powerTier).toBe('ultra-rapid');
      expect(charger.maxPowerKw).toBe(150);
      expect(charger.isOperational).toBe(true);
      expect(charger.connectors).toHaveLength(2);
      expect(charger.connectors[0]).toEqual({
        type: 'CCS (Type 2)',
        powerKw: 150,
        quantity: 2,
        currentType: 'DC',
      });
    }
  });

  it('corrects upstream Kelvingove typos via applyLayerOverrides and is idempotent', () => {
    const raw = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          id: 24,
          geometry: { type: 'Point' as const, coordinates: [-4.2896, 55.86894] },
          properties: {
            OBJECTID_1: 24,
            NAME: 'Kelvingove Rear',
            LOCATION: 'Kelvingove Museum and Art Gallery',
            LINKTEXT: 'Kelvingove Rear',
          },
        },
        {
          type: 'Feature' as const,
          id: 25,
          geometry: { type: 'Point' as const, coordinates: [-4.2913, 55.86918] },
          properties: {
            OBJECTID_1: 25,
            NAME: 'Kelvingove Side',
            LOCATION: 'Kelvingove Museum and Art Gallery',
            LINKTEXT: 'Kelvingove Side',
          },
        },
        {
          type: 'Feature' as const,
          id: 22,
          geometry: { type: 'Point' as const, coordinates: [-4.2959, 55.86881] },
          properties: {
            OBJECTID_1: 22,
            NAME: 'Bunhouse Road',
            LOCATION: 'Kelvin Hall',
            LINKTEXT: 'Bunhouse Road',
          },
        },
      ],
    };

    const patched = applyLayerOverrides('council-car-parks', raw);
    expect(patched.features[0].properties).toMatchObject({
      NAME: 'Kelvingrove Rear',
      LOCATION: 'Kelvingrove Museum and Art Gallery',
      LINKTEXT: 'Kelvingrove Rear',
    });
    expect(patched.features[1].properties).toMatchObject({
      NAME: 'Kelvingrove Side',
      LOCATION: 'Kelvingrove Museum and Art Gallery',
      LINKTEXT: 'Kelvingrove Side',
    });
    expect(patched.features[2]).toBe(raw.features[2]);

    // Second pass is a no-op returning the same reference
    expect(applyLayerOverrides('council-car-parks', patched)).toBe(patched);
    // Unrelated layer ID is untouched
    expect(applyLayerOverrides('private-car-parks', raw)).toBe(raw);
  });

  it('applies layer overrides to both live responses and cached/snapshot data', async () => {
    const rawTypoFc = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 24,
          geometry: { type: 'Point', coordinates: [-4.2896, 55.86894] },
          properties: {
            OBJECTID_1: 24,
            NAME: 'Kelvingove Rear',
            LOCATION: 'Kelvingove Museum and Art Gallery',
            LINKTEXT: 'Kelvingove Rear',
          },
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(rawTypoFc), { status: 200 })),
    );

    const result = await fetchLayerGeoJson(TEST_LAYER, undefined, true);
    expect(result.data.features[0].properties?.NAME).toBe('Kelvingrove Rear');
    expect(result.data.features[0].properties?.LOCATION).toBe('Kelvingrove Museum and Art Gallery');
  });

  it('compares FeatureCollections independently of feature and property key ordering', () => {
    const fcA = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          id: 1,
          geometry: { type: 'Point' as const, coordinates: [-4.25, 55.86] },
          properties: { NAME: 'Site A', Total: 100 },
        },
        {
          type: 'Feature' as const,
          id: 2,
          geometry: { type: 'Point' as const, coordinates: [-4.26, 55.87] },
          properties: { NAME: 'Site B', Total: 200 },
        },
      ],
    };

    const fcReordered = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          id: 2,
          geometry: { type: 'Point' as const, coordinates: [-4.26, 55.87] },
          properties: { Total: 200, NAME: 'Site B' },
        },
        {
          type: 'Feature' as const,
          id: 1,
          geometry: { type: 'Point' as const, coordinates: [-4.25, 55.86] },
          properties: { Total: 100, NAME: 'Site A' },
        },
      ],
    };

    const fcChanged = {
      ...fcReordered,
      features: [
        fcReordered.features[0],
        {
          ...fcReordered.features[1],
          properties: { Total: 101, NAME: 'Site A' },
        },
      ],
    };

    expect(hasFeatureCollectionChanged(fcA, fcReordered)).toBe(false);
    expect(hasFeatureCollectionChanged(fcA, fcChanged)).toBe(true);
  });

  it('skips persisting oversized live payloads to localStorage (>250 KB) without writing a stale ok marker', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    });

    const largeText = 'x'.repeat(1000);
    const largeFc = {
      type: 'FeatureCollection',
      features: Array.from({ length: 300 }, (_, i) => ({
        type: 'Feature',
        id: i + 1,
        geometry: { type: 'Point', coordinates: [-4.25, 55.86] },
        properties: { OBJECTID_1: i + 1, NAME: `Site ${i + 1}`, NOTES: largeText },
      })),
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(largeFc), { status: 200 })),
    );

    const result = await fetchLayerGeoJson(
      { ...TEST_LAYER, maxRecordCount: 1000 },
      undefined,
      true,
    );
    expect(result.data.features).toHaveLength(300);
    // Oversized live override (>250 KB) is kept in memory but not persisted to localStorage
    expect(store.size).toBe(0);
  });
});
