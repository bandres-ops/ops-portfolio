import { useEffect } from 'react';
import { useRef } from 'react';
import { useState } from 'react';
import api from '../../services/api';
export function useScannerSearch({ clearTimeout, setTimeout, eventId }) {
  const searchTimeoutRef = useRef(null);
  const [manualCode, setManualCode] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const handleSearch = (query) => {
    setManualCode(query);

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    if (!query || query.length < 3) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const { data } = await api.get(`/api/events/${eventId}/registrations`, {
          params: { search: query, limit: 10, skipStats: true },
        });
        setSearchResults(data?.data?.registrations || []);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearching(false);
      }
    }, 200);
  };
  useEffect(
    () => () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    },
    [clearTimeout]
  );
  return { manualCode, setManualCode, searchResults, setSearchResults, isSearching, handleSearch };
}
