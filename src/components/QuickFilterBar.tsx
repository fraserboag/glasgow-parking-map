import { useCallback, useEffect, useRef, useState } from 'react';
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
  { id: 'ev', label: 'EV Charging', icon: Zap },
  { id: 'council', label: 'Council Only', icon: Building2 },
  { id: 'outside-lez', label: 'Outside LEZ', icon: ShieldCheck },
];

function getFadeMask(canScrollLeft: boolean, canScrollRight: boolean): string | undefined {
  if (canScrollLeft && canScrollRight) {
    return 'linear-gradient(to right, transparent, black 24px, black calc(100% - 28px), transparent)';
  }
  if (canScrollRight) {
    return 'linear-gradient(to right, black calc(100% - 28px), transparent)';
  }
  if (canScrollLeft) {
    return 'linear-gradient(to right, transparent, black 24px, black)';
  }
  return undefined;
}

export function QuickFilterBar({ activeFilter, onSelectFilter }: QuickFilterBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollEdges();
    el.addEventListener('scroll', updateScrollEdges, { passive: true });

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollEdges);
      observer.observe(el);
    }
    window.addEventListener('resize', updateScrollEdges);

    return () => {
      el.removeEventListener('scroll', updateScrollEdges);
      observer?.disconnect();
      window.removeEventListener('resize', updateScrollEdges);
    };
  }, [updateScrollEdges]);

  const maskImage = getFadeMask(scrollEdges.left, scrollEdges.right);

  return (
    <div
      ref={scrollRef}
      role="group"
      aria-label="Quick parking filters"
      style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
      className="flex items-center gap-1.5 overflow-x-auto px-3 pb-1 scroll-px-3 no-scrollbar sm:px-0 sm:scroll-px-0"
    >
      {FILTERS.map(({ id, label, icon: Icon }) => {
        const isActive = activeFilter === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            onClick={(e) => {
              onSelectFilter(id);
              e.currentTarget.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
                inline: 'nearest',
              });
            }}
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
