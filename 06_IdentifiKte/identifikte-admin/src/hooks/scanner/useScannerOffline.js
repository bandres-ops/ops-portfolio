import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import {
  getOfflineScannerStatus,
  isOfflineScannerSupported,
  replaceOfflineScannerCache,
} from '../../services/offlineScannerStore';
import { syncPendingOfflineScans } from '../../services/offlineScannerSync';
export function useScannerOffline({ user, eventId }) {
  const offlineScope = useMemo(
    () => ({ organizationId: user?.organizationId, userId: user?.id, eventId }),
    [user?.organizationId, user?.id, eventId]
  );
  const session = useMemo(() => ({ active: false, syncing: false, scope: offlineScope }), [offlineScope]);
  const [offlineScannerStatus, setOfflineScannerStatus] = useState(null);
  const [offlineSyncing, setOfflineSyncing] = useState(false);
  const refreshOfflineScannerStatus = useCallback(async () => {
    if (!isOfflineScannerSupported() || !session.active) return null;
    const status = await getOfflineScannerStatus(offlineScope);
    if (session.active) setOfflineScannerStatus(status);
    return status;
  }, [offlineScope, session]);
  const downloadOfflineScannerCache = useCallback(async () => {
    if (!isOfflineScannerSupported() || !navigator.onLine || !session.active) return;
    const records = [];
    let offset = 0;
    do {
      if (!session.active) return;
      const { data } = await api.get(`/api/events/${eventId}/scanner/offline-cache`, {
        params: { offset, limit: 1000 },
      });
      if (!session.active) return;
      const page = data?.data || {};
      records.push(...(page.records || []));
      offset = page.nextOffset;
    } while (offset !== null && offset !== undefined);
    if (!session.active) return;
    const status = await replaceOfflineScannerCache(offlineScope, records);
    if (session.active) setOfflineScannerStatus(status);
  }, [eventId, offlineScope, session]);
  const syncOfflineScans = useCallback(async () => {
    if (!isOfflineScannerSupported() || !navigator.onLine || !session.active || session.syncing) return;
    session.syncing = true;
    setOfflineSyncing(true);
    try {
      await syncPendingOfflineScans(offlineScope, () => session.active);
      if (session.active) await refreshOfflineScannerStatus();
    } finally {
      session.syncing = false;
      if (session.active) setOfflineSyncing(false);
    }
  }, [offlineScope, refreshOfflineScannerStatus, session]);
  const prepareOfflineScanner = useCallback(async () => {
    if (!isOfflineScannerSupported() || !session.active) return;
    try {
      await refreshOfflineScannerStatus();
      if (!navigator.onLine || !session.active) return;
      await syncOfflineScans();
      if (session.active) await downloadOfflineScannerCache();
    } catch (error) {
      console.warn('No se pudo actualizar la caché cifrada del escáner.', error);
      if (session.active) await refreshOfflineScannerStatus().catch(() => {});
    }
  }, [downloadOfflineScannerCache, refreshOfflineScannerStatus, syncOfflineScans, session]);
  useEffect(() => {
    session.active = true;
    setOfflineScannerStatus(null);
    setOfflineSyncing(false);
    void prepareOfflineScanner();
    const online = () => {
      void prepareOfflineScanner();
    };
    window.addEventListener('online', online);
    return () => {
      session.active = false;
      window.removeEventListener('online', online);
    };
  }, [prepareOfflineScanner, session]);
  return {
    offlineScope,
    offlineScannerStatus,
    setOfflineScannerStatus,
    offlineSyncing,
    prepareOfflineScanner,
  };
}
