import { useState } from 'react';
import api from '../../services/api';
export function useEventConfigurationSaving({ settings, eventId, setSettings, toast }) {
  const [saving, setSaving] = useState(false);
  const save = async (partial = {}) => {
    const next = { ...settings, ...partial };
    try {
      setSaving(true);
      const response = await api.patch(`/api/events/${eventId}/settings`, { settings: partial });
      const saved = response.data?.data?.settings || {};
      const configured =
        saved.payment_methods?.mercado_pago?.access_token_configured ??
        next.payment_methods.mercado_pago.access_token_configured;
      setSettings({
        ...next,
        ...saved,
        payment_methods: {
          ...next.payment_methods,
          ...(saved.payment_methods || {}),
          mercado_pago: {
            ...next.payment_methods.mercado_pago,
            ...(saved.payment_methods?.mercado_pago || {}),
            access_token: '',
            access_token_configured: configured,
          },
        },
      });
      toast.success('Cambios guardados correctamente.');
      return true;
    } catch {
      toast.error('No pudimos guardar los cambios.');
      return false;
    } finally {
      setSaving(false);
    }
  };
  const updatePayment = (method, patch) =>
    setSettings((v) => ({
      ...v,
      payment_methods: {
        ...v.payment_methods,
        [method]: { ...v.payment_methods[method], ...patch },
      },
    }));
  return { saving, save, updatePayment };
}
