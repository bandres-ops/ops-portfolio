import { useState } from 'react';
import { useRef } from 'react';
import { resolveTicketQuantities } from '../../utils/eventPricingEstimate';
import { getEstimateMethod } from '../../utils/eventPricingEstimate';
export function useEventTicketSettings({ settings, toast, save, setSettings }) {
  const [ticketTypes, setTicketTypes] = useState([]);
  const ticketConfigBaseline = useRef(null);
  const saveTicketTypes = async () => {
    const resolvedTickets = resolveTicketQuantities(ticketTypes, settings.capacity);
    const active = resolvedTickets.filter((ticket) => ticket.active !== false);
    if (
      !active.length ||
      active.some(
        (ticket) =>
          !ticket.name?.trim() ||
          ticket.quantity === '' ||
          ticket.quantity == null ||
          !Number.isInteger(Number(ticket.quantity)) ||
          Number(ticket.quantity) < 0 ||
          !Number.isFinite(Number(ticket.price)) ||
          Number(ticket.price) < 0
      )
    ) {
      toast.error('Completá al menos una entrada activa con nombre, cantidad y precio válidos.');
      return;
    }
    const capacity = Number(settings.capacity || 0);
    if (resolvedTickets.reduce((sum, ticket) => sum + Number(ticket.quantity || 0), 0) > capacity) {
      toast.error('La suma de cupos por entrada supera la capacidad total del evento.');
      return;
    }
    const didSave = await save({
      pricing_estimate_method: getEstimateMethod(settings),
      ticket_types: resolvedTickets,
      price: Number(active[0].price),
      ticket_pricing_mode: active[0].pricing_mode,
      capacity,
    });
    if (didSave)
      ticketConfigBaseline.current = {
        ticketTypes: resolvedTickets,
        capacity: String(capacity),
        estimateMethod: getEstimateMethod(settings),
      };
  };
  const cancelTicketChanges = () => {
    if (!ticketConfigBaseline.current) return;
    setTicketTypes(ticketConfigBaseline.current.ticketTypes);
    setSettings((current) => ({
      ...current,
      capacity: ticketConfigBaseline.current.capacity,
      pricing_estimate_method: ticketConfigBaseline.current.estimateMethod,
    }));
  };
  return { ticketTypes, setTicketTypes, ticketConfigBaseline, saveTicketTypes, cancelTicketChanges };
}
