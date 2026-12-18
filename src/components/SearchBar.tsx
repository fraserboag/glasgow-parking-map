import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { searchGlasgowLocations } from '../services/geocoder';
import type { GeocodeResult } from '../types/parking';

interface SearchBarProps {
  onSelectLocation: (result: GeocodeResult) => void;
  onLocateMe: () => void;
  onClear?: () => void;
  isLocating: boolean;
  locateError: string | null;
}

export function SearchBar({
  onSelectLocation,
  onLocateMe,
  onClear,
  isLocating,
  locateError,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (selectedQueryRef.current !== null && query === selectedQueryRef.current) {
      setIsSearching(false);
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const items = await searchGlasgowLocations(trimmed, controller.signal);
        setResults(items);
        setIsOpen(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSearchError('Search temporarily unavailable');
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative flex items-center gap-2 w-full max-w-md">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            selectedQueryRef.current = null;
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && isOpen) {
              e.stopPropagation();
              setIsOpen(false);
            }
          }}
          placeholder="Search street, postcode, or landmark…"
          aria-label="Search Glasgow address or postcode"
          className={`h-10 w-full rounded-xl border border-slate-200 bg-white/95 py-1.5 pl-9 ${
            query || isSearching ? 'pr-9' : 'pr-3'
          } text-base text-slate-900 shadow-md placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:text-sm md:backdrop-blur`}
        />
        {isSearching ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-brand" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              selectedQueryRef.current = null;
              setQuery('');
              setResults([]);
              setIsOpen(false);
              onClear?.();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}

        {isOpen && (results.length > 0 || searchError || (query.trim().length >= 2 && !isSearching)) && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 origin-top animate-pop-down overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {searchError ? (
              <div className="px-3.5 py-2.5 text-sm text-red-600 sm:text-xs">{searchError}</div>
            ) : results.length === 0 ? (
              <div className="px-3.5 py-2.5 text-sm text-slate-500 sm:text-xs">
                No matching Glasgow locations found.
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {results.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        selectedQueryRef.current = item.shortName;
                        onSelectLocation(item);
                        setQuery(item.shortName);
                        setIsOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-brand-soft/70"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <div className="min-w-0">
                        <div className="truncate text-base font-medium text-slate-900 sm:text-sm">
                          {item.shortName}
                        </div>
                        <div className="truncate text-sm text-slate-500 sm:text-xs">{item.displayName}</div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-slate-100 bg-slate-50 px-3 py-1 text-xs text-slate-400 sm:text-[10px]">
              Search powered by OpenStreetMap
            </div>
          </div>
        )}
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={onLocateMe}
          disabled={isLocating}
          aria-label="Show my location"
          aria-describedby="locate-me-tooltip"
          className="peer flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-md transition hover:border-brand-border hover:bg-brand-soft hover:text-brand disabled:cursor-wait disabled:opacity-60 md:backdrop-blur"
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
          ) : (
            <Crosshair className="h-4 w-4" />
          )}
        </button>

        {!locateError && (
          <span
            id="locate-me-tooltip"
            role="tooltip"
            className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 translate-y-0.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[13px] font-medium text-white opacity-0 shadow-lg transition duration-100 peer-hover:translate-y-0 peer-hover:opacity-100 peer-focus-visible:translate-y-0 peer-focus-visible:opacity-100 sm:text-[11px] md:left-1/2 md:right-auto md:-translate-x-1/2"
          >
            {isLocating ? 'Locating…' : 'Show my location'}
          </span>
        )}
      </div>

      {locateError && (
        <div className="absolute left-0 top-full mt-1.5 origin-top animate-pop-down rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm text-amber-800 shadow sm:text-xs">
          {locateError}
        </div>
      )}
    </div>
  );
}
