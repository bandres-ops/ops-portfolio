import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EventTicketTypesEditor from './EventTicketTypesEditor';

const catalog = { version: 'test-catalog', validFrom: '2026-10-19', vatPercent: 21, options: [{ id: '10-days', label: '10 días', ratePercent: 4.39 }] };

describe('EventTicketTypesEditor', () => {
  it('edits separate ticket types and keeps each commission simulator collapsed until opened', () => {
    const tickets = [
      { id: 'general', name: 'General', quantity: '200', price: '10000', pricing_mode: 'final_price', active: true },
      { id: 'vip', name: 'VIP', quantity: '50', price: '20000', pricing_mode: 'base_plus_platform_fee', active: true },
    ];
    render(<EventTicketTypesEditor tickets={tickets} onChange={vi.fn()} eventCapacity="250" onEventCapacityChange={vi.fn()} feePercent={5} tariffCatalog={catalog}/>);
    expect(screen.getAllByRole('button', { name: /Ver desglose de comisiones/ })).toHaveLength(2);
    expect(document.getElementById('ticket-simulator-general').hidden).toBe(true);
    expect(document.getElementById('ticket-simulator-vip').hidden).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: /Ver desglose de comisiones/ })[0]);
    expect(document.getElementById('ticket-simulator-general').hidden).toBe(false);
    expect(document.getElementById('ticket-simulator-vip').hidden).toBe(true);
    expect(screen.getAllByText(/Entradas disponibles/)[0]).toBeTruthy();
  });

  it('reports price changes from the inverse calculator only after an explicit action', () => {
    const onChange = vi.fn();
    const tickets = [{ id: 'general', name: 'General', quantity: '10', price: '10000', pricing_mode: 'final_price', active: true }];
    render(<EventTicketTypesEditor tickets={tickets} onChange={onChange} eventCapacity="10" onEventCapacityChange={vi.fn()} feePercent={5} tariffCatalog={catalog}/>);
    fireEvent.click(screen.getByRole('button', { name: /Ver desglose de comisiones/ }));
    fireEvent.change(screen.getByLabelText('¿Cuánto querés recibir neto por entrada?'), { target: { value: '9000' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Usar este precio' }));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ id: 'general', price: expect.any(String) })]);
  });
  it('automatically recalculates the summary and conditionally shows MP details', () => {
    function Editor() {
      const [tickets, setTickets] = useState([{ id: 'general', name: 'General', quantity: '', price: '25000', active: true }]);
      const [capacity, setCapacity] = useState('200');
      return <EventTicketTypesEditor tickets={tickets} onChange={setTickets} eventCapacity={capacity} onEventCapacityChange={setCapacity} feePercent={8} tariffCatalog={catalog}/>;
    }
    render(<Editor/>);
    const summary = screen.getByRole('region', { name: 'Resumen estimado del evento' });
    const value = (label) => within(summary).getByText(label).nextElementSibling.textContent;
    expect(value('Entradas disponibles')).toBe('200');
    expect(value('Ingresos brutos')).toMatch(/5\.000\.000,00/);
    expect(value('Comisión IdentifiKte estimada')).toMatch(/400\.000,00/);
    expect(value('Neto estimado organización')).toMatch(/4\.600\.000,00/);
    expect(screen.queryByText('Cargos MP estimados')).toBeNull();
    expect(screen.queryByLabelText('Porcentaje estimado de Mercado Pago')).toBeNull();
    fireEvent.change(screen.getByLabelText('Capacidad total del evento'), { target: { value: '100' } });
    expect(value('Ingresos brutos')).toMatch(/2\.500\.000,00/);
    fireEvent.change(screen.getByLabelText('Precio de entrada 1'), { target: { value: '10000' } });
    expect(value('Ingresos brutos')).toMatch(/1\.000\.000,00/);
    fireEvent.change(screen.getByLabelText('Forma de cobro para la estimación'), { target: { value: 'mercadopago' } });
    expect(value('Cargos MP estimados')).toMatch(/53\.119,00/);
    expect(value('Neto estimado organización')).toMatch(/866\.881,00/);
    fireEvent.click(screen.getByRole('button', { name: /Ver desglose/ }));
    expect(screen.getByLabelText('Porcentaje estimado de Mercado Pago')).toBeTruthy();
    expect(screen.queryByLabelText('Entradas estimadas')).toBeNull();
    fireEvent.change(screen.getByLabelText('Forma de cobro para la estimación'), { target: { value: 'manual_transfer' } });
    expect(screen.queryByText('Cargos MP estimados')).toBeNull();
    expect(value('Neto estimado organización')).toMatch(/920\.000,00/);
  });

});
