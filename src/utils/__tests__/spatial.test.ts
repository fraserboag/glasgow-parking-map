import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import {
  filterLayerGeoJson,
  formatDistance,
  getCarParkList,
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
    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'multi-storey', SQUARE_LEZ).features).toHaveLength(2);
  });

  it('filters to multi-storey car parks across MSCP and Council datasets', () => {
    const council: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2825, 55.86] },
          properties: { OBJECTID_1: 359, NAME: 'SECC', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2944, 55.8743] },
          properties: { OBJECTID_1: 362, NAME: 'Ashton Road', WORKTEXT: 'Pay and Display' },
        },
      ],
    };

    const meters: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25, 55.86] },
          properties: { OBJECTID: 1, STREET: 'Sauchiehall St' },
        },
      ],
    };

    const filteredCouncil = filterLayerGeoJson('council-car-parks', council, 'multi-storey', SQUARE_LEZ);
    expect(filteredCouncil.features).toHaveLength(1);
    expect(filteredCouncil.features[0].properties?.NAME).toBe('SECC');

    expect(filterLayerGeoJson('parking-meters', meters, 'multi-storey', SQUARE_LEZ).features).toHaveLength(0);
    expect(filterLayerGeoJson('lez-zone', SQUARE_LEZ, 'multi-storey', SQUARE_LEZ).features).toHaveLength(1);
  });

  it('does not falsely mark car parks as Outside LEZ when LEZ boundary is unavailable', () => {
    const mscp: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25, 55.86] },
          properties: { OBJECTID: 1, Name: 'Buchanan Galleries', Ownership: 'Private' },
        },
      ],
    };

    const listWithoutLez = getCarParkList({ 'city-centre-mscp': mscp }, 'all', null);
    expect(listWithoutLez).toHaveLength(1);
    expect(listWithoutLez[0].insideLez).toBeNull();

    const listWithEmptyLez = getCarParkList(
      { 'city-centre-mscp': mscp, 'lez-zone': { type: 'FeatureCollection', features: [] } },
      'all',
      null,
    );
    expect(listWithEmptyLez[0].insideLez).toBeNull();

    expect(filterLayerGeoJson('city-centre-mscp', mscp, 'outside-lez', undefined).features).toHaveLength(0);
  });

  it('classifies inside and outside car parks accurately when a MultiPolygon LEZ boundary is loaded', () => {
    const multiPolyLez: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [
                [
                  [-4.2708, 55.8507],
                  [-4.2361, 55.8507],
                  [-4.2361, 55.8699],
                  [-4.2708, 55.8699],
                  [-4.2708, 55.8507],
                ],
              ],
            ],
          },
          properties: {},
        },
      ],
    };

    const mscp: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2497, 55.8639] },
          properties: { OBJECTID: 1, Name: 'Buchanan Galleries', Ownership: 'Private' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2351, 55.8655] },
          properties: { OBJECTID: 2, Name: 'Glasgow Royal Infirmary', Ownership: 'Private' },
        },
      ],
    };

    const items = getCarParkList(
      { 'lez-zone': multiPolyLez, 'city-centre-mscp': mscp },
      'all',
      null,
    );

    const byName = new Map(items.map((item) => [item.carPark.name, item.insideLez]));
    expect(byName.get('Buchanan Galleries')).toBe(true);
    expect(byName.get('Glasgow Royal Infirmary')).toBe(false);
  });
});
