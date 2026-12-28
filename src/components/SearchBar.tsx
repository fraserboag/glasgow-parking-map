import { useEffect, useId, useRef, useState } from 'react';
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
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedQueryRef = useRef<string | null>(null);
  const listboxId = useId();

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
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const items = await searchGlasgowLocations(trimmed, controller.signal);
        setResults(items);
        setActiveIndex(items.length > 0 ? 0 : -1);
        setIsOpen(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSearchError('Search temporarily unavailable');
        setResults([]);
        setActiveIndex(-1);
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

  const selectItem = (item: GeocodeResult) => {
    selectedQueryRef.current = item.shortName;
    onSelectLocation(item);
    setQuery(item.shortName);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const showDropdown =
    isOpen && (results.length > 0 || Boolean(searchError) || (query.trim().length >= 2 && !isSearching));
  const activeOptionId =
    showDropdown && activeIndex >= 0 && activeIndex < results.length
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} className="relative flex w-full max-w-md items-center gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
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
            if (e.key === 'ArrowDown') {
              if (results.length === 0) return;
              e.preventDefault();
              setIsOpen(true);
              setActiveIndex((prev) => (prev + 1) % results.length);
            } else if (e.key === 'ArrowUp') {
              if (results.length === 0) return;
              e.preventDefault();
              setIsOpen(true);
              setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && showDropdown && results.length > 0) {
              e.preventDefault();
              const target = results[activeIndex >= 0 ? activeIndex : 0];
              if (target) selectItem(target);
            } else if (e.key === 'Escape' && isOpen) {
              e.stopPropagation();
              setIsOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder="Search street, postcode, or landmark…"
          aria-label="Search Glasgow address or postcode"
          className={`h-10 w-full rounded-xl border border-slate-200 bg-white/95 py-1.5 pl-9 ${
            query || isSearching ? 'pr-9' : 'pr-3'
          } text-base text-slate-900 shadow-md placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 md:backdrop-blur`}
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
              setActiveIndex(-1);
              onClear?.();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}

        {showDropdown && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 origin-top animate-pop-down overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {searchError ? (
              <div role="alert" className="px-3.5 py-2.5 text-sm text-red-600">
                {searchError}
              </div>
            ) : results.length === 0 ? (
              <div className="px-3.5 py-2.5 text-sm text-slate-500">
                No matching Glasgow locations found.
              </div>
            ) : (
              <ul
                id={listboxId}
                role="listbox"
                aria-label="Search suggestions"
                className="max-h-64 divide-y divide-slate-100 overflow-y-auto"
              >
                {results.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <li
                      key={item.id}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectItem(item)}
                        className={`flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition ${
                          isActive ? 'bg-brand-soft' : 'hover:bg-brand-soft/70'
                        }`}
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                        <div className="min-w-0">
                          <div className="truncate text-base font-medium text-slate-900">
                            {item.shortName}
                          </div>
                          <div className="truncate text-sm text-slate-500">{item.displayName}</div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="border-t border-slate-100 bg-slate-50 px-3 py-1 text-xs text-slate-400">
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
            className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 translate-y-0.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[13px] font-medium text-white opacity-0 shadow-lg transition duration-100 peer-hover:translate-y-0 peer-hover:opacity-100 peer-focus-visible:translate-y-0 peer-focus-visible:opacity-100 md:left-1/2 md:right-auto md:-translate-x-1/2"
          >
            {isLocating ? 'Locating…' : 'Show my location'}
          </span>
        )}
      </div>

      {locateError && (
        <div
          role="alert"
          className="absolute left-0 top-full mt-1.5 origin-top animate-pop-down rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm text-amber-800 shadow"
        >
          {locateError}
        </div>
      )}
    </div>
  );
}
