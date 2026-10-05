import { Suspense } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Link, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ProtectedRoute } from '../App';
import Wallet from '../pages/Wallet';
import OfflineWallet from '../pages/OfflineWallet';
import { ToastProvider } from '../context/ToastContext';
import { getOfflineTickets } from '../services/offlineWalletStore';
import api, { refreshAuthSession } from '../services/api';
import * as authService from '../services/authService';

vi.mock('../services/api', () => ({
  default: { get: vi.fn() },
  refreshAuthSession: vi.fn(),
  clearLegacyAuthStorage: vi.fn(),
}));
vi.mock('../services/authService', () => ({ getProfile: vi.fn(), login: vi.fn(), logout: vi.fn() }));
vi.mock('../components/layout/MobileShell', () => ({ MobileShell: ({ children }) => <div>{children}</div> }));
vi.mock('../pages/Splash', () => ({ default: () => <div>Checking session</div> }));

const createFakeIndexedDB = () => {
  const records = new Map();
  let upgraded = false;
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => {},
    deleteObjectStore: () => records.clear(),
    close: () => {},
    transaction: () => {
      const transaction = {};
      const complete = () => queueMicrotask(() => transaction.oncomplete?.());
      transaction.objectStore = () => ({
        clear: () => { records.clear(); complete(); },
        put: (record) => { records.set(record.offlineTicketId, structuredClone(record)); complete(); },
        delete: (key) => { records.delete(key); complete(); },
        getAll: () => {
          const request = {};
          queueMicrotask(() => {
            request.result = [...records.values()].map((record) => structuredClone(record));
            request.onsuccess?.();
            complete();
          });
          return request;
        },
      });
      return transaction;
    },
  };
  return {
    records,
    open: () => {
      const request = {};
      queueMicrotask(() => {
        request.result = db;
        if (!upgraded) {
          upgraded = true;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });
      return request;
    },
  };
};

function FlowRoutes() {
  return (
    <>
      <Link to="/private">Abrir sección protegida</Link>
      <Suspense fallback={<div>Checking session</div>}>
        <Routes>
          <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
          <Route path="/wallet/offline" element={<OfflineWallet />} />
          <Route path="/private" element={<ProtectedRoute><div>Private account content</div></ProtectedRoute>} />
          <Route path="/login" element={<div>Login route</div>} />
        </Routes>
      </Suspense>
    </>
  );
}

const renderFlow = (initialEntry) => render(
  <AuthProvider>
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider><FlowRoutes /></ToastProvider>
    </MemoryRouter>
  </AuthProvider>,
);

describe('complete offline QR flow', () => {
  let fakeIndexedDB;
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    fakeIndexedDB = createFakeIndexedDB();
    vi.stubGlobal('indexedDB', fakeIndexedDB);
    refreshAuthSession.mockResolvedValue({ accessToken: 'ephemeral-session-token' });
    authService.getProfile.mockResolvedValue({ id: 'attendee-a', fullName: 'Online profile' });
  });

  it('persists online QR, reloads into limited offline wallet, and never authenticates protected routes', async () => {
    const ticket = {
      id: 'registration-offline-1',
      event_id: 'event-offline-1',
      event_name: 'Synthetic offline event',
      ticket_type: 'General',
      payment_status: 'paid',
      checked_in: false,
      start_date: '2026-11-01T10:00:00.000Z',
      end_date: '2026-11-01T18:00:00.000Z',
      qr_payload: `idk:v1:event-offline-1:registration-offline-1:${'c'.repeat(22)}`,
    };
    api.get.mockResolvedValueOnce({ data: { data: { allPurchases: [ticket] } } });
    const online = renderFlow('/wallet');
    expect(await screen.findByText('Synthetic offline event')).toBeInTheDocument();
    await waitFor(async () => expect(await getOfflineTickets()).toHaveLength(1));
    expect(fakeIndexedDB.records.size).toBe(1);
    online.unmount();

    refreshAuthSession.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));
    const offline = renderFlow('/wallet/offline');
    expect(await screen.findByText('Entradas sin conexión')).toBeInTheDocument();
    expect(await screen.findByText('Synthetic offline event')).toBeInTheDocument();
    expect(screen.getByLabelText('QR de entrada guardada').querySelector('svg')).toBeInTheDocument();
    expect(screen.queryByText('Private account content')).not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);

    await userEvent.setup().click(screen.getByText('Abrir sección protegida'));
    expect(await screen.findByText('Login route')).toBeInTheDocument();
    expect(screen.queryByText('Private account content')).not.toBeInTheDocument();
    offline.unmount();
  });
});
