import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import StaffScannerPage from '../StaffScannerPage';
import api from '../../services/api';
import { validateOfflineScan, markOfflineScannerCheckedIn, getPendingOfflineScans, settleOfflineScan } from '../../services/offlineScannerStore';

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'staff' }, logout: vi.fn() }) }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../hooks/useStaffLocation', () => ({ useStaffLocation: () => ({ locationStatus: 'idle', startGPS: vi.fn() }) }));
vi.mock('../../hooks/useFeatureEntitlement', () => ({ useFeatureEntitlement: () => ({ status: 'ready', allowed: false }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../../services/offlineScannerStore', () => ({
  getOfflineScannerStatus: vi.fn().mockResolvedValue({ supported: true, ready: true, recordsCount: 1, pending: 0 }),
  getPendingOfflineScans: vi.fn().mockResolvedValue([]),
  isOfflineScannerSupported: vi.fn(() => true),
  markOfflineScannerCheckedIn: vi.fn(),
  replaceOfflineScannerCache: vi.fn(),
  settleOfflineScan: vi.fn(),
  validateOfflineScan: vi.fn(),
}));

describe('StaffScannerPage offline credential handling', () => {
  const renderPage = () => render(
    <MemoryRouter initialEntries={['/event/event-1/scanner']}>
      <Routes><Route path="/event/:eventId/scanner" element={<StaffScannerPage />} /></Routes>
    </MemoryRouter>,
  );

  const selectParticipant = async (qrCodeValue) => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/registrations')) return Promise.resolve({ data: { data: { registrations: [{ id: 'registration-1', full_name: 'Participante de prueba', email: 'person@example.test', qrCodeValue, checked_in: false }] } } });
      return Promise.resolve({ data: { data: {} } });
    });
    renderPage();
    fireEvent.change(screen.getByPlaceholderText('Ingresar DNI o nombre manualmente'), { target: { value: 'Participante' } });
    fireEvent.click(await screen.findByText('Participante de prueba'));
    fireEvent.click(screen.getByRole('button', { name: 'Validar Ingreso' }));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    api.post.mockRejectedValue(new Error('network unavailable'));
    validateOfflineScan.mockResolvedValue({ status: 'valid', id: 'offline-scan-1', scannedAt: new Date().toISOString(), pending: 1, registration: { id: 'registration-1', full_name: 'Participante de prueba' } });
  });

  it('does not consult or write the legacy offline cache for p1 when the backend is unavailable', async () => {
    await selectParticipant('identifikte:idk:p1:'.concat('a'.repeat(64)));

    expect(await screen.findByText('No se pudo verificar el QR permanente')).toBeInTheDocument();
    expect(screen.getByText('Este código requiere conexión al servidor. No se autorizó el ingreso.')).toBeInTheDocument();
    expect(validateOfflineScan).not.toHaveBeenCalled();
    expect(markOfflineScannerCheckedIn).not.toHaveBeenCalled();
  });

  it.each(['identifikte:idk:v1:legacy-ticket', 'identifikte:idk:v2:legacy-ticket'])('keeps %s on the existing offline validation path', async (qrCodeValue) => {
    await selectParticipant(qrCodeValue);

    await waitFor(() => expect(validateOfflineScan).toHaveBeenCalledWith('event-1', qrCodeValue.slice('identifikte:'.length)));
    expect(await screen.findByText('Acceso validado sin conexión')).toBeInTheDocument();
    expect(markOfflineScannerCheckedIn).not.toHaveBeenCalled();
  });
  it('keeps queued scans after HTTP 500', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    getPendingOfflineScans.mockResolvedValueOnce([{ id: 'scan-1', code: 'idk:v1:test', scanned_at: '2026-10-30T00:00:00Z' }]);
    api.get.mockResolvedValue({ data: { data: { records: [], nextOffset: null } } });
    api.post.mockRejectedValue({ response: { status: 500, data: { error: { message: 'Synthetic server failure' } } } });
    renderPage();
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/offline-cache'), expect.any(Object)));
    expect(settleOfflineScan).not.toHaveBeenCalled();
  });

});
