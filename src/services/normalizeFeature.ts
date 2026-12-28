import {
  cleanCarParkCapacities,
  cleanNumber,
  cleanString,
  extractFeatureCoordinates,
  normalizeMatchKey,
} from '../../lib/spatialCore.mjs';
import type {
  CarPark,
  EvChargerSite,
  EvConnector,
  EvPowerTier,
  LayerId,
  ParkAndRideSite,
  ParkingBay,
  ParkingFeature,
  ParkingMeter,
  ParkingZone,
} from '../types/parking';

export { extractFeatureCoordinates, normalizeMatchKey };

function normalizeDisabledBay(
  layerId: 'disabled-bays',
  idPrefix: string,
  raw: Record<string, unknown>,
  coordinates: [number, number] | null,
  isCouncil: boolean,
  defaultArea: string,
): ParkingBay {
  const sourceId = cleanString(raw.sourceId) ?? cleanString(raw.osmId) ?? 'unknown';
  const street = cleanString(raw.street);
  const customName = cleanString(raw.name);
  const name =
    customName ??
    (isCouncil
      ? 'Blue Badge On-Street Space'
      : street
        ? `Blue Badge Bay (${street})`
        : 'Blue Badge Bay');
  const rawParkingType = cleanString(raw.parkingType);
  const bayType = isCouncil
    ? 'Blue Badge On-Street Space'
    : rawParkingType
      ? `${rawParkingType
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())} Blue Badge Bay`
      : 'Blue Badge Bay';
  const rawAccess = cleanString(raw.access);
  const access = rawAccess ? rawAccess.charAt(0).toUpperCase() + rawAccess.slice(1) : null;
  const rawSurface = cleanString(raw.surface);
  const surface = rawSurface
    ? rawSurface.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : null;

  return {
    kind: 'parking_bay',
    id: `${idPrefix}${sourceId.replace(/\//g, '-')}`,
    layerId,
    name,
    coordinates,
    street,
    bayType,
    spaces: cleanNumber(raw.capacity),
    area: cleanString(raw.area) ?? defaultArea,
    isDisabled: true,
    access,
    surface,
    fee: cleanString(raw.fee),
    maxStay: cleanString(raw.maxstay),
    operator: cleanString(raw.operator),
    infoUrl: cleanString(raw.osmUrl),
    isCommunityMapped: !isCouncil,
  };
}

/**
 * Computes the serialized feature ID directly from raw properties without constructing
 * the full domain object (useful for fast linear scans in `findFeatureById`).
 */
export function getRawFeatureId(layerId: LayerId, raw: Record<string, unknown>): string {
  switch (layerId) {
    case 'council-car-parks': {
      const name = cleanString(raw.NAME) ?? 'Council Car Park';
      return `council-${raw.OBJECTID_1 ?? raw.OBJECTID ?? name}`;
    }
    case 'private-car-parks': {
      const name = cleanString(raw.Name) ?? 'Car Park';
      return `private-${raw.OBJECTID ?? raw.Id ?? name}`;
    }
    case 'parking-meters': {
      const machineNumber = cleanString(raw.MACHINENUMBER);
      return `meter-${raw.OBJECTID ?? machineNumber ?? 'unknown'}`;
    }
    case 'disabled-bays': {
      const sourceId = cleanString(raw.sourceId) ?? cleanString(raw.osmId) ?? 'unknown';
      return `disabled-bay-${sourceId.replace(/\//g, '-')}`;
    }
    case 'park-and-ride': {
      const name = cleanString(raw.Location) ?? 'Park & Ride Site';
      return `pnr-${raw.FID ?? name}`;
    }
    case 'ev-chargers': {
      const ocmId = cleanNumber(raw.ocmId);
      const name = cleanString(raw.name) ?? 'EV Charging Station';
      return `ev-${ocmId ?? normalizeMatchKey(name) ?? 'unknown'}`;
    }
    case 'lez-zone':
      return `lez-${raw.OBJECTID ?? 1}`;
  }
}

/**
 * Normalizes a raw ArcGIS/OSM/OCM GeoJSON feature into a strongly typed domain model.
 */
export function normalizeFeature(
  layerId: LayerId,
  raw: Record<string, unknown>,
  coordinates: [number, number] | null,
): ParkingFeature {
  switch (layerId) {
    case 'council-car-parks': {
      const name = cleanString(raw.NAME) ?? 'Council Car Park';
      const id = `council-${raw.OBJECTID_1 ?? raw.OBJECTID ?? name}`;
      const rawType = cleanString(raw.TYPE);
      const rawWorktext = cleanString(raw.WORKTEXT);
      const isMultiStorey = Boolean(
        rawWorktext?.toLowerCase().includes('multi') || raw._isMscpMatch,
      );
      const controlType =
        isMultiStorey && rawType ? `Multi-Storey · ${rawType}` : rawType ?? rawWorktext;
      const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(raw);
      const carPark: CarPark = {
        kind: 'car_park',
        id,
        layerId,
        name,
        coordinates,
        address: cleanString(raw.Address) ?? cleanString(raw.LOCATION),
        postcode: cleanString(raw.Postcode),
        operator: cleanString(raw.Operator) ?? 'Glasgow City Council',
        ownership: 'Council',
        controlType,
        nearbyLandmarks: cleanString(raw.WHATS_LOCA),
        totalCapacity,
        disabledSpaces,
        evSpaces,
        infoUrl: cleanString(raw.HYPERLINK),
        normalizedMatchKey: normalizeMatchKey(name),
      };
      return carPark;
    }

    case 'private-car-parks': {
      const name = cleanString(raw.Name) ?? 'Car Park';
      const id = `private-${raw.OBJECTID ?? raw.Id ?? name}`;
      const rawOwnership = cleanString(raw.Ownership)?.toLowerCase();
      const ownership: CarPark['ownership'] =
        rawOwnership === 'private'
          ? 'Private'
          : rawOwnership === 'public'
            ? 'Public'
            : 'Unknown';

      const { totalCapacity, disabledSpaces, evSpaces } = cleanCarParkCapacities(raw);
      const carPark: CarPark = {
        kind: 'car_park',
        id,
        layerId,
        name,
        coordinates,
        address: cleanString(raw.Address),
        postcode: cleanString(raw.Postcode),
        operator: cleanString(raw.Operator),
        ownership,
        controlType: 'Multi-Storey Car Park',
        nearbyLandmarks: null,
        totalCapacity,
        disabledSpaces,
        evSpaces,
        infoUrl: null,
        normalizedMatchKey: normalizeMatchKey(name),
      };
      return carPark;
    }

    case 'parking-meters': {
      const street = cleanString(raw.STREET);
      const machineNumber = cleanString(raw.MACHINENUMBER);
      const name = street
        ? `Parking Meter (${street})`
        : machineNumber
          ? `Parking Meter #${machineNumber}`
          : 'Parking Meter';

      const meter: ParkingMeter = {
        kind: 'parking_meter',
        id: `meter-${raw.OBJECTID ?? machineNumber ?? 'unknown'}`,
        layerId,
        name,
        coordinates,
        street,
        location: cleanString(raw.LOCATION),
        sideOfStreet: cleanString(raw.SIDEOFSTREET),
        zone: cleanString(raw.ZONE),
        machineNumber,
        model: cleanString(raw.MODEL),
      };
      return meter;
    }

    case 'disabled-bays': {
      const isCouncil = cleanString(raw.source)?.toLowerCase() === 'council';
      return normalizeDisabledBay(
        layerId,
        'disabled-bay-',
        raw,
        coordinates,
        isCouncil,
        isCouncil ? 'Glasgow City Centre' : 'Greater Glasgow',
      );
    }

    case 'park-and-ride': {
      const name = cleanString(raw.Location) ?? 'Park & Ride Site';
      const site: ParkAndRideSite = {
        kind: 'park_and_ride',
        id: `pnr-${raw.FID ?? name}`,
        layerId,
        name,
        coordinates,
        status: cleanString(raw.Status) ?? 'Current',
      };
      return site;
    }

    case 'ev-chargers': {
      const ocmId = cleanNumber(raw.ocmId);
      const name = cleanString(raw.name) ?? 'EV Charging Station';
      const rawTier = cleanString(raw.powerTier);
      const powerTier: EvPowerTier =
        rawTier === 'ultra-rapid' ||
        rawTier === 'rapid' ||
        rawTier === 'fast' ||
        rawTier === 'slow'
          ? rawTier
          : 'unknown';

      let connectors: EvConnector[] = [];
      if (typeof raw.connectorsJson === 'string' && raw.connectorsJson.length > 0) {
        try {
          const parsed = JSON.parse(raw.connectorsJson) as unknown;
          if (Array.isArray(parsed)) {
            connectors = parsed
              .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
              .map((c) => ({
                type: cleanString(c.type) ?? 'Standard Connector',
                powerKw: cleanNumber(c.powerKw),
                quantity: cleanNumber(c.quantity),
                currentType: cleanString(c.currentType),
              }));
          }
        } catch {
          // ignore malformed connector payload
        }
      }

      const rawOp = raw.isOperational;
      const isOperational = rawOp === false || rawOp === 'false' ? false : true;

      const charger: EvChargerSite = {
        kind: 'ev_charger',
        id: `ev-${ocmId ?? normalizeMatchKey(name) ?? 'unknown'}`,
        layerId,
        name,
        coordinates,
        ocmId,
        address: cleanString(raw.address),
        postcode: cleanString(raw.postcode),
        operator: cleanString(raw.operator),
        usageType: cleanString(raw.usageType),
        usageCost: cleanString(raw.usageCost),
        status: cleanString(raw.status),
        isOperational,
        numberOfPoints: cleanNumber(raw.numberOfPoints),
        maxPowerKw: cleanNumber(raw.maxPowerKw),
        powerTier,
        connectors,
        connectorsSummary: cleanString(raw.connectorsSummary),
        accessComments: cleanString(raw.accessComments),
        infoUrl: cleanString(raw.infoUrl),
        operatorUrl: cleanString(raw.operatorUrl),
        lastVerified: cleanString(raw.lastVerified),
      };
      return charger;
    }

    case 'lez-zone': {
      const rawArea = cleanNumber(raw['SHAPE.AREA']) ?? cleanNumber(raw.Shape__Area);
      const areaSqKm = rawArea ? Number((rawArea / 1_000_000).toFixed(2)) : null;
      const zone: ParkingZone = {
        kind: 'parking_zone',
        id: `lez-${raw.OBJECTID ?? 1}`,
        layerId,
        name: 'Glasgow Low Emission Zone (LEZ)',
        coordinates,
        zoneType: 'Low Emission Zone',
        areaSqKm,
        description:
          'Active 24/7 across Glasgow City Centre. Non-compliant vehicles entering this boundary face penalty charges.',
        infoUrl: 'https://www.glasgow.gov.uk/LEZ',
      };
      return zone;
    }
  }
}
