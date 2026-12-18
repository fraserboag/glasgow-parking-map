import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { findFeatureById } from '../spatial';
import { buildUrlQuery, inferLayerIdFromFeatureId, parseUrlState } from '../urlState';

describe('urlState share helpers', () => {
  it('infers the correct layer ID for every feature ID prefix', () => {
    expect(inferLayerIdFromFeatureId('council-42')).toBe('council-car-parks');
    expect(inferLayerIdFromFeatureId('private-7')).toBe('private-car-parks');
    expect(inferLayerIdFromFeatureId('meter-105')).toBe('parking-meters');
    expect(inferLayerIdFromFeatureId('disabled-bay-way-12345')).toBe('disabled-bays');
    expect(inferLayerIdFromFeatureId('pnr-4')).toBe('park-and-ride');
    expect(inferLayerIdFromFeatureId('ev-12345')).toBe('ev-chargers');
    expect(inferLayerIdFromFeatureId('lez-1')).toBe('lez-zone');
    expect(inferLayerIdFromFeatureId('unknown-1')).toBeNull();
  });

  it('builds a shareable query string with coordinates, zoom, layers, and selected ID', () => {
    const query = buildUrlQuery({
      lat: 55.861234,
      lng: -4.250123,
      zoom: 16,
      layers: ['council-car-parks', 'private-car-parks'],
      selectedId: 'private-7',
    });

    const params = new URLSearchParams(query);
    expect(params.get('lat')).toBe('55.86123');
    expect(params.get('lng')).toBe('-4.25012');
    expect(params.get('z')).toBe('16.0');
    expect(params.get('layers')).toBe('council-car-parks,private-car-parks');
    expect(params.get('selected')).toBe('private-7');
    expect(params.get('landmarks')).toBeNull();
  });

  it('serializes landmarks=0 only when landmarks are hidden', () => {
    const hiddenParams = new URLSearchParams(
      buildUrlQuery({
        layers: ['council-car-parks'],
        landmarks: false,
      }),
    );
    expect(hiddenParams.get('landmarks')).toBe('0');

    const visibleParams = new URLSearchParams(
      buildUrlQuery({
        layers: ['council-car-parks'],
        landmarks: true,
      }),
    );
    expect(visibleParams.get('landmarks')).toBeNull();
  });

  it('parses landmarks query param values', () => {
    expect(parseUrlState('?landmarks=0').landmarks).toBe(false);
    expect(parseUrlState('?landmarks=false').landmarks).toBe(false);
    expect(parseUrlState('?landmarks=1').landmarks).toBe(true);
    expect(parseUrlState('?landmarks=true').landmarks).toBe(true);
    expect(parseUrlState('?layers=council-car-parks').landmarks).toBeUndefined();
  });

  it('accepts zoom values within [12, 17] and ignores out-of-range zooms', () => {
    expect(parseUrlState('?z=11.9').zoom).toBeUndefined();
    expect(parseUrlState('?z=12').zoom).toBe(12);
    expect(parseUrlState('?z=13').zoom).toBe(13);
    expect(parseUrlState('?z=17').zoom).toBe(17);
    expect(parseUrlState('?z=17.1').zoom).toBeUndefined();
  });
});

describe('findFeatureById', () => {
  const mscpFc: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-4.255, 55.862] },
        properties: { OBJECTID: 7, Name: 'Buchanan Galleries Car Park', Total: 2000 },
      },
    ],
  };

  const councilFc: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-4.255, 55.862] },
        // Same name as MSCP entry (would be dropped by getCarParkList deduplication)
        properties: { OBJECTID_1: 12, NAME: 'Buchanan Galleries Car Park' },
      },
    ],
  };

  const pnrFc: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-4.294, 55.854] },
        properties: { FID: 4, Location: 'Shields Road Park and Ride', Status: 'Current' },
      },
    ],
  };

  const meterFc: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-4.261, 55.865] },
        properties: { OBJECTID: 105, STREET: 'Sauchiehall Street', MACHINENUMBER: 'M105' },
      },
    ],
  };

  const layerData = {
    'private-car-parks': mscpFc,
    'council-car-parks': councilFc,
    'park-and-ride': pnrFc,
    'parking-meters': meterFc,
  };

  it('finds a deduplicated council car park by its council- ID', () => {
    const found = findFeatureById(layerData, 'council-12');
    expect(found).not.toBeNull();
    expect(found?.id).toBe('council-12');
    expect(found?.layerId).toBe('council-car-parks');
    expect(found?.coordinates).toEqual([-4.255, 55.862]);
  });

  it('finds non-car-park features such as Park & Ride sites and parking meters', () => {
    const pnr = findFeatureById(layerData, 'pnr-4');
    expect(pnr?.kind).toBe('park_and_ride');
    expect(pnr?.name).toBe('Shields Road Park and Ride');

    const meter = findFeatureById(layerData, 'meter-105');
    expect(meter?.kind).toBe('parking_meter');
    expect(meter?.name).toBe('Parking Meter (Sauchiehall Street)');
  });

  it('returns null when the feature ID is not present in loaded layers', () => {
    expect(findFeatureById(layerData, 'pnr-999')).toBeNull();
    expect(findFeatureById(layerData, 'meter-999')).toBeNull();
  });
});
