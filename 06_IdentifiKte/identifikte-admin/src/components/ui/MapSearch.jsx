import { useState, useEffect, useRef } from 'react';
import { Search, MapPin, X, Loader } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';

export function MapSearch({ onSelectLocation }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [error, setError] = useState('');
  
  const debouncedQuery = useDebounce(query, 500);
  const containerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const searchPlaces = async () => {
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
      if (containerRef.current && !containerRef.current.contains(event.target)) {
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
      onSelectLocation(lat, lon);
    }
    
    setQuery(place.display_name);
    setShowDropdown(false);
  };

  const clearSearch = () => {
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
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (results.length > 0) setShowDropdown(true); }}
          placeholder="Buscar dirección o ciudad…"
          aria-label="Buscar dirección o ciudad en el mapa"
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

      {showDropdown && (
        <div className="absolute mt-1 w-full bg-background border border-border rounded-lg shadow-lg max-h-60 overflow-y-auto">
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
                  onClick={() => handleSelect(place)}
                  className="px-3 py-2 hover:bg-surface-overlay cursor-pointer flex items-start gap-2 border-b border-border-subtle last:border-0"
                >
                  <MapPin size={14} className="text-brand-primary mt-0.5 shrink-0" />
                  <span className="text-xs text-text-secondary line-clamp-2">{place.display_name}</span>
                </li>
              ))}
            </ul>
          ) : debouncedQuery.length >= 3 ? (
            <div className="p-3 text-center text-text-muted text-xs">
              No se encontraron resultados
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
