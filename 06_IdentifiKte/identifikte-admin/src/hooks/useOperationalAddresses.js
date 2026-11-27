import { useEffect } from 'react';
import { formatReverseGeocodeResult } from '../utils/mapUtils';
export function useOperationalAddresses({
  locations,
  staffAddresses,
  reverseGeocodeCache,
  encodeURIComponent,
  setStaffAddresses,
}) {
  useEffect(() => {
    const pending = locations.filter((location) => {
      if (location.latitude == null || location.longitude == null) return false;
      const key = `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
      return staffAddresses[location.staff_id]?.key !== key;
    });
    if (!pending.length) return undefined;
    const controller = new AbortController();
    let cancelled = false;

    const resolveAddresses = async () => {
      for (const location of pending) {
        if (cancelled) return;
        const key = `${Number(location.latitude).toFixed(5)},${Number(location.longitude).toFixed(5)}`;
        let address = reverseGeocodeCache.get(key);
        if (!address) {
          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
                location.latitude
              )}&lon=${encodeURIComponent(location.longitude)}&zoom=18&addressdetails=1`,
              {
                headers: { 'Accept-Language': 'es' },
                signal: controller.signal,
              }
            );
            if (response.ok) address = formatReverseGeocodeResult(await response.json());
          } catch (requestError) {
            if (requestError.name === 'AbortError') return;
          }
          address = address || 'Dirección no disponible';
          reverseGeocodeCache.set(key, address);
          await new Promise((resolve) => window.setTimeout(resolve, 1050));
        }
        if (!cancelled)
          setStaffAddresses((current) => ({ ...current, [location.staff_id]: { key, label: address } }));
      }
    };

    void resolveAddresses();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [locations, staffAddresses, encodeURIComponent, reverseGeocodeCache, setStaffAddresses]);
  return {};
}
