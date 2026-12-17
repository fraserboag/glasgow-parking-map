import { useEffect, useMemo, useRef, useState } from 'react';
import { Accessibility, Car, MapPin, Navigation, Search, X, Zap } from 'lucide-react';
import type { CarPark } from '../types/parking';
import { formatDistance, type NearestCarParkItem } from '../utils/spatial';

interface CarParkListModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: NearestCarParkItem[];
  hasReferencePoint: boolean;
  onSelectCarPark: (carPark: CarPark) => void;
}

export function CarParkListModal({
  isOpen,
  onClose,
  items,
  hasReferencePoint,
  onSelectCarPark,
}: CarParkListModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      ({ carPark }) =>
        carPark.name.toLowerCase().includes(q) ||
        (carPark.address?.toLowerCase().includes(q) ?? false) ||
        (carPark.postcode?.toLowerCase().includes(q) ?? false) ||
        (carPark.operator?.toLowerCase().includes(q) ?? false),
    );
  }, [items, searchTerm]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Accessible car park list view"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Glasgow Car Parks — List View</h2>
            <p className="text-xs text-slate-500">
              {filteredItems.length} car park{filteredItems.length === 1 ? '' : 's'} matching
              current filters
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close list view"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter car parks by name, street, postcode, or operator…"
              aria-label="Filter car parks"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredItems.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No car parks match your current search or filter.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredItems.map(({ carPark, distanceMeters, insideLez }) => {
                const directionsHref = carPark.coordinates
                  ? `https://www.google.com/maps/dir/?api=1&destination=${carPark.coordinates[1].toFixed(6)},${carPark.coordinates[0].toFixed(6)}`
                  : null;

                return (
                  <li
                    key={carPark.id}
                    className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{carPark.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            carPark.ownership === 'Council'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {carPark.ownership === 'Council' ? 'Council' : carPark.controlType ?? 'Car Park'}
                        </span>
                        {!insideLez && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Outside LEZ
                          </span>
                        )}
                      </div>

                      {(carPark.address || carPark.postcode) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {[carPark.address, carPark.postcode].filter(Boolean).join(', ')}
                        </p>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        {carPark.totalCapacity !== null && (
                          <span className="inline-flex items-center gap-1">
                            <Car className="h-3.5 w-3.5 text-blue-600" />
                            {carPark.totalCapacity.toLocaleString()} spaces
                          </span>
                        )}
                        {carPark.disabledSpaces !== null && carPark.disabledSpaces > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Accessibility className="h-3.5 w-3.5 text-sky-600" />
                            {carPark.disabledSpaces} disabled
                          </span>
                        )}
                        {carPark.evSpaces !== null && carPark.evSpaces > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Zap className="h-3.5 w-3.5 text-emerald-600" />
                            {carPark.evSpaces} EV
                          </span>
                        )}
                        {hasReferencePoint && Number.isFinite(distanceMeters) && (
                          <span className="font-semibold text-slate-800">
                            {formatDistance(distanceMeters)} away
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCarPark(carPark);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Show on Map
                      </button>
                      {directionsHref && (
                        <a
                          href={directionsHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Directions
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
