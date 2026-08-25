import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CheckpointsPage from '../CheckpointsPage';
import api from '../../services/api';

const entitlement = { current: { status: 'ready', allowed: false, retry: vi.fn() } };
const auth = { current: { user: { permissions: { 'location.read': true, 'location.update': true } } } };

vi.mock('../../hooks/useFeatureEntitlement', () => ({ useFeatureEntitlement: () => entitlement.current }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside data-testid="sidebar" /> }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth.current }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));

describe('CheckpointsPage', () => {
  const renderPage = (path = '/event/event-1/checkpoints') => render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/event/:eventId/checkpoints" element={<CheckpointsPage />} />
      </Routes>
    </MemoryRouter>,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    entitlement.current = { status: 'ready', allowed: false, retry: vi.fn() };
    auth.current = { user: { permissions: { 'location.read': true, 'location.update': true } } };
  });

  it('shows locked UI and does not request checkpoints without entitlement', () => {
    renderPage();
    expect(screen.getByText('Checkpoints')).toBeInTheDocument();
    expect(screen.getByText('Mejorar plan')).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('loads the existing list when entitlement is allowed', async () => {
    entitlement.current = { status: 'ready', allowed: true, retry: vi.fn() };
    api.get.mockResolvedValue({ data: { data: { checkpoints: [{ id: 'gate-a', name: 'Acceso norte', description: '', lat: -34.6, lng: -58.4, radius: 50 }] } } });
    renderPage();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/events/event-1/settings/checkpoints'));
    expect(await screen.findByText('Acceso norte')).toBeInTheDocument();
  });

  it('creates and edits checkpoints through the existing settings endpoint', async () => {
    entitlement.current = { status: 'ready', allowed: true, retry: vi.fn() };
    const existing = [{ id: 'gate-a', name: 'Acceso norte', description: '', lat: -34.6, lng: -58.4, radius: 50 }];
    api.get.mockResolvedValue({ data: { data: { checkpoints: existing } } });
    api.patch
      .mockResolvedValueOnce({ data: { data: { checkpoints: [...existing, { id: 'gate-b', name: 'Acceso sur', description: '', lat: -34.61, lng: -58.41, radius: 60 }] } } })
      .mockResolvedValueOnce({ data: { data: { checkpoints: [{ ...existing[0], name: 'Acceso norte editado' }] } } });
    renderPage();
    expect(await screen.findByText('Acceso norte')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nuevo checkpoint/i }));
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Acceso sur' } });
    const numberFields = screen.getAllByRole('spinbutton');
    fireEvent.change(numberFields[0], { target: { value: '-34.61' } });
    fireEvent.change(numberFields[1], { target: { value: '-58.41' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(
      '/api/events/event-1/settings/checkpoints',
      expect.objectContaining({ checkpoints: expect.arrayContaining([expect.objectContaining({ name: 'Acceso sur', lat: -34.61, lng: -58.41 })]) }),
    ));
    expect(await screen.findByText('Acceso sur')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Acceso norte' }));
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Acceso norte editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Acceso norte editado')).toBeInTheDocument();
  });

  it('keeps mutation controls hidden without location.update permission', async () => {
    entitlement.current = { status: 'ready', allowed: true, retry: vi.fn() };
    auth.current = { user: { permissions: { 'location.read': true, 'location.update': false } } };
    api.get.mockResolvedValue({ data: { data: { checkpoints: [] } } });
    renderPage();
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Nuevo checkpoint/i })).not.toBeInTheDocument();
  });
});
