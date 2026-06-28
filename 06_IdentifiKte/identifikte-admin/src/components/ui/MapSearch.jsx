import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, X, Loader } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';

export function MapSearch({ onSelectLocation }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  
  const debouncedQuery = useDebounce(query, 500);
  const containerRef = useRef(null);

  useEffect(() => {
    const searchPlaces = async () => {
      if (!debouncedQuery || debouncedQuery.length < 3) {
        setResults([]);
        return;
      }
      
      setIsSearching(true);
      try {
        // Use OpenStreetMap Nominatim API
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(debouncedQuery)}&limit=5`, {
          headers: {
            'Accept-Language': 'es'
          }
        });
        const data = await response.json();
        setResults(data);
        setShowDropdown(true);
      } catch (error) {
        console.error('Error fetching location data:', error);
      } finally {
        setIsSearching(false);
      }
    };

    searchPlaces();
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
    <div className="relative z-[1000] w-full max-w-xs" ref={containerRef}>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search size={14} className="text-text-tertiary" />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (results.length > 0) setShowDropdown(true); }}
          placeholder="Buscar dirección o ciudad..."
          className="w-full bg-surface-white border border-border-default rounded-lg py-1.5 pl-8 pr-8 text-xs text-text-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary shadow-sm"
        />
        {query && (
          <button 
            onClick={clearSearch}
            className="absolute inset-y-0 right-0 pr-2 flex items-center text-text-tertiary hover:text-text-primary"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute mt-1 w-full bg-surface-base border border-border-default rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {isSearching ? (
            <div className="p-3 text-center text-text-tertiary flex items-center justify-center gap-2">
              <Loader size={14} className="animate-spin" /> <span className="text-xs">Buscando...</span>
            </div>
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
            <div className="p-3 text-center text-text-tertiary text-xs">
              No se encontraron resultados
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
