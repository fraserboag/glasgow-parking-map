import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Zap } from 'lucide-react';
import { FeatureDetailPanel } from './components/FeatureDetailPanel';
import { LayerSidebar } from './components/LayerSidebar';
import { NearestCarParksCard } from './components/NearestCarParksCard';
import { ParkingMap } from './components/ParkingMap';
import { SearchBar } from './components/SearchBar';
import { WheelchairIcon } from './components/WheelchairIcon';
import { PARKING_LAYERS } from './config/layers';
import { GLASGOW_LANDMARKS } from './config/landmarks';
import { useParkingLayers } from './hooks/useParkingLayers';
import type { CarPark, GeocodeResult, ParkingFeature } from './types/parking';
import {
  buildCarParkCatalog,
  countCarParksWithFacilities,
  findFeatureById,
  hasPolygonFeatures,
  isFeatureVisible,
  isPointInsidePolygons,
  sortNearestCarParks,
} from './utils/spatial';
import {
  buildShareUrl,
  inferLayerIdFromFeatureId,
  readInitialMapParams,
  syncUrlState,
} from './utils/urlState';

const DEFAULT_PAGE_TITLE = 'Glasgow Parking Map | Car Parks, Parking Meters & LEZ';
const DEFAULT_VISIBLE_LAYER_IDS = PARKING_LAYERS.filter((l) => l.defaultVisible).map((l) => l.id);

export function App() {
  const initialParams = useRef(readInitialMapParams()).current;
  const initialSharedId = initialParams.featureId;
  const initialSharedLayer = initialSharedId ? inferLayerIdFromFeatureId(initialSharedId) : null;
  const initialLandmark = useRef(
    initialParams.landmarkId
      ? GLASGOW_LANDMARKS.find((l) => l.id === initialParams.landmarkId) ?? null
      : null,
  ).current;

  const {
    visibility,
    layerData,
    loadStates,
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
  } = useParkingLayers({
    exactLayers: initialParams.layers.length > 0 ? initialParams.layers : undefined,
    extraLayer: initialSharedLayer,
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [selectedFeature, setSelectedFeature] = useState<ParkingFeature | null>(null);

  const [flyToTarget, setFlyToTarget] = useState<{
    lng: number;
    lat: number;
    zoom?: number;
  } | null>(() => {
    if (initialSharedId) return null;
    if (initialLandmark) {
      return {
        lng: initialLandmark.coordinates[0],
        lat: initialLandmark.coordinates[1],
        zoom: 15,
      };
    }
    if (initialParams.viewport) {
      return initialParams.viewport;
    }
    return null;
  });
  const [searchMarker, setSearchMarker] = useState<[number, number] | null>(() =>
    !initialSharedId && initialLandmark ? initialLandmark.coordinates : null,
  );
  const [referencePoint, setReferencePoint] = useState<{
    coords: [number, number];
    label: string;
  } | null>(() =>
    !initialSharedId && initialLandmark
      ? { coords: initialLandmark.coordinates, label: initialLandmark.name }
      : null,
  );
  const [showNearestCard, setShowNearestCard] = useState(
    () => !initialSharedId && Boolean(initialLandmark),
  );

  const [userLocation, setUserLocation] = useState<{ lng: number; lat: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const locateErrorTimerRef = useRef<number | null>(null);
  const restoredSelectedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (locateErrorTimerRef.current !== null) {
        window.clearTimeout(locateErrorTimerRef.current);
      }
    };
  }, []);

  // Memoize deduplicated car park catalog + LEZ classification once per layerData change
  const carParkCatalog = useMemo(() => buildCarParkCatalog(layerData), [layerData]);

  // Sort nearest car parks only when the Nearest Car Parks card is visible
  const carParkItems = useMemo(() => {
    if (!showNearestCard || !referencePoint) return [];
    return sortNearestCarParks(carParkCatalog, referencePoint.coords);
  }, [carParkCatalog, referencePoint, showNearestCard]);

  // Resolve LEZ status for the currently selected car park or parking meter
  const selectedFeatureInsideLez = useMemo(() => {
    if (
      !selectedFeature ||
      (selectedFeature.kind !== 'car_park' && selectedFeature.kind !== 'parking_meter')
    ) {
      return null;
    }
    if (selectedFeature.kind === 'car_park') {
      const match = carParkCatalog.find((entry) => entry.carPark.id === selectedFeature.id);
      if (match) return match.insideLez;
    }
    const lezFc = layerData['lez-zone'];
    if (!selectedFeature.coordinates || !hasPolygonFeatures(lezFc)) return null;
    return isPointInsidePolygons(selectedFeature.coordinates, lezFc);
  }, [carParkCatalog, layerData, selectedFeature]);

  // Count EV-equipped and/or Blue Badge car parks in each car park layer (for sidebar indicator)
  const filteredCarParkCounts = useMemo(() => {
    const facilities = {
      ev: visibility['ev-chargers'],
      disabled: visibility['disabled-bays'],
    };
    return {
      'council-car-parks': countCarParksWithFacilities(layerData['council-car-parks'], facilities),
      'private-car-parks': countCarParksWithFacilities(layerData['private-car-parks'], facilities),
    };
  }, [layerData, visibility]);

  // Restore shared ?id=<id> from URL once its layer data has loaded, and fly directly to it
  useEffect(() => {
    if (restoredSelectedRef.current || !initialSharedId) return;

    const matched = findFeatureById(layerData, initialSharedId);
    if (matched) {
      restoredSelectedRef.current = true;
      setSelectedFeature(matched);
      if (matched.coordinates) {
        setFlyToTarget({
          lng: matched.coordinates[0],
          lat: matched.coordinates[1],
          zoom: matched.kind === 'parking_zone' ? 13.5 : 16,
        });
      }
      return;
    }

    if (
      initialSharedLayer &&
      (loadStates[initialSharedLayer].status === 'loaded' ||
        loadStates[initialSharedLayer].status === 'error')
    ) {
      restoredSelectedRef.current = true;
    }
  }, [initialSharedId, initialSharedLayer, layerData, loadStates]);

  // Deselect the active feature if its layer is deselected and it is no longer visible on the map
  useEffect(() => {
    if (selectedFeature && !isFeatureVisible(selectedFeature, visibility)) {
      setSelectedFeature(null);
    }
  }, [selectedFeature, visibility]);

  // Update document title when inspecting a specific feature
  useEffect(() => {
    document.title = selectedFeature
      ? `${selectedFeature.name} | Glasgow Parking Map`
      : DEFAULT_PAGE_TITLE;
  }, [selectedFeature]);

  // Sync selected feature and non-default layers back to the URL (after initial ?id= restoration)
  useEffect(() => {
    if (initialSharedId && !restoredSelectedRef.current) return;
    const activeLayers = PARKING_LAYERS.filter((l) => visibility[l.id]).map((l) => l.id);
    syncUrlState({
      featureId: selectedFeature?.id ?? null,
      activeLayers,
      defaultLayers: DEFAULT_VISIBLE_LAYER_IDS,
    });
  }, [initialSharedId, selectedFeature, visibility]);

  const handleSelectLocation = useCallback((result: GeocodeResult) => {
    setFlyToTarget({
      lng: result.lng,
      lat: result.lat,
      zoom: 15,
    });
    setSearchMarker([result.lng, result.lat]);
    setReferencePoint({
      coords: [result.lng, result.lat],
      label: result.shortName,
    });
    setShowNearestCard(true);
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchMarker(null);
    setReferencePoint(null);
    setShowNearestCard(false);
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      setLocateError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setLocateError(null);
    if (locateErrorTimerRef.current !== null) {
      window.clearTimeout(locateErrorTimerRef.current);
      locateErrorTimerRef.current = null;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lng: pos.coords.longitude, lat: pos.coords.latitude };
        setUserLocation(coords);
        setSearchMarker(null);
        setFlyToTarget({ ...coords, zoom: 15 });
        setReferencePoint({
          coords: [coords.lng, coords.lat],
          label: 'your location',
        });
        setShowNearestCard(true);
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        setLocateError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied.'
            : 'Unable to determine your location.',
        );
        if (locateErrorTimerRef.current !== null) {
          window.clearTimeout(locateErrorTimerRef.current);
        }
        locateErrorTimerRef.current = window.setTimeout(() => {
          setLocateError(null);
          locateErrorTimerRef.current = null;
        }, 4000);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  const handleSelectFeature = useCallback((feature: ParkingFeature | null) => {
    restoredSelectedRef.current = true;
    setSelectedFeature(feature);
  }, []);

  const handleSelectLandmark = useCallback(
    (landmark: { name: string; lng: number; lat: number }) => {
      restoredSelectedRef.current = true;
      setLocateError(null);
      setSelectedFeature(null);
      setSearchMarker([landmark.lng, landmark.lat]);
      setReferencePoint({
        coords: [landmark.lng, landmark.lat],
        label: landmark.name,
      });
      setFlyToTarget({
        lng: landmark.lng,
        lat: landmark.lat,
        zoom: 15,
      });
      setShowNearestCard(true);
    },
    [],
  );

  const handleSelectCarPark = useCallback(
    (carPark: CarPark) => {
      restoredSelectedRef.current = true;
      ensureLayerVisible(carPark.layerId);
      setSelectedFeature(carPark);
      if (carPark.coordinates) {
        setFlyToTarget({
          lng: carPark.coordinates[0],
          lat: carPark.coordinates[1],
          zoom: 16,
        });
      }
    },
    [ensureLayerVisible],
  );

  const getFeatureShareUrl = useCallback(
    (feature: ParkingFeature) => buildShareUrl(feature.id),
    [],
  );

  const activeLayerCount =
    PARKING_LAYERS.filter((layer) => visibility[layer.id]).length + (showLandmarks ? 1 : 0);

  const carParksOff = !visibility['council-car-parks'] && !visibility['private-car-parks'];
  const activeFacilityFilterLabel =
    !isSidebarOpen && carParksOff && (visibility['ev-chargers'] || visibility['disabled-bays'])
      ? visibility['ev-chargers'] && visibility['disabled-bays']
        ? 'Showing EV & Blue Badge car parks'
        : visibility['ev-chargers']
          ? 'Showing EV-equipped car parks'
          : 'Showing Blue Badge car parks'
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-100">
      <LayerSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        visibility={visibility}
        loadStates={loadStates}
        filteredCarParkCounts={filteredCarParkCounts}
        onToggleLayer={toggleLayer}
        onRetryLayer={retryLayer}
        showLandmarks={showLandmarks}
        onToggleLandmarks={() => setShowLandmarks((prev) => !prev)}
      />

      <main className="relative h-full w-full overflow-hidden">
        {/* Floating toolbar: Layers button (top-left) and Search + Locate (top-center on desktop) */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 px-3 sm:left-4 sm:right-14 sm:top-4 sm:px-0 md:right-4">
          <div className="relative flex items-start gap-2 md:block">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open map layers"
              aria-expanded={isSidebarOpen}
              aria-hidden={isSidebarOpen}
              tabIndex={isSidebarOpen ? -1 : 0}
              className="pointer-events-auto flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 text-sm font-semibold text-slate-800 shadow-md transition hover:border-brand-border hover:bg-brand-soft hover:text-brand md:backdrop-blur"
            >
              <Layers className="h-4 w-4 text-brand" />
              <span className="hidden sm:inline">Layers</span>
              <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-xs font-bold text-brand">
                {activeLayerCount}
              </span>
            </button>

            <div className="pointer-events-auto min-w-0 flex-1 max-w-md md:absolute md:left-1/2 md:top-0 md:w-full md:-translate-x-1/2">
              <SearchBar
                onSelectLocation={handleSelectLocation}
                onLocateMe={handleLocateMe}
                onClear={handleClearSearch}
                isLocating={isLocating}
                locateError={locateError}
              />
            </div>
          </div>

          {activeFacilityFilterLabel && (
            <div className="mt-2 flex justify-start md:justify-center">
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-border hover:bg-brand-soft hover:text-brand md:backdrop-blur"
              >
                {visibility['ev-chargers'] && (
                  <Zap className="h-3 w-3 shrink-0 fill-current text-[#0D7A67]" aria-hidden="true" />
                )}
                {visibility['disabled-bays'] && (
                  <WheelchairIcon className="h-3 w-3 shrink-0 text-[#1987BD]" aria-hidden="true" />
                )}
                <span>{activeFacilityFilterLabel}</span>
              </button>
            </div>
          )}
        </div>

        <ParkingMap
          visibility={visibility}
          showLandmarks={showLandmarks}
          layerData={layerData}
          selectedFeature={selectedFeature}
          onSelectFeature={handleSelectFeature}
          onSelectLandmark={handleSelectLandmark}
          flyToTarget={flyToTarget}
          searchMarker={searchMarker}
          userLocation={userLocation}
        />

        {showNearestCard && referencePoint && (
          <NearestCarParksCard
            referenceLabel={referencePoint.label}
            items={carParkItems}
            isSidebarOpen={isSidebarOpen}
            hasSelectedFeature={Boolean(selectedFeature)}
            onSelectCarPark={handleSelectCarPark}
            onClose={() => setShowNearestCard(false)}
          />
        )}

        <FeatureDetailPanel
          feature={selectedFeature}
          insideLez={selectedFeatureInsideLez}
          getShareUrl={getFeatureShareUrl}
          onClose={() => handleSelectFeature(null)}
        />
      </main>
    </div>
  );
}

export default App;
