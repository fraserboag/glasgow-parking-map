import { useEffect } from 'react';
import {
  AlertCircle,
  Database,
  Loader2,
  ParkingMeter,
  TrainFront,
  X,
  Zap,
} from 'lucide-react';
import { WheelchairIcon } from './WheelchairIcon';
import { CATEGORY_LABELS, PARKING_LAYERS } from '../config/layers';
import { GLASGOW_LANDMARKS } from '../config/landmarks';
import { PALETTE } from '../config/palette';
import type { LayerCategory, LayerConfig, LayerId, LayerLoadState } from '../types/parking';

interface LayerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  visibility: Record<LayerId, boolean>;
  loadStates: Record<LayerId, LayerLoadState>;
  filteredCarParkCounts: {
    'council-car-parks': number;
    'private-car-parks': number;
  };
  onToggleLayer: (id: LayerId) => void;
  onRetryLayer: (id: LayerId) => void;
  showLandmarks: boolean;
  onToggleLandmarks: () => void;
}

const CATEGORY_ORDER: LayerCategory[] = ['car-parks', 'other-parking', 'misc'];

function LegendSwatch({ layer }: { layer: LayerConfig }) {
  if (layer.geometryType === 'polygon') {
    return (
      <span
        className="inline-block h-3.5 w-5 shrink-0 rounded-sm border-2 border-dashed"
        style={{
          backgroundColor: `${layer.color}22`,
          borderColor: layer.strokeColor ?? layer.color,
        }}
        aria-hidden="true"
      />
    );
  }
  if (layer.geometryType === 'line') {
    return (
      <span
        className="inline-block h-1.5 w-5 shrink-0 rounded-full"
        style={{ backgroundColor: layer.color }}
        aria-hidden="true"
      />
    );
  }
  if (layer.id === 'parking-meters') {
    return (
      <span
        className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white text-white shadow-xs ring-1 ring-slate-900/15"
        style={{ backgroundColor: layer.color }}
        aria-hidden="true"
      >
        <ParkingMeter className="h-2.5 w-2.5" strokeWidth={2.4} />
      </span>
    );
  }
  if (layer.id === 'ev-chargers') {
    return (
      <span
        className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white text-white shadow-xs ring-1 ring-slate-900/15"
        style={{ backgroundColor: layer.color }}
        aria-hidden="true"
      >
        <Zap className="h-2.5 w-2.5 fill-current" />
      </span>
    );
  }
  if (layer.id === 'disabled-bays') {
    return (
      <span
        className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white text-white shadow-xs ring-1 ring-slate-900/15"
        style={{ backgroundColor: layer.color }}
        aria-hidden="true"
      >
        <WheelchairIcon className="h-2.5 w-2.5" />
      </span>
    );
  }
  if (layer.id === 'park-and-ride') {
    return (
      <span
        className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white text-white shadow-xs ring-1 ring-slate-900/15"
        style={{ backgroundColor: layer.color }}
        aria-hidden="true"
      >
        <TrainFront className="h-2.5 w-2.5" strokeWidth={2.4} />
      </span>
    );
  }

  const badgeChar = layer.category === 'car-parks' ? 'P' : '';

  return (
    <span
      className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white text-[9px] font-bold leading-none text-white shadow-xs ring-1 ring-slate-900/15"
      style={{ backgroundColor: layer.color }}
      aria-hidden="true"
    >
      {badgeChar}
    </span>
  );
}

export function LayerSidebar({
  isOpen,
  onClose,
  visibility,
  loadStates,
  filteredCarParkCounts,
  onToggleLayer,
  onRetryLayer,
  showLandmarks,
  onToggleLandmarks,
}: LayerSidebarProps) {
  const toggleStates = [
    ...PARKING_LAYERS.map((layer) => Boolean(visibility[layer.id])),
    showLandmarks,
  ];
  const totalCount = toggleStates.length;
  const activeCount = toggleStates.filter(Boolean).length;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 768) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 animate-backdrop-in bg-slate-900/35 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Map layers and legend"
        aria-hidden={!isOpen}
        inert={!isOpen || undefined}
        className={`fixed inset-y-0 left-0 z-40 flex w-80 max-w-[88vw] flex-col border-r border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out md:w-84 ${
          isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <img
              src="/favicon.svg"
              alt=""
              aria-hidden="true"
              className="h-9 w-9 shrink-0 rounded-[9px] shadow-sm"
            />
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                Glasgow Parking Map
              </h1>
              <p className="text-[13px] text-slate-500">
                {activeCount} of {totalCount} layers active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close sidebar"
            aria-label="Close sidebar"
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body (layer groups + footer) */}
        <div className="flex flex-1 flex-col overflow-y-auto">
          <div className="flex-1 space-y-5 px-4 py-4">
            {CATEGORY_ORDER.map((category) => {
            const layers = PARKING_LAYERS.filter((l) => l.category === category);
            if (layers.length === 0) return null;

            return (
              <section key={category}>
                <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {CATEGORY_LABELS[category]}
                </h2>
                <div className="space-y-2">
                  {category === 'misc' && (
                    <div
                      className={`rounded-xl border p-2.5 transition ${
                        showLandmarks
                          ? 'border-slate-200 bg-white shadow-xs'
                          : 'border-transparent bg-slate-50/70 hover:bg-slate-100/70'
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={showLandmarks}
                          onChange={onToggleLandmarks}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand focus:ring-brand"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-white bg-slate-700 shadow-sm ring-1 ring-slate-900/10"
                              aria-hidden="true"
                            />
                            <span className="truncate text-sm font-semibold text-slate-800">
                              Reference Landmarks
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {GLASGOW_LANDMARKS.length} landmarks
                          </div>
                        </div>
                      </label>
                    </div>
                  )}

                  {layers.map((layer) => {
                    const checked = visibility[layer.id];
                    const state = loadStates[layer.id];
                    const isCarParkLayer =
                      layer.id === 'council-car-parks' || layer.id === 'private-car-parks';
                    const showEvFilter = isCarParkLayer && !checked && visibility['ev-chargers'];
                    const showDisabledFilter =
                      isCarParkLayer && !checked && visibility['disabled-bays'];
                    const isFacilityFiltered = showEvFilter || showDisabledFilter;
                    const filteredCount =
                      layer.id === 'council-car-parks' || layer.id === 'private-car-parks'
                        ? filteredCarParkCounts[layer.id]
                        : 0;
                    const facilityLabel =
                      showEvFilter && showDisabledFilter
                        ? `Showing ${filteredCount} with EV / Blue Badge`
                        : showEvFilter
                          ? `Showing ${filteredCount} with EV charging`
                          : `Showing ${filteredCount} with Blue Badge bays`;

                    return (
                      <div
                        key={layer.id}
                        className={`rounded-xl border p-2.5 transition ${
                          checked
                            ? 'border-slate-200 bg-white shadow-xs'
                            : showEvFilter && showDisabledFilter
                              ? 'border-teal-200/80 bg-teal-50/40 hover:bg-teal-50/70'
                              : showEvFilter
                                ? 'border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50/70'
                                : showDisabledFilter
                                  ? 'border-sky-200/80 bg-sky-50/40 hover:bg-sky-50/70'
                                  : 'border-transparent bg-slate-50/70 hover:bg-slate-100/70'
                        }`}
                      >
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleLayer(layer.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand focus:ring-brand"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <LegendSwatch layer={layer} />
                              <span className="truncate text-sm font-semibold text-slate-800">
                                {layer.name}
                              </span>
                            </div>

                            {/* Per-layer status row */}
                            {(state.status === 'loading' ||
                              state.status === 'error' ||
                              (state.status === 'loaded' && (checked || state.isFallback))) && (
                              <div className="mt-1 flex items-center justify-between text-xs">
                                {state.status === 'loading' && (
                                  <span className="inline-flex items-center gap-1 text-brand">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Loading…
                                  </span>
                                )}
                                {state.status === 'loaded' && (
                                  <div className="flex w-full items-center justify-between gap-2">
                                    <span className="text-slate-400">
                                      {checked
                                        ? `${state.featureCount.toLocaleString()} ${state.featureCount === 1 ? 'location' : 'locations'}`
                                        : isFacilityFiltered && filteredCount > 0
                                          ? facilityLabel
                                          : `${state.featureCount.toLocaleString()} ${state.featureCount === 1 ? 'location' : 'locations'}`}
                                    </span>
                                    {state.isFallback && (
                                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                                        <Database className="h-2.5 w-2.5" />
                                        Snapshot
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            onRetryLayer(layer.id);
                                          }}
                                          className="ml-0.5 underline hover:text-amber-900"
                                        >
                                          Retry
                                        </button>
                                      </span>
                                    )}
                                  </div>
                                )}
                                {state.status === 'error' && (
                                  <div className="flex w-full items-center justify-between gap-2 text-red-600">
                                    <span className="inline-flex items-center gap-1 truncate">
                                      <AlertCircle className="h-3 w-3 shrink-0" />
                                      {state.error || 'Unavailable'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        onRetryLayer(layer.id);
                                      }}
                                      className="shrink-0 font-semibold underline hover:text-red-800"
                                    >
                                      Retry
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                            {isFacilityFiltered &&
                              state.status === 'loaded' &&
                              !state.isFallback &&
                              filteredCount > 0 && (
                                <div
                                  className={`mt-1 flex items-center gap-1 text-xs font-medium ${
                                    showEvFilter && showDisabledFilter
                                      ? 'text-[#0D7A67]'
                                      : showEvFilter
                                        ? 'text-[#0D7A67]'
                                        : 'text-[#1987BD]'
                                  }`}
                                >
                                  {showEvFilter && <Zap className="h-2.5 w-2.5 shrink-0 fill-current" />}
                                  {showDisabledFilter && (
                                    <WheelchairIcon className="h-2.5 w-2.5 shrink-0" />
                                  )}
                                  <span>{facilityLabel}</span>
                                </div>
                              )}
                            {layer.id === 'ev-chargers' && checked && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-900/15"
                                    style={{ backgroundColor: PALETTE.evUltraRapid }}
                                  />
                                  100kW+
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-900/15"
                                    style={{ backgroundColor: PALETTE.evRapid }}
                                  />
                                  43–99kW
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-900/15"
                                    style={{ backgroundColor: PALETTE.evFastSlow }}
                                  />
                                  Fast/Slow
                                </span>
                              </div>
                            )}
                          </div>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          </div>

          {/* Footer & Data Attribution */}
          <footer className="border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
            <nav aria-label="Site links" className="mb-2.5 grid grid-cols-2 gap-2">
              <a
                href="/guides"
                target="_blank"
                rel="noopener"
                className="flex items-center justify-center rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-center text-xs font-medium text-slate-600 transition hover:border-brand-border hover:bg-brand-soft/60 hover:text-brand"
              >
                Parking Guides
              </a>
              <a
                href="/about"
                target="_blank"
                rel="noopener"
                className="flex items-center justify-center rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-center text-xs font-medium text-slate-600 transition hover:border-brand-border hover:bg-brand-soft/60 hover:text-brand"
              >
                About
              </a>
            </nav>
            <p className="text-[11px] text-slate-400">
              Data: Glasgow City Council (
              <a
                href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
                target="_blank"
                rel="noreferrer"
                className="underline transition hover:text-slate-600"
              >
                OGL v3.0
              </a>
              ),{' '}
              <a
                href="https://openchargemap.org/"
                target="_blank"
                rel="noreferrer"
                className="underline transition hover:text-slate-600"
              >
                Open Charge Map
              </a>{' '}
              (CC BY 4.0), ©{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline transition hover:text-slate-600"
              >
                OpenStreetMap
              </a>{' '}
              (ODbL) &amp; © CARTO
            </p>
          </footer>
        </div>
      </aside>
    </>
  );
}
