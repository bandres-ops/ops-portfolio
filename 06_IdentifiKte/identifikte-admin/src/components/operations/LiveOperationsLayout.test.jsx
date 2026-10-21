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
          lastActivityLabel="Hace 12 h"
          formatDate={() => 'Sin fecha'}
          refreshing={false}
          onRefresh={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Publicado')).toBeTruthy();
    expect(screen.queryByText('Evento en curso')).toBeNull();
    expect(screen.getByText('Conexión activa')).toBeTruthy();
    expect(screen.getByText('Última actividad: Hace 12 h')).toBeTruthy();
    expect(screen.queryByText('En curso · En vivo')).toBeNull();
    expect(screen.getByRole('link', { name: /Puntos y asistencia/ }).getAttribute('href')).toBe('/event/event-a/operations/attendance');
    expect(screen.getByRole('link', { name: /Actividad/ }).getAttribute('href')).toBe('/event/event-a/operations/activity');
  });
});
