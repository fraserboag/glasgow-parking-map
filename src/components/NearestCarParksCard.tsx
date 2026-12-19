import { MapPin, X } from 'lucide-react';
import type { CarPark } from '../types/parking';
import { formatDistance, type NearestCarParkItem } from '../utils/spatial';

interface NearestCarParksCardProps {
  referenceLabel: string;
  items: NearestCarParkItem[];
  isSidebarOpen?: boolean;
  hasSelectedFeature?: boolean;
  onSelectCarPark: (carPark: CarPark) => void;
  onClose: () => void;
}

export function NearestCarParksCard({
  referenceLabel,
  items,
  isSidebarOpen = false,
  hasSelectedFeature = false,
  onSelectCarPark,
  onClose,
}: NearestCarParksCardProps) {
  const topItems = items.slice(0, 5);
  if (topItems.length === 0) return null;

  return (
    <div
      className={`absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-20 transition-transform duration-200 ease-out sm:bottom-4 sm:left-4 sm:right-auto sm:w-84 sm:max-w-[calc(100%-2rem)] ${
        isSidebarOpen ? 'md:translate-x-84' : 'translate-x-0'
      } ${hasSelectedFeature && isSidebarOpen ? 'max-xl:hidden' : ''}`}
    >
      <section
        aria-label="Nearest car parks"
        className="max-h-68 animate-card-in overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl ring-1 ring-slate-900/5 md:backdrop-blur"
      >
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
            <h2 className="truncate text-sm font-bold text-slate-900">
              {referenceLabel === 'your location'
                ? 'Nearest car parks'
                : `Nearest to ${referenceLabel}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close nearest car parks"
            className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
          {topItems.map(({ carPark, distanceMeters }) => (
            <li key={carPark.id}>
              <button
                type="button"
                onClick={() => onSelectCarPark(carPark)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-brand-soft/70"
              >
                <span className="min-w-0 truncate text-sm font-semibold text-slate-900">
                  {carPark.name}
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[13px] font-bold text-slate-700">
                  {formatDistance(distanceMeters)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
