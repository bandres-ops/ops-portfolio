import { describe, expect, it } from 'vitest';
import {
  filterRegistrationsByAddon,
  getAddonFilterOptions,
  getPaymentRate,
  getStatusLabel,
} from '../eventDashboardFilters';

describe('eventDashboardFilters', () => {
  it('extracts only priced or limited addon options from sectioned schemas', () => {
    expect(getAddonFilterOptions({ sections: [{ fields: [
      { key: 'meal', label: 'Comida', type: 'select', options: [{ value: 'yes', label: 'Sí', price: 100 }] },
      { key: 'color', label: 'Color', type: 'select', options: [{ value: 'red', label: 'Rojo' }] },
      { key: 'parking', label: 'Estacionamiento', type: 'checkbox', limit: 10 },
    ] }] })).toEqual([
      { label: 'Comida: Sí', filterKey: 'meal::yes' },
      { label: 'Estacionamiento: Sí', filterKey: 'parking::__checked__' },
    ]);
  });

  it('filters checked and selected addon registrations without mutating input', () => {
    const registrations = [
      { id: 1, additional_data: { parking: true } },
      { id: 2, additional_data: { parking: 'false', meal: 'standard' } },
      { id: 3, additional_data: { meal: 'standard' } },
    ];
    expect(filterRegistrationsByAddon(registrations, 'parking::__checked__').map(({ id }) => id)).toEqual([1]);
    expect(filterRegistrationsByAddon(registrations, 'meal::standard').map(({ id }) => id)).toEqual([2, 3]);
    expect(registrations).toHaveLength(3);
  });

  it('preserves payment-rate and status-label behavior', () => {
    expect(getPaymentRate({ paid: '3', total: '4' })).toBe(75);
    expect(getPaymentRate(null)).toBe(0);
    expect(getStatusLabel('manual_approved')).toBe('Aprobados manuales');
    expect(getStatusLabel('unknown')).toBe('Todos');
  });
});
