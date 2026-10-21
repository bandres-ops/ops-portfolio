import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ParticipantsPage from './ParticipantsPage';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'owner', organizationId: 'org-1', organizationName: 'Organización' } }) }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));

describe('ParticipantsPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    api.get.mockReset().mockImplementation((url) => {
      if (url === '/api/organization/participants') return Promise.resolve({ data: { data: { participants: [{ id: 'profile-1', full_name: 'Ada Participante', email: 'ada@example.test', card_number: '000123', card_status: 'ISSUED' }], total: 1 } } });
      if (url === '/api/organization/participants/profile-1') return Promise.resolve({ data: { data: {
        participant: { id: 'profile-1', full_name: 'Ada Participante', email: 'ada@example.test' },
        card: { card_number: '000123', operational_status: 'ISSUED' },
        activeCredential: { credential_type: 'physical', status: 'active', issued_at: '2026-10-20T12:00:00Z' },
        credentials: [{ id: 'credential-1', credential_type: 'physical', status: 'active', issued_at: '2026-10-20T12:00:00Z' }],
        history: [{ id: 'history-1', action: 'ISSUED', occurred_at: '2026-10-20T12:00:00Z' }],
        events: [{ registration_id: 'registration-1', event_id: 'event-1', event_name: 'Caminata de prueba', ticket_type: 'General', payment_status: 'paid', checked_in: true, created_at: '2026-10-20T12:00:00Z' }],
      } } });
      if (url === '/api/organization/branding') return Promise.resolve({ data: { data: { branding: null } } });
      if (url === '/api/organization/card-templates/active') return Promise.resolve({ data: { data: null } });
      return Promise.resolve({ data: { data: {} } });
    });
  });

  it('translates carnet states and connects the person to linked event, payment, and attendance', async () => {
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);

    expect(screen.getByRole('textbox', { name: 'Buscar participantes por nombre, correo o teléfono' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver participante Ada Participante' }));

    expect(await screen.findByText('Estado físico: Emitido')).toBeInTheDocument();
    expect(screen.getByText('Credencial: Activa')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Caminata de prueba' })).toHaveAttribute('href', '/event/event-1');
    expect(screen.getByText('Pago: Pagada')).toBeInTheDocument();
    expect(screen.getByText('Asistencia registrada')).toBeInTheDocument();
    expect(screen.queryByText('ISSUED')).toBeNull();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/organization/participants/profile-1'));
  });
});
