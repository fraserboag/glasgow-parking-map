import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { POPULAR_CAR_PARKS } from '../../components/ParkingGuideModal';
import {
  filterLayerGeoJson,
  findCarParkByMatch,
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

    const evChargers: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25, 55.86] }, // inside LEZ
          properties: { ocmId: 1001, name: 'City Centre On-Street EV', powerTier: 'fast' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.32, 55.88] }, // outside LEZ
          properties: { ocmId: 1002, name: 'Petrol Forecourt Ultra-Rapid', powerTier: 'ultra-rapid' },
        },
      ],
    };
    expect(filterLayerGeoJson('ev-chargers', evChargers, 'ev', SQUARE_LEZ).features).toHaveLength(2);
    expect(filterLayerGeoJson('ev-chargers', evChargers, 'outside-lez', SQUARE_LEZ).features).toHaveLength(1);
    expect(filterLayerGeoJson('ev-chargers', evChargers, 'multi-storey', SQUARE_LEZ).features).toHaveLength(0);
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

  it('resolves every Popular Car Park from the FAQ guide to a real car park feature', () => {
    const rawCouncil: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.252885853675291, 55.86559750332686] },
          properties: { OBJECTID_1: 8, NAME: 'Concert Square', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.258763997333325, 55.86664006491693] },
          properties: { OBJECTID_1: 3, NAME: 'Cambridge Street', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.257982439153139, 55.867768852026956] },
          properties: { OBJECTID_1: 9, NAME: 'Dundasvale', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.236714049377279, 55.859533213085214] },
          properties: { OBJECTID_1: 360, NAME: 'Duke Street', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.282472915674296, 55.859970917681885] },
          properties: { OBJECTID_1: 359, NAME: 'SECC', WORKTEXT: 'Multi Storey' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.289602704817904, 55.86894407650314] },
          properties: { OBJECTID_1: 24, NAME: 'Kelvingove Rear', WORKTEXT: 'Pay and Display' },
        },
      ],
    };

    const rawPrivate: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.24973830644174, 55.8639565157798] },
          properties: { OBJECTID: 1, Name: 'Buchanan Galleries', Ownership: 'Private', Total: 1939 },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25316881508861, 55.8566858735916] },
          properties: { OBJECTID: 2, Name: 'St Enoch Shopping Centre', Ownership: 'Private', Total: 718 },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25286988820733, 55.8655977958172] },
          properties: { OBJECTID: 6, Name: 'Concert Square', Operator: 'City Parking', Ownership: 'Public', Total: 598 },
        },
      ],
    };

    const { councilFc, privateFc } = reconcileCarParkLayers(rawCouncil, rawPrivate);
    const layerData = {
      'council-car-parks': councilFc,
      'private-car-parks': privateFc,
    };

    for (const popular of POPULAR_CAR_PARKS) {
      const matched = findCarParkByMatch(layerData, popular);
      expect(matched, `Expected ${popular.name} to match a real car park`).not.toBeNull();
      expect(matched?.layerId).toBe(popular.layerId);
      expect(matched?.coordinates).not.toBeNull();
      expect(haversineMeters(popular.coords, matched!.coordinates!)).toBeLessThan(50);
    }
  });

  it('falls back to nearest car park by coordinates if a car park name changes', () => {
    const council: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2896, 55.86894] },
          properties: { OBJECTID_1: 24, NAME: 'Kelvingrove Rear (Renamed)' },
        },
      ],
    };

    const matched = findCarParkByMatch(
      { 'council-car-parks': council },
      {
        matchKey: 'kelvingove rear',
        layerId: 'council-car-parks',
        coords: [-4.2896, 55.86894],
      },
    );

    expect(matched?.id).toBe('council-24');
    expect(matched?.name).toBe('Kelvingrove Rear (Renamed)');
  });
});
