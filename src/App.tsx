import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { FeatureDetailPanel } from './components/FeatureDetailPanel';
import { LayerSidebar } from './components/LayerSidebar';
import { NearestCarParksCard } from './components/NearestCarParksCard';
import { ParkingGuideModal, type PopularCarParkSpec } from './components/ParkingGuideModal';
import { ParkingMap } from './components/ParkingMap';
import { QuickFilterBar } from './components/QuickFilterBar';
import { SearchBar } from './components/SearchBar';
import { GLASGOW_CENTER, GLASGOW_DEFAULT_ZOOM, PARKING_LAYERS } from './config/layers';
import { useParkingLayers } from './hooks/useParkingLayers';
import type { CarPark, GeocodeResult, LayerId, ParkingFeature, QuickFilterId } from './types/parking';
import { findCarParkByMatch, findFeatureById, getCarParkList } from './utils/spatial';
import {
  buildShareUrl,
  inferLayerIdFromFeatureId,
  readUrlState,
  writeUrlState,
} from './utils/urlState';

const DEFAULT_PAGE_TITLE = 'Glasgow Parking Map | Car Parks, On-Street Bays & LEZ';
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
    liveByMatchKey,
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
  } = useParkingLayers(initialUrlState.layers);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [activeFilter, setActiveFilter] = useState<QuickFilterId>(
    initialUrlState.filter ?? 'all',
  );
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
  const restoredSelectedRef = useRef(false);

  // Build deduplicated car park list (used by Nearest Car Parks card)
  const carParkItems = useMemo(
    () => getCarParkList(layerData, activeFilter, referencePoint?.coords ?? null),
    [activeFilter, layerData, referencePoint],
  );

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
      const featureWithLive =
        matched.kind === 'car_park'
          ? (() => {
              const liveStatus =
                liveByMatchKey.get(matched.id) ??
                liveByMatchKey.get(matched.normalizedMatchKey);
              return liveStatus ? { ...matched, liveStatus } : matched;
            })()
          : matched;

      setSelectedFeature(featureWithLive);
      if (featureWithLive.coordinates) {
        setFlyToTarget({
          lng: featureWithLive.coordinates[0],
          lat: featureWithLive.coordinates[1],
          zoom: featureWithLive.kind === 'parking_zone' ? 13.5 : 16,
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
  }, [initialUrlState.selectedId, layerData, liveByMatchKey, loadStates]);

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
      activeFilter === 'all' &&
      !effectiveSelectedId
    ) {
      return;
    }

    writeUrlState({
      lat: viewport.lat,
      lng: viewport.lng,
      zoom: viewport.zoom,
      layers: activeLayers,
      filter: activeFilter,
      selectedId: effectiveSelectedId,
    });
  }, [
    activeFilter,
    hasInitialUrlParams,
    initialUrlState.selectedId,
    selectedFeature?.id,
    viewport,
    visibility,
  ]);

  const handleSelectFilter = useCallback(
    (filter: QuickFilterId) => {
      setActiveFilter(filter);
      if (filter === 'outside-lez') {
        ensureLayerVisible('lez-zone');
      } else if (filter === 'multi-storey') {
        ensureLayerVisible('council-car-parks');
        ensureLayerVisible('private-car-parks');
      } else if (filter === 'ev') {
        ensureLayerVisible('ev-chargers');
        ensureLayerVisible('council-car-parks');
        ensureLayerVisible('private-car-parks');
      }
    },
    [ensureLayerVisible],
  );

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
        window.setTimeout(() => setLocateError(null), 4000);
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
      const liveStatus =
        liveByMatchKey.get(carPark.id) ?? liveByMatchKey.get(carPark.normalizedMatchKey);
      setSelectedFeature(liveStatus ? { ...carPark, liveStatus } : carPark);
      if (carPark.coordinates) {
        setFlyToTarget({
          lng: carPark.coordinates[0],
          lat: carPark.coordinates[1],
          zoom: 16,
        });
      }
    },
    [ensureLayerVisible, liveByMatchKey],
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
        filter: activeFilter,
        selectedId: feature.id,
      });
    },
    [activeFilter, viewport.lat, viewport.lng, viewport.zoom, visibility],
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
        if (
          activeFilter !== 'all' &&
          !carParkItems.some((item) => item.carPark.id === matched.id)
        ) {
          setActiveFilter('all');
        }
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
    [activeFilter, carParkItems, ensureLayerVisible, handleSelectCarPark, layerData],
  );

  // Resolve a popular car park selection if its layer was still loading when clicked
  useEffect(() => {
    if (!pendingPopularCarPark) return;

    const matched = findCarParkByMatch(layerData, pendingPopularCarPark);
    if (matched) {
      setPendingPopularCarPark(null);
      if (
        activeFilter !== 'all' &&
        !carParkItems.some((item) => item.carPark.id === matched.id)
      ) {
        setActiveFilter('all');
      }
      handleSelectCarPark(matched);
      return;
    }

    const layerStatus = loadStates[pendingPopularCarPark.layerId]?.status;
    if (layerStatus === 'loaded' || layerStatus === 'error') {
      setPendingPopularCarPark(null);
    }
  }, [activeFilter, carParkItems, handleSelectCarPark, layerData, loadStates, pendingPopularCarPark]);

  const activeLayerCount = Object.values(visibility).filter(Boolean).length;

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-100">
      <LayerSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        visibility={visibility}
        loadStates={loadStates}
        onToggleLayer={toggleLayer}
        onRetryLayer={retryLayer}
        showLandmarks={showLandmarks}
        onToggleLandmarks={() => setShowLandmarks((prev) => !prev)}
        onOpenGuide={() => setIsGuideOpen(true)}
      />

      <main className="relative flex-1 overflow-hidden">
        {/* Top-left floating toolbar: Layer drawer, Search, Locate + Quick Filters */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex flex-col gap-2 sm:left-4 sm:right-14 sm:top-4">
          <div className="flex items-start gap-2 px-3 sm:px-0">
            {!isSidebarOpen && (
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                aria-label="Open map layers"
                className="pointer-events-auto flex h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-800 shadow-md backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <Layers className="h-4 w-4 text-blue-700" />
                <span className="hidden sm:inline">Layers</span>
                <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                  {activeLayerCount}
                </span>
              </button>
            )}

            <div className="pointer-events-auto min-w-0 flex-1 max-w-md">
              <SearchBar
                onSelectLocation={handleSelectLocation}
                onLocateMe={handleLocateMe}
                onClear={handleClearSearch}
                isLocating={isLocating}
                locateError={locateError}
              />
            </div>
          </div>

          <div className="pointer-events-auto w-full sm:w-fit sm:max-w-full">
            <QuickFilterBar activeFilter={activeFilter} onSelectFilter={handleSelectFilter} />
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
          activeFilter={activeFilter}
          liveByMatchKey={liveByMatchKey}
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
