import { useEffect, useState, useCallback } from 'react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
export function useFinancialReport(eventId) {
  const isEventView = Boolean(eventId);
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [eventStats, setEventStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const fetchReport = async () => {
      setLoading(true);
      setError('');
      try {
        let url = isEventView
          ? `/api/events/${eventId}/finance-dashboard`
          : '/api/superadmin/owner-finance-dashboard';
        const response = await api.get(url);
        if (cancelled) return;
        setReport(response.data.data);
        if (isEventView) {
          try {
            const statsResponse = await api.get(`/api/events/${eventId}/stats`);
            if (!cancelled) setEventStats(statsResponse.data.data);
          } catch {
            if (!cancelled) setEventStats(null);
          }
        }
      } catch (err) {
        if (cancelled) return;
        const message = err.response?.data?.error?.message || 'No se pudo cargar el dashboard financiero.';
        setError(message);
        toast.error(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchReport();
    return () => {
      cancelled = true;
    };
  }, [eventId, isEventView, refreshKey, toast]);
  const handleExport = useCallback(async () => {
    if (isEventView) return;

    setExporting('xlsx');
    try {
      const exportUrl = '/api/superadmin/owner-finance-dashboard/export';

      const response = await api.get(exportUrl, {
        params: { page: 1, limit: 100 },
        responseType: 'blob',
      });

      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);

      let filename = `reporte-financiero-${new Date().getTime()}.xlsx`;
      const contentDisposition = response.headers['content-disposition'];
      if (contentDisposition && contentDisposition.includes('filename="')) {
        const matches = /filename="([^"]+)"/.exec(contentDisposition);
        if (matches != null && matches[1]) filename = matches[1];
      }

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      toast.success('Reporte descargado correctamente.');
    } catch (err) {
      console.error(err);
      let message = 'No se pudo generar la exportación.';

      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          message = json.error?.message || json.message || message;
        } catch {
          // fallback to default
        }
      } else {
        message = err.response?.data?.error?.message || err.message || message;
      }

      toast.error(message);
    } finally {
      setExporting('');
    }
  }, [isEventView, toast]);
  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);
  return { report, eventStats, loading, error, exporting, handleExport, refresh };
}
