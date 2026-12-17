import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LayerConfig } from '../../types/parking';
import {
  clearLayerCache,
  fetchLayerGeoJson,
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
  });

  it('normalizes car park names consistently for V2 live matching', () => {
    expect(normalizeMatchKey('Cadogan Square Multi-Storey Car Park')).toBe('cadogan square');
    expect(normalizeMatchKey('  CADOGAN SQUARE  ')).toBe('cadogan square');
    expect(normalizeMatchKey('Cambridge Street Car Park')).toBe('cambridge street');
  });
});
