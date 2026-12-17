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
          placeholder="Search Glasgow street, postcode, or landmark…"
          aria-label="Search Glasgow address or postcode"
          className="w-full rounded-xl border border-slate-200 bg-white/95 py-2.5 pl-9 pr-9 text-sm text-slate-900 shadow-md backdrop-blur placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        {isSearching ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600" />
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
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}

        {isOpen && (results.length > 0 || searchError || (query.trim().length >= 2 && !isSearching)) && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {searchError ? (
              <div className="px-3.5 py-2.5 text-xs text-red-600">{searchError}</div>
            ) : results.length === 0 ? (
              <div className="px-3.5 py-2.5 text-xs text-slate-500">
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
                      className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-blue-50/70"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {item.shortName}
                        </div>
                        <div className="truncate text-xs text-slate-500">{item.displayName}</div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-slate-100 bg-slate-50 px-3 py-1 text-[10px] text-slate-400">
              Search powered by OpenStreetMap Nominatim
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onLocateMe}
        disabled={isLocating}
        title="Center map on my location"
        aria-label="Locate me"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-md backdrop-blur transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-60"
      >
        {isLocating ? (
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
        ) : (
          <Crosshair className="h-4 w-4" />
        )}
      </button>

      {locateError && (
        <div className="absolute left-0 top-full mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 shadow">
          {locateError}
        </div>
      )}
    </div>
  );
}
