import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Layers, Link2, List } from 'lucide-react';
import { CarParkListModal } from './components/CarParkListModal';
import { FeatureDetailPanel } from './components/FeatureDetailPanel';
import { LayerSidebar } from './components/LayerSidebar';
import { NearestCarParksCard } from './components/NearestCarParksCard';
import { ParkingMap } from './components/ParkingMap';
import { QuickFilterBar } from './components/QuickFilterBar';
import { SearchBar } from './components/SearchBar';
import { GLASGOW_CENTER, GLASGOW_DEFAULT_ZOOM } from './config/layers';
import { useParkingLayers } from './hooks/useParkingLayers';
import type { CarPark, GeocodeResult, LayerId, ParkingFeature, QuickFilterId } from './types/parking';
import { getCarParkList } from './utils/spatial';
import { readUrlState, writeUrlState } from './utils/urlState';

export function App() {
  const initialUrlState = useRef(readUrlState()).current;

  const {
    visibility,
    layerData,
    loadStates,
    liveByMatchKey,
    isLiveEnabled,
    toggleLayer,
    ensureLayerVisible,
    retryLayer,
    refreshVisibleLayers,
  } = useParkingLayers(initialUrlState.layers);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [activeFilter, setActiveFilter] = useState<QuickFilterId>(
    initialUrlState.filter ?? 'all',
  );
  const [selectedFeature, setSelectedFeature] = useState<ParkingFeature | null>(null);
  const [isListOpen, setIsListOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [viewport, setViewport] = useState({
    lng: initialUrlState.lng ?? GLASGOW_CENTER[0],
    lat: initialUrlState.lat ?? GLASGOW_CENTER[1],
    zoom: initialUrlState.zoom ?? GLASGOW_DEFAULT_ZOOM,
  });

  const [flyToTarget, setFlyToTarget] = useState<{
    lng: number;
    lat: number;
    zoom?: number;
    label?: string;
  } | null>(null);
  const [referencePoint, setReferencePoint] = useState<{
    coords: [number, number];
    label: string;
  } | null>(null);
  const [showNearestCard, setShowNearestCard] = useState(false);

  const [userLocation, setUserLocation] = useState<{ lng: number; lat: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const restoredSelectedRef = useRef(false);

  // Build deduplicated car park list (used by both Nearest Car Parks card & Accessible List View)
  const carParkItems = useMemo(
    () => getCarParkList(layerData, activeFilter, referencePoint?.coords ?? null),
    [activeFilter, layerData, referencePoint],
  );

  // Restore ?selected=<id> from URL once car park data has loaded
  useEffect(() => {
    if (restoredSelectedRef.current || !initialUrlState.selectedId) return;
    const match = carParkItems.find((item) => item.carPark.id === initialUrlState.selectedId);
    if (match) {
      restoredSelectedRef.current = true;
      const liveStatus =
        liveByMatchKey.get(match.carPark.id) ??
        liveByMatchKey.get(match.carPark.normalizedMatchKey);
      setSelectedFeature(liveStatus ? { ...match.carPark, liveStatus } : match.carPark);
    }
  }, [carParkItems, initialUrlState.selectedId, liveByMatchKey]);

  // Sync map state to shareable URL query parameters
  useEffect(() => {
    const activeLayers = (Object.keys(visibility) as LayerId[]).filter((id) => visibility[id]);
    writeUrlState({
      lat: viewport.lat,
      lng: viewport.lng,
      zoom: viewport.zoom,
      layers: activeLayers,
      filter: activeFilter,
      selectedId: selectedFeature?.id,
    });
  }, [activeFilter, selectedFeature?.id, viewport, visibility]);

  const handleSelectFilter = useCallback(
    (filter: QuickFilterId) => {
      setActiveFilter(filter);
      if (filter === 'outside-lez') {
        ensureLayerVisible('lez-zone');
      }
    },
    [ensureLayerVisible],
  );

  const handleSelectLocation = useCallback((result: GeocodeResult) => {
    setFlyToTarget({
      lng: result.lng,
      lat: result.lat,
      zoom: 15,
      label: result.shortName,
    });
    setReferencePoint({
      coords: [result.lng, result.lat],
      label: result.shortName,
    });
    setShowNearestCard(true);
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

  const handleSelectCarPark = useCallback(
    (carPark: CarPark) => {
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
    [liveByMatchKey],
  );

  const handleShareView = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }, []);

  const activeLayerCount = Object.values(visibility).filter(Boolean).length;

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-100">
      <LayerSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        visibility={visibility}
        loadStates={loadStates}
        isLiveEnabled={isLiveEnabled}
        onToggleLayer={toggleLayer}
        onRetryLayer={retryLayer}
        onRefreshAll={refreshVisibleLayers}
      />

      <main className="relative flex-1 overflow-hidden">
        {/* Top-left floating toolbar: Layer drawer, Search, Locate, List View, Share + Quick Filters */}
        <div className="pointer-events-none absolute left-3 right-14 top-3 z-20 flex flex-col gap-2 sm:left-4 sm:top-4">
          <div className="flex items-start gap-2">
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
                isLocating={isLocating}
                locateError={locateError}
              />
            </div>

            <button
              type="button"
              onClick={() => setIsListOpen(true)}
              title="Open accessible car park list view"
              aria-label="Open car park list view"
              className="pointer-events-auto flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-700 shadow-md backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              <List className="h-4 w-4" />
              <span className="hidden md:inline">List</span>
            </button>

            <button
              type="button"
              onClick={handleShareView}
              title="Copy shareable link to this map view"
              aria-label="Copy shareable map link"
              className="pointer-events-auto flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 text-xs font-semibold text-slate-700 shadow-md backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  <span className="hidden md:inline text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  <span className="hidden md:inline">Share</span>
                </>
              )}
            </button>
          </div>

          <div className="pointer-events-auto">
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
          layerData={layerData}
          activeFilter={activeFilter}
          liveByMatchKey={liveByMatchKey}
          selectedFeature={selectedFeature}
          onSelectFeature={setSelectedFeature}
          onViewportChange={setViewport}
          onOpenListView={() => setIsListOpen(true)}
          flyToTarget={flyToTarget}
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
          onClose={() => setSelectedFeature(null)}
        />

        <CarParkListModal
          isOpen={isListOpen}
          onClose={() => setIsListOpen(false)}
          items={carParkItems}
          hasReferencePoint={Boolean(referencePoint)}
          onSelectCarPark={handleSelectCarPark}
        />
      </main>
    </div>
  );
}

export default App;
