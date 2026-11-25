import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ConfigurationPage from '../ConfigurationPage';
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('../../services/api', () => ({ default: { get: mocks.get, patch: mocks.patch } }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => mocks.toast }));
vi.mock('../../hooks/useFeatureEntitlement', () => ({
  useFeatureEntitlement: () => ({ status: 'ready', allowed: false, retry: vi.fn() }),
}));
vi.mock('../../hooks/usePricingContext', () => ({
  usePricingContext: () => ({ feePercent: 7, tariffCatalog: [], loading: false, error: null }),
}));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../components/settings/EmergencyControlsSection', () => ({
  default: () => <div>Emergency controls</div>,
}));
const saved = {
  capacity: 100,
  price: 500,
  sender_name: 'Equipo',
  email_sender: 'reply@example.test',
  custom_email_message: 'Mensaje',
  payment_methods: {
    manual: {
      enabled: true,
      alias: 'synthetic.alias',
      cbu: '123',
      owner: 'Equipo',
      instructions: 'Instrucción',
    },
    mercado_pago: { enabled: false, access_token_configured: true },
  },
};
const Page = ({ tab = 'general' }) => (
  <MemoryRouter initialEntries={['/event/event-1/settings?tab=' + tab]}>
    <Routes>
      <Route path="/event/:eventId/settings" element={<ConfigurationPage />} />
    </Routes>
  </MemoryRouter>
);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue({
    data: { data: { event: { id: 'event-1', name: 'Evento de prueba', settings: saved } } },
  });
  mocks.patch.mockResolvedValue({ data: { data: { settings: {} } } });
});
describe('configuration characterization', () => {
  it.each(['general', 'billing', 'communication', 'integrations'])(
    'preserves the %s tab markup',
    async (tab) => {
      render(<Page tab={tab} />);
      await waitFor(() => expect(screen.queryByText('Cargando configuración...')).not.toBeInTheDocument());
      expect(document.body.innerHTML).toMatchSnapshot();
    }
  );
  it('saves communication as a partial settings payload', async () => {
    render(<Page tab="communication" />);
    fireEvent.change(await screen.findByLabelText(/Nombre del remitente/), {
      target: { value: 'Nuevo equipo' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Guardar/ }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    expect(mocks.patch.mock.calls[0]).toEqual([
      '/api/events/event-1/settings',
      {
        settings: expect.objectContaining({
          sender_name: 'Nuevo equipo',
          email_sender: 'reply@example.test',
          custom_email_message: 'Mensaje',
        }),
      },
    ]);
  });
  it('reports a load failure and ends the loading screen', async () => {
    mocks.get.mockRejectedValue(new Error('synthetic load failure'));
    render(<Page />);
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('No pudimos cargar la configuración del evento.')
    );
    expect(screen.queryByText('Cargando configuración...')).not.toBeInTheDocument();
  });
});
