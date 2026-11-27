import { useState } from 'react';
import api from '../../services/api';
export function useScannerIncident({ navigator, toast, eventId, crypto }) {
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [incidentSaving, setIncidentSaving] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    type: 'OTHER',
    severity: 'MEDIUM',
    title: '',
    description: '',
    includeLocation: true,
  });
  const getCurrentIncidentLocation = () =>
    new Promise((resolve) => {
      if (!incidentForm.includeLocation || !navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    });
  const submitIncident = async (event) => {
    event.preventDefault();
    const title = incidentForm.title.trim();
    if (!title) {
      toast.error('Ingresá un título breve para el incidente.');
      return;
    }
    setIncidentSaving(true);
    try {
      const location = await getCurrentIncidentLocation();
      await api.post(
        `/api/events/${eventId}/incidents`,
        {
          type: incidentForm.type,
          severity: incidentForm.severity,
          title,
          description: incidentForm.description.trim(),
          ...(location || {}),
        },
        { headers: { 'Idempotency-Key': crypto.randomUUID() } }
      );
      toast.success('Incidente registrado. Administración recibió la alerta.');
      setIncidentDialogOpen(false);
      setIncidentForm({
        type: 'OTHER',
        severity: 'MEDIUM',
        title: '',
        description: '',
        includeLocation: true,
      });
    } catch (error) {
      toast.error(
        error?.response?.data?.error?.message || 'No pudimos registrar el incidente. Intentá nuevamente.'
      );
    } finally {
      setIncidentSaving(false);
    }
  };
  return {
    incidentDialogOpen,
    setIncidentDialogOpen,
    incidentSaving,
    incidentForm,
    setIncidentForm,
    submitIncident,
  };
}
