import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ConfigurationPage from '../ConfigurationPage';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: { data: { event: { settings: {} } } } })) } }));
vi.mock('../../hooks/useFeatureEntitlement', () => ({ useFeatureEntitlement: () => ({ status: 'ready', allowed: true, retry: vi.fn() }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }) }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));

function Destination() {
  const location = useLocation();
  return <p>public-page{location.search}</p>;
}

describe('legacy event identity settings link', () => {
  it('redirects the removed tab to the appearance section of the public page editor', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/settings?tab=identity']}><Routes>
      <Route path="/event/:eventId/settings" element={<ConfigurationPage />} />
      <Route path="/event/:eventId/public-page" element={<Destination />} />
    </Routes></MemoryRouter>);

    await waitFor(() => expect(screen.getByText('public-page?section=appearance')).toBeInTheDocument());
  });

  it('opens scanner preferences in a floating dialog without leaving event settings', async () => {
    localStorage.clear();
    render(<MemoryRouter initialEntries={['/event/event-1/settings']}><Routes>
      <Route path="/event/:eventId/settings" element={<ConfigurationPage />} />
      <Route path="/event/:eventId/scanner" element={<p>scanner-route</p>} />
    </Routes></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: /Scanner/ }));
    expect(await screen.findByRole('dialog', { name: 'Configuración del scanner' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Cámara frontal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar preferencia' }));

    expect(localStorage.getItem('identifikte:scanner-preferences:event-1')).toContain('"facingMode":"user"');
    expect(screen.queryByText('scanner-route')).not.toBeInTheDocument();
  });
});
