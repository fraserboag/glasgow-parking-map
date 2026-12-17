import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { findFeatureById } from '../spatial';
import { buildUrlQuery, inferLayerIdFromFeatureId } from '../urlState';

describe('urlState share helpers', () => {
  it('infers the correct layer ID for every feature ID prefix', () => {
    expect(inferLayerIdFromFeatureId('council-42')).toBe('council-car-parks');
    expect(inferLayerIdFromFeatureId('mscp-7')).toBe('city-centre-mscp');
    expect(inferLayerIdFromFeatureId('meter-105')).toBe('parking-meters');
    expect(inferLayerIdFromFeatureId('bay-88')).toBe('on-street-bays');
    expect(inferLayerIdFromFeatureId('cc-space-301')).toBe('city-centre-on-street-all');
    expect(inferLayerIdFromFeatureId('pnr-4')).toBe('park-and-ride');
    expect(inferLayerIdFromFeatureId('lez-1')).toBe('lez-zone');
    expect(inferLayerIdFromFeatureId('ev-19')).toBe('ev-chargers');
    expect(inferLayerIdFromFeatureId('unknown-1')).toBeNull();
  });

  it('builds a shareable query string with coordinates, zoom, layers, filter, and selected ID', () => {
    const query = buildUrlQuery({
      lat: 55.861234,
      lng: -4.250123,
      zoom: 16,
      layers: ['council-car-parks', 'city-centre-mscp'],
      filter: 'ev',
      selectedId: 'mscp-7',
    });

    const params = new URLSearchParams(query);
    expect(params.get('lat')).toBe('55.86123');
    expect(params.get('lng')).toBe('-4.25012');
    expect(params.get('z')).toBe('16.0');
    expect(params.get('layers')).toBe('council-car-parks,city-centre-mscp');
    expect(params.get('filter')).toBe('ev');
    expect(params.get('selected')).toBe('mscp-7');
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

  const evFc: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-4.248, 55.859] },
        properties: { OBJECTID: 19, Name: 'George Street EV Hub', No_22: 4 },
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
    'city-centre-mscp': mscpFc,
    'council-car-parks': councilFc,
    'ev-chargers': evFc,
    'parking-meters': meterFc,
  };

  it('finds a deduplicated council car park by its council- ID', () => {
    const found = findFeatureById(layerData, 'council-12');
    expect(found).not.toBeNull();
    expect(found?.id).toBe('council-12');
    expect(found?.layerId).toBe('council-car-parks');
    expect(found?.coordinates).toEqual([-4.255, 55.862]);
  });

  it('finds non-car-park features such as EV chargers and parking meters', () => {
    const ev = findFeatureById(layerData, 'ev-19');
    expect(ev?.kind).toBe('ev_charger');
    expect(ev?.name).toBe('George Street EV Hub');

    const meter = findFeatureById(layerData, 'meter-105');
    expect(meter?.kind).toBe('parking_meter');
    expect(meter?.name).toBe('Parking Meter (Sauchiehall Street)');
  });

  it('returns null when the feature ID is not present in loaded layers', () => {
    expect(findFeatureById(layerData, 'ev-999')).toBeNull();
    expect(findFeatureById(layerData, 'pnr-1')).toBeNull();
  });
});
