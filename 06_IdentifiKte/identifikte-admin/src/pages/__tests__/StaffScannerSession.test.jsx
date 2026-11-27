import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import StaffScannerPage from '../StaffScannerPage';
const state = vi.hoisted(() => ({ user: { id: 'user-a', organizationId: 'org-a' }, get: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, logout: vi.fn() }) }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../hooks/useStaffLocation', () => ({
  useStaffLocation: () => ({ locationStatus: 'idle', startGPS: vi.fn() }),
}));
vi.mock('../../hooks/useFeatureEntitlement', () => ({
  useFeatureEntitlement: () => ({ status: 'ready', allowed: false }),
}));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../services/api', () => ({ default: { get: state.get, post: vi.fn() } }));
vi.mock('../../services/offlineScannerStore', () => ({ isOfflineScannerSupported: () => false }));
const Page = () => (
  <MemoryRouter initialEntries={['/event/event-1/scanner']}>
    <Routes>
      <Route path="/event/:eventId/scanner" element={<StaffScannerPage />} />
    </Routes>
  </MemoryRouter>
);
beforeEach(() => {
  state.user = { id: 'user-a', organizationId: 'org-a' };
  state.get.mockReset();
  state.get.mockImplementation((url) =>
    Promise.resolve({
      data: {
        data: url.endsWith('/registrations')
          ? { registrations: [{ id: 'private', full_name: 'Owner A Person', email: 'private@example.test' }] }
          : {},
      },
    })
  );
});
it('clears the previous account search, selection and modal on a user switch', async () => {
  const view = render(<Page />);
  fireEvent.change(screen.getByPlaceholderText('Ingresar DNI o nombre manualmente'), {
    target: { value: 'Owner A' },
  });
  fireEvent.click(await screen.findByText('Owner A Person'));
  expect(screen.getByRole('button', { name: 'Validar Ingreso' })).toBeInTheDocument();
  state.user = { id: 'user-b', organizationId: 'org-a' };
  view.rerender(<Page />);
  expect(screen.queryByText('Owner A Person')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Validar Ingreso' })).not.toBeInTheDocument();
  expect(screen.getByPlaceholderText('Ingresar DNI o nombre manualmente')).toHaveValue('');
});
