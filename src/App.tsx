import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { FeatureDetailPanel } from './components/FeatureDetailPanel';
import { LayerSidebar } from './components/LayerSidebar';
import { NearestCarParksCard } from './components/NearestCarParksCard';
import { ParkingGuideModal, type PopularCarParkSpec } from './components/ParkingGuideModal';
import { ParkingMap } from './components/ParkingMap';
import { SearchBar } from './components/SearchBar';
import { GLASGOW_CENTER, GLASGOW_DEFAULT_ZOOM, PARKING_LAYERS } from './config/layers';
import { useParkingLayers } from './hooks/useParkingLayers';
import type { CarPark, GeocodeResult, LayerId, ParkingFeature } from './types/parking';
import {
  countCarParksWithFacilities,
  findCarParkByMatch,
  findFeatureById,
  getCarParkList,
  isFeatureVisible,
} from './utils/spatial';
import {
  buildShareUrl,
  inferLayerIdFromFeatureId,
  readUrlState,
  writeUrlState,
} from './utils/urlState';

const DEFAULT_PAGE_TITLE = 'Glasgow Parking Map | Car Parks, Parking Meters & LEZ';
const DEFAULT_VISIBLE_LAYER_IDS = PARKING_LAYERS.filter((l) => l.defaultVisible)
  .map((l) => l.id)
  .sort();

export function App() {
  const initialUrlState = useRef(readUrlState()).current;
  const hasInitialUrlParams = useRef(
    typeof window !== 'undefined' && window.location.search.length > 0,
  ).current;

  const {
    visibility,
    layerData,
    loadStates,
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
  } = useParkingLayers(initialUrlState.layers);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(initialUrlState.landmarks ?? true);
  const [selectedFeature, setSelectedFeature] = useState<ParkingFeature | null>(null);

  const [viewport, setViewport] = useState({
    lng: initialUrlState.lng ?? GLASGOW_CENTER[0],
    lat: initialUrlState.lat ?? GLASGOW_CENTER[1],
    zoom: initialUrlState.zoom ?? GLASGOW_DEFAULT_ZOOM,
  });

  const [flyToTarget, setFlyToTarget] = useState<{
    lng: number;
    lat: number;
    zoom?: number;
  } | null>(null);
  const [searchMarker, setSearchMarker] = useState<[number, number] | null>(null);
  const [referencePoint, setReferencePoint] = useState<{
    coords: [number, number];
    label: string;
  } | null>(null);
  const [showNearestCard, setShowNearestCard] = useState(false);
  const [pendingPopularCarPark, setPendingPopularCarPark] =
    useState<PopularCarParkSpec | null>(null);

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

  // Build deduplicated car park list only when the Nearest Car Parks card is visible
  const carParkItems = useMemo(() => {
    if (!showNearestCard || !referencePoint) return [];
    return getCarParkList(layerData, referencePoint.coords);
  }, [layerData, referencePoint, showNearestCard]);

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

  // Ensure the layer for a deep-linked ?selected=<id> feature is enabled and loaded
  useEffect(() => {
    if (!initialUrlState.selectedId) return;
    const inferredLayer = inferLayerIdFromFeatureId(initialUrlState.selectedId);
    if (inferredLayer) {
      ensureLayerVisible(inferredLayer);
    }
  }, [ensureLayerVisible, initialUrlState.selectedId]);

  // Restore ?selected=<id> from URL once its layer data has loaded, and fly directly to it
  useEffect(() => {
    if (restoredSelectedRef.current || !initialUrlState.selectedId) return;

    const matched = findFeatureById(layerData, initialUrlState.selectedId);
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

    const inferredLayer = inferLayerIdFromFeatureId(initialUrlState.selectedId);
    if (
      inferredLayer &&
      (loadStates[inferredLayer].status === 'loaded' ||
        loadStates[inferredLayer].status === 'error')
    ) {
      restoredSelectedRef.current = true;
    }
  }, [initialUrlState.selectedId, layerData, loadStates]);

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

  // Sync map state to shareable URL query parameters (keeping '/' clean on initial default load)
  useEffect(() => {
    const activeLayers = (Object.keys(visibility) as LayerId[]).filter((id) => visibility[id]);
    const pendingSelectedId =
      !restoredSelectedRef.current && initialUrlState.selectedId
        ? initialUrlState.selectedId
        : undefined;
    const effectiveSelectedId = selectedFeature?.id ?? pendingSelectedId;

    const isDefaultViewport =
      Math.abs(viewport.lat - GLASGOW_CENTER[1]) < 0.0002 &&
      Math.abs(viewport.lng - GLASGOW_CENTER[0]) < 0.0002 &&
      Math.abs(viewport.zoom - GLASGOW_DEFAULT_ZOOM) < 0.05;
    const sortedActiveLayers = [...activeLayers].sort();
    const isDefaultLayers =
      sortedActiveLayers.length === DEFAULT_VISIBLE_LAYER_IDS.length &&
      sortedActiveLayers.every((id, idx) => id === DEFAULT_VISIBLE_LAYER_IDS[idx]);

    if (
      !hasInitialUrlParams &&
      isDefaultViewport &&
      isDefaultLayers &&
      showLandmarks &&
      !effectiveSelectedId
    ) {
      return;
    }

    writeUrlState({
      lat: viewport.lat,
      lng: viewport.lng,
      zoom: viewport.zoom,
      layers: activeLayers,
      landmarks: showLandmarks,
      selectedId: effectiveSelectedId,
    });
  }, [
    hasInitialUrlParams,
    initialUrlState.selectedId,
    selectedFeature?.id,
    showLandmarks,
    viewport,
    visibility,
  ]);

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
    (feature: ParkingFeature) => {
      const activeLayers = (Object.keys(visibility) as LayerId[]).filter((id) => visibility[id]);
      const shareLayers = activeLayers.includes(feature.layerId)
        ? activeLayers
        : [...activeLayers, feature.layerId];
      return buildShareUrl({
        lat: feature.coordinates ? feature.coordinates[1] : viewport.lat,
        lng: feature.coordinates ? feature.coordinates[0] : viewport.lng,
        zoom: feature.coordinates ? (feature.kind === 'parking_zone' ? 13.5 : 16) : viewport.zoom,
        layers: shareLayers,
        landmarks: showLandmarks,
        selectedId: feature.id,
      });
    },
    [showLandmarks, viewport.lat, viewport.lng, viewport.zoom, visibility],
  );

  const handleSelectPopularCarPark = useCallback(
    (target: PopularCarParkSpec) => {
      ensureLayerVisible(target.layerId);
      setSearchMarker(null);
      setReferencePoint(null);
      setShowNearestCard(false);

      const matched = findCarParkByMatch(layerData, target);
      if (matched) {
        setPendingPopularCarPark(null);
        handleSelectCarPark(matched);
        return;
      }

      // Layer hasn't finished loading yet; fly to the area and select once data arrives
      setPendingPopularCarPark(target);
      setFlyToTarget({
        lng: target.coords[0],
        lat: target.coords[1],
        zoom: 16,
      });
    },
    [ensureLayerVisible, handleSelectCarPark, layerData],
  );

  // Resolve a popular car park selection if its layer was still loading when clicked
  useEffect(() => {
    if (!pendingPopularCarPark) return;

    const matched = findCarParkByMatch(layerData, pendingPopularCarPark);
    if (matched) {
      setPendingPopularCarPark(null);
      handleSelectCarPark(matched);
      return;
    }

    const layerStatus = loadStates[pendingPopularCarPark.layerId]?.status;
    if (layerStatus === 'loaded' || layerStatus === 'error') {
      setPendingPopularCarPark(null);
    }
  }, [handleSelectCarPark, layerData, loadStates, pendingPopularCarPark]);

  const activeLayerCount =
    PARKING_LAYERS.filter((layer) => visibility[layer.id]).length + (showLandmarks ? 1 : 0);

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
        onOpenGuide={() => setIsGuideOpen(true)}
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
        </div>

        <ParkingMap
          initialCenter={
            initialUrlState.lng !== undefined && initialUrlState.lat !== undefined
              ? [initialUrlState.lng, initialUrlState.lat]
              : undefined
          }
          initialZoom={initialUrlState.zoom}
          visibility={visibility}
          showLandmarks={showLandmarks}
          layerData={layerData}
          selectedFeature={selectedFeature}
          onSelectFeature={handleSelectFeature}
          onViewportChange={setViewport}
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
          getShareUrl={getFeatureShareUrl}
          onClose={() => handleSelectFeature(null)}
        />
      </main>

      <ParkingGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onSelectPopularCarPark={handleSelectPopularCarPark}
      />
    </div>
  );
}

export default App;
