import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LiveOperationsLayout } from './LiveOperationsLayout';

describe('LiveOperationsLayout navigation and freshness labels', () => {
  it('distinguishes the published event status from live connection and last activity', () => {
    render(
      <MemoryRouter>
        <LiveOperationsLayout
          eventId="event-a"
          event={{ status: 'active', name: 'Evento de prueba', start_date: null, locationLabel: 'Buenos Aires' }}
          connectionState="connected"
          lastActivityAt="2026-10-20T00:00:00Z"
          lastActivityLabel="Hace 12 h"
          formatDate={() => 'Sin fecha'}
          refreshing={false}
          onRefresh={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Estado administrativo: Activo')).toBeTruthy();
    expect(screen.queryByText('Evento en curso')).toBeNull();
    expect(screen.getByText('Conexión al servidor: activa')).toBeTruthy();
    expect(screen.getByText('Sin actividad reciente · Hace 12 h')).toBeTruthy();
    expect(screen.queryByText('En curso · En vivo')).toBeNull();
    expect(screen.getByRole('link', { name: /Puntos y asistencia/ }).getAttribute('href')).toBe('/event/event-a/operations/attendance');
    expect(screen.getByRole('link', { name: /Actividad/ }).getAttribute('href')).toBe('/event/event-a/operations/activity');
  });

  it('shows no recorded activity without presenting an absent timestamp as a current signal', () => {
    render(<MemoryRouter><LiveOperationsLayout eventId="event-a" event={{ status: 'active', name: 'Evento de prueba' }} connectionState="connected" lastActivityLabel="Sin actividad" formatDate={() => 'Sin fecha'} refreshing={false} onRefresh={() => {}} /></MemoryRouter>);
    expect(screen.getByText('Última actividad · Sin actividad')).toBeTruthy();
  });
});
