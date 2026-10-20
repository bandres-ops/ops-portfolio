import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, MapPin, X, Loader } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';

export function MapSearch({ onSelectLocation, onInvalidateSelection, initialValue = '', ariaLabel = 'Buscar dirección o ciudad en el mapa', placeholder = 'Buscar dirección o lugar…' }) {
  const [query, setQuery] = useState(initialValue);
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [error, setError] = useState('');
  
  const debouncedQuery = useDebounce(query, 500);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const selectedPlaceRef = useRef(initialValue);
  const [dropdownPosition, setDropdownPosition] = useState(null);

  useEffect(() => {
    const next = initialValue || '';
    if (next === selectedPlaceRef.current) return;
    setQuery(next);
    selectedPlaceRef.current = next;
  }, [initialValue]);

  const updateDropdownPosition = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;

    const rect = input.getBoundingClientRect();
    const viewportPadding = 8;
    const width = Math.min(rect.width, Math.max(0, window.innerWidth - (viewportPadding * 2)));
    const left = Math.min(
      Math.max(rect.left, viewportPadding),
      Math.max(viewportPadding, window.innerWidth - width - viewportPadding)
    );
    const top = rect.bottom + 4;
    const availableHeight = Math.max(0, window.innerHeight - top - viewportPadding);

    setDropdownPosition({
      top,
      left,
      width,
      maxHeight: Math.min(240, availableHeight),
    });
  }, []);

  useLayoutEffect(() => {
    if (!showDropdown) {
      setDropdownPosition(null);
      return undefined;
    }

    updateDropdownPosition();
    window.addEventListener('resize', updateDropdownPosition);
    window.addEventListener('scroll', updateDropdownPosition, true);
    return () => {
      window.removeEventListener('resize', updateDropdownPosition);
      window.removeEventListener('scroll', updateDropdownPosition, true);
    };
  }, [showDropdown, updateDropdownPosition]);

  useEffect(() => {
    const controller = new AbortController();
    const searchPlaces = async () => {
      if (debouncedQuery && debouncedQuery === selectedPlaceRef.current) {
        setIsSearching(false);
        setShowDropdown(false);
        setError('');
        return;
      }

      if (!debouncedQuery || debouncedQuery.length < 3) {
        setResults([]);
        setShowDropdown(false);
        setError('');
        return;
      }
      
      setIsSearching(true);
      setShowDropdown(true);
      setError('');
      try {
        // Use OpenStreetMap Nominatim API
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(debouncedQuery)}&limit=5`, {
          headers: {
            'Accept-Language': 'es'
          },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('No se pudo consultar el buscador');
        const data = await response.json();
        setResults(data);
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Error fetching location data:', error);
        setResults([]);
        setError('No pudimos buscar esa dirección. Intentá nuevamente.');
      } finally {
        setIsSearching(false);
      }

    };

    searchPlaces();
    return () => controller.abort();
  }, [debouncedQuery]);

  // Click outside to close
  useEffect(() => {
    const handleClickOutside = (event) => {
      const clickedInsideSearch = containerRef.current?.contains(event.target);
      const clickedInsideDropdown = dropdownRef.current?.contains(event.target);
      if (!clickedInsideSearch && !clickedInsideDropdown) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (place) => {
    const lat = parseFloat(place.lat);
    const lon = parseFloat(place.lon);
    
    if (onSelectLocation) {
      onSelectLocation(lat, lon, place.display_name);
    }
    
    selectedPlaceRef.current = place.display_name;
    setResults([]);
    setQuery(place.display_name);
    setShowDropdown(false);
  };

  const clearSearch = () => {
    selectedPlaceRef.current = '';
    onInvalidateSelection?.();
    setQuery('');
    setResults([]);
    setShowDropdown(false);
  };

  return (
    <div className="relative z-[50] w-full" ref={containerRef}>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search size={14} className="text-text-muted" />
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            selectedPlaceRef.current = '';
            onInvalidateSelection?.();
            setQuery(e.target.value);
          }}
          onFocus={() => { if (results.length > 0) setShowDropdown(true); }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="h-10 w-full rounded-lg border border-border bg-surface-base/95 pl-9 pr-8 text-xs text-text-primary shadow-md backdrop-blur outline-none placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
        />
        {query && (
          <button 
            onClick={clearSearch}
            className="absolute inset-y-0 right-0 pr-2 flex items-center text-text-muted hover:text-text-primary"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {showDropdown && dropdownPosition && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-map-dropdown overflow-y-auto overscroll-contain rounded-lg border border-border bg-background shadow-lg"
          style={{
            top: dropdownPosition.top,
            left: dropdownPosition.left,
            width: dropdownPosition.width,
            maxHeight: dropdownPosition.maxHeight,
          }}
        >
          {isSearching ? (
            <div className="p-3 text-center text-text-muted flex items-center justify-center gap-2">
              <Loader size={14} className="animate-spin" /> <span className="text-xs">Buscando...</span>
            </div>
          ) : error ? (
            <div className="p-3 text-xs leading-5 text-danger" role="alert">{error}</div>
          ) : results.length > 0 ? (
            <ul className="py-1">
              {results.map((place) => (
                <li 
                  key={place.place_id}
                className="border-b border-border-subtle last:border-0"
              >
                <button type="button" onClick={() => handleSelect(place)} className="flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left hover:bg-surface-overlay focus-visible:bg-surface-overlay focus-visible:outline-none">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-brand-primary" />
                  <span className="line-clamp-2 text-xs text-text-secondary">{place.display_name}</span>
                </button>
                </li>
              ))}
            </ul>
          ) : debouncedQuery.length >= 3 ? (
            <div className="p-3 text-center text-text-muted text-xs">
              No se encontraron resultados
            </div>
          ) : null}
        </div>,
        document.body
      )}
    </div>
  );
}
