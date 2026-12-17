import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { POPULAR_CAR_PARKS } from '../../components/ParkingGuideModal';
import type { CarPark, LayerId, ParkingMeter } from '../../types/parking';
import {
  countCarParksWithFacilities,
  findCarParkByMatch,
  formatDistance,
  getCarParkList,
  hasDisabledSpaces,
  hasEvCharging,
  haversineMeters,
  isFeatureVisible,
  isPointInsidePolygons,
  reconcileCarParkLayers,
  reconcileCityCentreOnStreetLayer,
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

    // Private & Other excludes City Parking duplicate and keeps Buchanan Galleries
    expect(privateFc?.features).toHaveLength(1);
    expect(privateFc?.features[0].properties?.Name).toBe('Buchanan Galleries');
  });

  it('merges non-duplicate OSM Blue Badge bays within the city centre extent into city-centre-on-street-all', () => {
    const rawOnStreet: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.27, 55.855] },
          properties: { OBJECTID: 1, type: 'regular', disabled: '0' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.24, 55.868] },
          properties: { OBJECTID: 2, type: 'disabled', disabled: '0' },
        },
      ],
    };

    const rawDisabledBays: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        // Council bay (already in rawOnStreet -> skipped)
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.24, 55.868] },
          properties: { source: 'council', sourceId: 'gcc/2' },
        },
        // OSM bay within 20m of existing council disabled bay -> deduplicated
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.24005, 55.86802] },
          properties: { source: 'osm', sourceId: 'node/dup' },
        },
        // OSM bay inside city centre extent and not a duplicate -> included
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.255, 55.861] },
          properties: { source: 'osm', sourceId: 'way/99', capacity: 2 },
        },
        // OSM bay outside city centre extent -> excluded
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.33, 55.88] },
          properties: { source: 'osm', sourceId: 'way/outside' },
        },
      ],
    };

    const merged = reconcileCityCentreOnStreetLayer(rawOnStreet, rawDisabledBays);
    expect(merged?.features).toHaveLength(3);
    const added = merged?.features[2];
    expect(added?.properties?.source).toBe('osm');
    expect(added?.properties?.sourceId).toBe('way/99');
    expect(added?.properties?.type).toBe('disabled');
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

    const listWithoutLez = getCarParkList({ 'private-car-parks': mscp }, null);
    expect(listWithoutLez).toHaveLength(1);
    expect(listWithoutLez[0].insideLez).toBeNull();

    const listWithEmptyLez = getCarParkList(
      { 'private-car-parks': mscp, 'lez-zone': { type: 'FeatureCollection', features: [] } },
      null,
    );
    expect(listWithEmptyLez[0].insideLez).toBeNull();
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

  it('detects and counts car parks with EV charging and Blue Badge bays after reconciliation', () => {
    expect(hasEvCharging({ EV_spaces: 6 })).toBe(true);
    expect(hasEvCharging({ EV_spaces: '4' })).toBe(true);
    expect(hasEvCharging({ EV_spaces: 0 })).toBe(false);
    expect(hasEvCharging({ EV_spaces: '0' })).toBe(false);
    expect(hasEvCharging({ EV_spaces: null })).toBe(false);
    expect(hasEvCharging({})).toBe(false);
    expect(hasEvCharging(null)).toBe(false);

    expect(hasDisabledSpaces({ Disabled: 4 })).toBe(true);
    expect(hasDisabledSpaces({ Disabled: '2' })).toBe(true);
    expect(hasDisabledSpaces({ Disabled: 0 })).toBe(false);
    expect(hasDisabledSpaces({ Disabled: null })).toBe(false);
    expect(hasDisabledSpaces(null)).toBe(false);

    const rawCouncil: FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2668, 55.8602] },
          properties: { OBJECTID_1: 2, NAME: 'Cadogan Square' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2944, 55.8743] },
          properties: { OBJECTID_1: 362, NAME: 'Ashton Road' },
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
            EV_spaces: 6,
            Disabled: 4,
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.2497, 55.8639] },
          properties: {
            OBJECTID: 1,
            Name: 'Buchanan Galleries',
            Operator: 'Buchanan Galleries',
            EV_spaces: 2,
            Disabled: 68,
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.25, 55.86] },
          properties: {
            OBJECTID: 2,
            Name: 'Glasshouse NCP',
            Operator: 'NCP',
            EV_spaces: 0,
            Disabled: 4,
          },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-4.251, 55.861] },
          properties: {
            OBJECTID: 3,
            Name: 'Basic Car Park',
            Operator: 'NCP',
            EV_spaces: 0,
            Disabled: 0,
          },
        },
      ],
    };

    const { councilFc, privateFc } = reconcileCarParkLayers(rawCouncil, rawMscp);
    expect(countCarParksWithFacilities(councilFc, { ev: true })).toBe(1);
    expect(countCarParksWithFacilities(privateFc, { ev: true })).toBe(1);
    expect(countCarParksWithFacilities(undefined, { ev: true })).toBe(0);

    expect(countCarParksWithFacilities(councilFc, { disabled: true })).toBe(1);
    expect(countCarParksWithFacilities(privateFc, { disabled: true })).toBe(2);
    expect(countCarParksWithFacilities(undefined, { disabled: true })).toBe(0);

    // Combined EV or Blue Badge count does not double-count sites that have both
    expect(countCarParksWithFacilities(councilFc, { ev: true, disabled: true })).toBe(1);
    expect(countCarParksWithFacilities(privateFc, { ev: true, disabled: true })).toBe(2);
    expect(countCarParksWithFacilities(privateFc, { ev: false, disabled: false })).toBe(0);
  });

  it('determines whether a selected feature remains visible under layer visibility toggles', () => {
    const baseVisibility: Record<LayerId, boolean> = {
      'council-car-parks': false,
      'private-car-parks': false,
      'parking-meters': false,
      'park-and-ride': false,
      'ev-chargers': false,
      'disabled-bays': false,
      'lez-zone': false,
      'city-centre-on-street-all': false,
    };

    const meter: ParkingMeter = {
      kind: 'parking_meter',
      id: 'meter-1',
      layerId: 'parking-meters',
      name: 'George Street Meter',
      coordinates: [-4.25, 55.86],
      street: 'George Street',
      location: null,
      sideOfStreet: null,
      zone: null,
      machineNumber: '1',
      model: null,
    };

    const regularCarPark: CarPark = {
      kind: 'car_park',
      id: 'council-1',
      layerId: 'council-car-parks',
      name: 'Ashton Road',
      coordinates: [-4.29, 55.87],
      address: null,
      postcode: null,
      operator: 'Glasgow City Council',
      ownership: 'Council',
      controlType: 'Pay and Display',
      nearbyLandmarks: null,
      totalCapacity: 50,
      disabledSpaces: 0,
      evSpaces: 0,
      infoUrl: null,
      normalizedMatchKey: 'ashton road',
    };

    const disabledOnlyCarPark: CarPark = {
      ...regularCarPark,
      id: 'private-1',
      layerId: 'private-car-parks',
      name: 'Glasshouse NCP',
      disabledSpaces: 4,
      evSpaces: 0,
      normalizedMatchKey: 'glasshouse ncp',
    };

    const evCarPark: CarPark = {
      ...regularCarPark,
      id: 'council-2',
      name: 'Cadogan Square',
      disabledSpaces: 4,
      evSpaces: 6,
      normalizedMatchKey: 'cadogan square',
    };

    // Standard layer toggled on vs off
    expect(isFeatureVisible(meter, { ...baseVisibility, 'parking-meters': true })).toBe(true);
    expect(isFeatureVisible(meter, baseVisibility)).toBe(false);

    // Regular car park hides when its layer is toggled off, even if EV or Blue Badge is on
    expect(isFeatureVisible(regularCarPark, { ...baseVisibility, 'council-car-parks': true })).toBe(true);
    expect(isFeatureVisible(regularCarPark, { ...baseVisibility, 'ev-chargers': true })).toBe(false);
    expect(isFeatureVisible(regularCarPark, { ...baseVisibility, 'disabled-bays': true })).toBe(false);

    // Blue Badge car park stays visible while Blue Badge bays is on, hides when only EV is on
    expect(isFeatureVisible(disabledOnlyCarPark, { ...baseVisibility, 'disabled-bays': true })).toBe(true);
    expect(isFeatureVisible(disabledOnlyCarPark, { ...baseVisibility, 'ev-chargers': true })).toBe(false);
    expect(isFeatureVisible(disabledOnlyCarPark, baseVisibility)).toBe(false);

    // EV + Blue Badge car park stays visible while either layer is on, and hides once both are off
    expect(isFeatureVisible(evCarPark, { ...baseVisibility, 'ev-chargers': true })).toBe(true);
    expect(isFeatureVisible(evCarPark, { ...baseVisibility, 'disabled-bays': true })).toBe(true);
    expect(isFeatureVisible(evCarPark, baseVisibility)).toBe(false);
  });
});
