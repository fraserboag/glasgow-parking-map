import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeatureCollection } from 'geojson';
import {
  GLASGOW_CENTER,
  GLASGOW_DEFAULT_ZOOM,
  GLASGOW_MOBILE_CENTER,
  GLASGOW_MOBILE_DEFAULT_ZOOM,
  getDefaultViewport,
} from '../../config/layers';
import { findFeatureById } from '../spatial';
import {
  buildShareQuery,
  inferLayerIdFromFeatureId,
  parseInitialLandmarkId,
  parseInitialLayers,
  parseInitialViewport,
  parseSharedFeatureId,
  syncUrlState,
} from '../urlState';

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

  it('builds a minimal ID-only share query string', () => {
    expect(buildShareQuery('private-7')).toBe('id=private-7');
    expect(buildShareQuery('disabled-bay-way-12345')).toBe('id=disabled-bay-way-12345');
  });

  it('parses shared feature IDs from ?id= and legacy ?selected= params', () => {
    expect(parseSharedFeatureId('?id=private-7')).toBe('private-7');
    expect(parseSharedFeatureId('?id=council-42')).toBe('council-42');
    expect(
      parseSharedFeatureId('?lat=55.86&lng=-4.25&z=16&layers=private-car-parks&selected=private-7'),
    ).toBe('private-7');
    expect(parseSharedFeatureId('?id=ev-99&selected=private-7')).toBe('ev-99');
    expect(parseSharedFeatureId('')).toBeNull();
    expect(parseSharedFeatureId('?id=   ')).toBeNull();
  });

  it('parses ?layers=, ?lat=&lng=&z=, and ?landmark= deep-link params', () => {
    expect(parseInitialLayers('?layers=lez-zone,disabled-bays,invalid-layer,lez-zone')).toEqual([
      'lez-zone',
      'disabled-bays',
    ]);
    expect(parseInitialLayers('')).toEqual([]);

    expect(parseInitialViewport('?lat=55.8601&lng=-4.2855&z=15')).toEqual({
      lng: -4.2855,
      lat: 55.8601,
      zoom: 15,
    });
    expect(parseInitialViewport('?lat=55.86&lng=-4.25&z=99')).toEqual({
      lng: -4.25,
      lat: 55.86,
      zoom: 17,
    });
    // Out-of-Glasgow coords rejected
    expect(parseInitialViewport('?lat=51.5074&lng=-0.1278&z=14')).toBeNull();

    expect(parseInitialLandmarkId('?landmark=sec-hydro')).toBe('sec-hydro');
    expect(parseInitialLandmarkId('?landmark=  ')).toBeNull();
  });

  it('returns desktop and mobile starting viewports', () => {
    expect(getDefaultViewport(false)).toEqual({
      center: GLASGOW_CENTER,
      zoom: GLASGOW_DEFAULT_ZOOM,
    });
    expect(getDefaultViewport(true)).toEqual({
      center: GLASGOW_MOBILE_CENTER,
      zoom: GLASGOW_MOBILE_DEFAULT_ZOOM,
    });
    expect(GLASGOW_MOBILE_CENTER).toEqual([-4.25505, 55.86295]);
    expect(GLASGOW_MOBILE_DEFAULT_ZOOM).toBe(13.3);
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

describe('syncUrlState', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes ?id= and omits ?layers= when active layers match defaults', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/', search: '', hash: '' },
      history: { replaceState },
    });

    syncUrlState({
      featureId: 'council-12',
      activeLayers: ['council-car-parks', 'private-car-parks', 'park-and-ride'],
      defaultLayers: ['council-car-parks', 'private-car-parks', 'park-and-ride'],
    });

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?id=council-12');
  });

  it('writes non-default ?layers= and clears query when back to defaults', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/', search: '?id=council-12', hash: '' },
      history: { replaceState },
    });

    syncUrlState({
      featureId: null,
      activeLayers: ['parking-meters', 'lez-zone'],
      defaultLayers: ['council-car-parks', 'private-car-parks', 'park-and-ride'],
    });

    expect(replaceState).toHaveBeenCalledWith(null, '', '/?layers=parking-meters%2Clez-zone');

    // No-op when URL already matches
    replaceState.mockClear();
    vi.stubGlobal('window', {
      location: { pathname: '/', search: '', hash: '' },
      history: { replaceState },
    });
    syncUrlState({
      featureId: null,
      activeLayers: ['council-car-parks', 'private-car-parks', 'park-and-ride'],
      defaultLayers: ['council-car-parks', 'private-car-parks', 'park-and-ride'],
    });
    expect(replaceState).not.toHaveBeenCalled();
  });
});
