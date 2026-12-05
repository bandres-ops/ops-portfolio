import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LiveOperationsLayout } from './LiveOperationsLayout';

describe('LiveOperationsLayout navigation and controls', () => {
  it('renders the section tabs with their routes and an icon-only connection indicator', () => {
    render(
      <MemoryRouter>
        <LiveOperationsLayout eventId="event-a" connectionState="connected" refreshing={false} onRefresh={() => {}} />
      </MemoryRouter>,
    );

    expect(screen.getByTitle('Conexión al servidor: activa')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Actualizar operación' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mapa/ }).getAttribute('href')).toBe('/event/event-a/operations/map');
    expect(screen.getByRole('link', { name: /Puntos y asistencia/ }).getAttribute('href')).toBe('/event/event-a/operations/attendance');
    expect(screen.getByRole('link', { name: /Actividad/ }).getAttribute('href')).toBe('/event/event-a/operations/activity');
  });

  it('shows only the navigation tabs when no live controls are provided', () => {
    render(<MemoryRouter><LiveOperationsLayout eventId="event-a" navigationOnly /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Actualizar operación' })).toBeNull();
    expect(screen.queryByTitle(/Conexión al servidor/)).toBeNull();
    expect(screen.getByRole('link', { name: /Resumen/ }).getAttribute('href')).toBe('/event/event-a/operations');
  });
});
