import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LiveOperationsLayout } from './LiveOperationsLayout';

describe('LiveOperationsLayout freshness labels', () => {
  it('distinguishes the event schedule from the live data connection and last activity', () => {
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

    expect(screen.getByText('Evento en curso')).toBeTruthy();
    expect(screen.getByText('Conexión activa')).toBeTruthy();
    expect(screen.getByText('Última actividad: Hace 12 h')).toBeTruthy();
    expect(screen.queryByText('En curso · En vivo')).toBeNull();
  });
});
