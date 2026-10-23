import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import TicketPriceSimulator from './TicketPriceSimulator';
import { PRICE_MODES } from '../../utils/ticketPricing';

function renderSimulator(mode = PRICE_MODES.FINAL) {
  return render(<TicketPriceSimulator
    price="10000"
    onPriceChange={() => {}}
    pricingMode={mode}
    onPricingModeChange={() => {}}
    feePercent={8}
  />);
}

describe('TicketPriceSimulator', () => {
  it('shows the final-price total and the estimated organizer net', () => {
    renderSimulator();
    expect(screen.getByText(/el participante paga/i)).toBeTruthy();
    expect(screen.getAllByText(/10\.000,00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/8\.668,81/)).toBeTruthy();
    expect(screen.getByRole('option', { name: /35 días/ })).toBeTruthy();
    expect(screen.getByText(/identifikte no custodia ni libera esos fondos/i)).toBeTruthy();
  });

  it('supports a base price plus IdentifiKte fee and the inverse net calculator', () => {
    renderSimulator(PRICE_MODES.BASE_PLUS_PLATFORM_FEE);
    expect(screen.getByText(/10\.800,00/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Objetivo neto por entrada'), { target: { value: '10000' } });
    expect(screen.getByText(/Precio base estimado para recibir al menos/)).toBeTruthy();
  });

  it('keeps add-ons and discounts in the local simulation without changing the saved ticket price', () => {
    renderSimulator();
    fireEvent.change(screen.getByLabelText('Adicionales por compra en ARS'), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('Descuento aplicado en ARS'), { target: { value: '500' } });
    expect(screen.getAllByText(/11\.500,00/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Precio de entrada en ARS').value).toBe('10000');
  });
});
