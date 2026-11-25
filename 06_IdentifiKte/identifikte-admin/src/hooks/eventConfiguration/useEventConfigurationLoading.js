import { useEffect } from 'react';
import api from '../../services/api';
import { PRICE_MODES } from '../../utils/ticketPricing';
import { getEstimateMethod } from '../../utils/eventPricingEstimate';
export function useEventConfigurationLoading({
  eventId,
  setEvent,
  setTicketTypes,
  ticketConfigBaseline,
  setSettings,
  toast,
  setLoading,
}) {
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const r = await api.get(`/api/events/${eventId}/settings`);
        if (!live) return;
        const saved = r.data.data.event.settings || {};
        setEvent(r.data.data.event);
        const loadedTickets =
          Array.isArray(saved.ticket_types) && saved.ticket_types.length
            ? saved.ticket_types
            : [
                {
                  id: 'ticket-legacy',
                  name: 'General',
                  description: '',
                  quantity: String(saved.capacity || ''),
                  price: String(saved.price || 0),
                  pricing_mode: saved.ticket_pricing_mode || PRICE_MODES.BASE_PLUS_PLATFORM_FEE,
                  active: true,
                },
              ];
        setTicketTypes(loadedTickets);
        ticketConfigBaseline.current = {
          ticketTypes: loadedTickets,
          capacity: saved.capacity || '',
          estimateMethod: getEstimateMethod(saved),
        };
        setSettings((v) => ({
          ...v,
          ...saved,
          payment_methods: {
            ...v.payment_methods,
            ...(saved.payment_methods || {}),
            mercado_pago: {
              ...v.payment_methods.mercado_pago,
              ...(saved.payment_methods?.mercado_pago || {}),
            },
            manual: {
              ...v.payment_methods.manual,
              ...(saved.payment_methods?.manual || {}),
            },
          },
          branding: {
            ...v.branding,
            ...(saved.branding || {}),
            theme: { ...v.branding.theme, ...(saved.branding?.theme || {}) },
          },
        }));
      } catch {
        toast.error('No pudimos cargar la configuración del evento.');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [eventId, toast, setEvent, setLoading, setSettings, setTicketTypes, ticketConfigBaseline]);
  return {};
}
