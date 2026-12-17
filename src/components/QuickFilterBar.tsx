import { Accessibility, Building2, ShieldCheck, SlidersHorizontal, SquareParking, Zap } from 'lucide-react';
import type { QuickFilterId } from '../types/parking';

interface QuickFilterBarProps {
  activeFilter: QuickFilterId;
  onSelectFilter: (filter: QuickFilterId) => void;
}

const FILTERS: Array<{
  id: QuickFilterId;
  label: string;
  icon: typeof SlidersHorizontal;
}> = [
  { id: 'all', label: 'All', icon: SlidersHorizontal },
  { id: 'multi-storey', label: 'Multi-Storey', icon: SquareParking },
  { id: 'disabled', label: 'Blue Badge', icon: Accessibility },
  { id: 'ev', label: 'EV Bays', icon: Zap },
  { id: 'council', label: 'Council Only', icon: Building2 },
  { id: 'outside-lez', label: 'Outside LEZ', icon: ShieldCheck },
];

export function QuickFilterBar({ activeFilter, onSelectFilter }: QuickFilterBarProps) {
  return (
    <div
      role="group"
      aria-label="Quick parking filters"
      className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
    >
      {FILTERS.map(({ id, label, icon: Icon }) => {
        const isActive = activeFilter === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectFilter(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur transition ${
              isActive
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
