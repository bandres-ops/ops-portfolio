import { fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.getByText(/Entradas disponibles/)).toBeTruthy();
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
});
