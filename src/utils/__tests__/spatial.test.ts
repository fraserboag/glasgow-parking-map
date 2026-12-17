import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import {
  filterLayerGeoJson,
  formatDistance,
  haversineMeters,
  isPointInsidePolygons,
} from '../spatial';

const SQUARE_LEZ: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-4.27, 55.85],
            [-4.23, 55.85],
            [-4.23, 55.87],
            [-4.27, 55.87],
            [-4.27, 55.85],
          ],
        ],
      },
      properties: {},
    },
  ],
};

describe('spatial utilities', () => {
  it('calculates realistic Haversine distances in Glasgow', () => {
    // George Square to Buchanan Bus Station (~500m)
    const dist = haversineMeters([-4.2501, 55.861], [-4.2512, 55.8654]);
    expect(dist).toBeGreaterThan(400);
    expect(dist).toBeLessThan(600);
    expect(formatDistance(184)).toBe('180 m');
    expect(formatDistance(1420)).toBe('1.4 km');
  });

  it('detects points inside and outside a polygon (LEZ boundary)', () => {
    expect(isPointInsidePolygons([-4.25, 55.86], SQUARE_LEZ)).toBe(true);
    expect(isPointInsidePolygons([-4.31, 55.875], SQUARE_LEZ)).toBe(false);
  });

  it('filters car parks using Quick Filters including Outside LEZ and EV Bays', () => {
    const mscp: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, // inside LEZ
          properties: { OBJECTID: 1, Name: 'Inside LEZ EV', EV_spaces: 4, Disabled: 10, Ownership: 'Private' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.3, 55.88] }, // outside LEZ
          properties: { OBJECTID: 2, Name: 'Outside LEZ Council', EV_spaces: 0, Disabled: 0, Ownership: 'Council' },
        },
      ],
    };

    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'outside-lez', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'ev', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'disabled', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'council', SQUARE_LEZ).features).toHaveLength(1);
  });
});
