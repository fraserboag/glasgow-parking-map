import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import {
  filterLayerGeoJson,
  formatDistance,
  getCarParkList,
  haversineMeters,
  isPointInsidePolygons,
  reconcileCarParkLayers,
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
    const privateCarParks: FeatureCollection = {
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
          properties: { OBJECTID: 2, Name: 'Outside LEZ Private', EV_spaces: 0, Disabled: 0, Ownership: 'Private' },
        },
      ],
    };

    expect(filterLayerGeoJson('private-car-parks', privateCarParks, 'outside-lez', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('private-car-parks', privateCarParks, 'ev', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('private-car-parks', privateCarParks, 'disabled', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('private-car-parks', privateCarParks, 'council', SQUARE_LEZ).features).toHaveLength(0);
    expect(filterLayerGeoJson('private-car-parks', privateCarParks, 'multi-storey', SQUARE_LEZ).features).toHaveLength(2);

    const onStreetSpaces: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.252, 55.861] },
          properties: { OBJECTID: 101, street: 'George St', disabled: '0' },
        },
      ],
    };
    expect(filterLayerGeoJson('city-centre-on-street-all', onStreetSpaces, 'council', SQUARE_LEZ).features).toHaveLength(1);
  });

  it('reconciles overlapping council multi-storey car parks without duplicates', () => {
    const rawCouncil: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2668, 55.8602] },
          properties: {
            OBJECTID_1: 2,
            NAME: 'Cadogan Square',
            TYPE: 'Barrier Control',
            WORKTEXT: 'Multi Storey',
            HYPERLINK: 'https://www.glasgow.gov.uk/multistoreycarparks',
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2944, 55.8743] },
          properties: {
            OBJECTID_1: 362,
            NAME: 'Ashton Road',
            TYPE: 'Pay and Display',
            WORKTEXT: 'Pay and Display',
          },
        },
      ],
    };

    const rawMscp: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2668, 55.8602] },
          properties: {
            OBJECTID: 14,
            Name: 'Cadogan Square',
            Operator: 'City Parking',
            Ownership: 'Public',
            Total: 325,
            Disabled: 4,
            EV_spaces: 6,
            Postcode: 'G2 7PA',
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2497, 55.8639] },
          properties: {
            OBJECTID: 1,
            Name: 'Buchanan Galleries',
            Operator: 'Buchanan Galleries',
            Ownership: 'Private',
            Total: 1939,
            Disabled: 68,
            EV_spaces: 2,
            Postcode: 'G1 2FF',
          },
        },
      ],
    };

    const { councilFc, privateFc } = reconcileCarParkLayers(rawCouncil, rawMscp);

    // Council keeps both sites and Cadogan Square is enriched with space counts & EV bays
    expect(councilFc?.features).toHaveLength(2);
    const cadogan = councilFc?.features[0].properties;
    expect(cadogan?.Total).toBe(325);
    expect(cadogan?.EV_spaces).toBe(6);
    expect(cadogan?.Postcode).toBe('G2 7PA');
    expect(cadogan?.HYPERLINK).toBe('https://www.glasgow.gov.uk/multistoreycarparks');

    // EV filter now finds enriched council car parks too
    expect(filterLayerGeoJson('council-car-parks', councilFc!, 'ev', SQUARE_LEZ).features).toHaveLength(1);

    // Private & Other excludes City Parking duplicate and keeps Buchanan Galleries
    expect(privateFc?.features).toHaveLength(1);
    expect(privateFc?.features[0].properties?.Name).toBe('Buchanan Galleries');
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

    const listWithoutLez = getCarParkList({ 'private-car-parks': mscp }, 'all', null);
    expect(listWithoutLez).toHaveLength(1);
    expect(listWithoutLez[0].insideLez).toBeNull();

    const listWithEmptyLez = getCarParkList(
      { 'private-car-parks': mscp, 'lez-zone': { type: 'FeatureCollection', features: [] } },
      'all',
      null,
    );
    expect(listWithEmptyLez[0].insideLez).toBeNull();

    expect(filterLayerGeoJson('private-car-parks', mscp, 'outside-lez', undefined).features).toHaveLength(0);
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
      { 'lez-zone': multiPolyLez, 'private-car-parks': mscp },
      'all',
      null,
    );

    const byName = new Map(items.map((item) => [item.carPark.name, item.insideLez]));
    expect(byName.get('Buchanan Galleries')).toBe(true);
    expect(byName.get('Glasgow Royal Infirmary')).toBe(false);
  });
});
