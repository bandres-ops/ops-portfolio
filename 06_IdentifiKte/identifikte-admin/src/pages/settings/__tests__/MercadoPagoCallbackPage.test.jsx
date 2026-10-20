import React, { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const { apiPost, navigate, toast } = vi.hoisted(() => ({
  apiPost: vi.fn(),
  navigate: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('../../../services/api', () => ({ default: { post: apiPost } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

import MercadoPagoCallbackPage from '../MercadoPagoCallbackPage';

describe('Mercado Pago OAuth callback page', () => {
  beforeEach(() => {
    apiPost.mockResolvedValue({ data: { success: true, data: { status: 'connected' } } });
    window.history.replaceState({}, '', '/settings/billing/mp-callback?code=auth-code&state=opaque-state');
  });

  afterEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('submits a provider callback once in StrictMode and immediately removes OAuth data from the URL', async () => {
    render(<StrictMode><MercadoPagoCallbackPage /></StrictMode>);

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1));
    expect(apiPost).toHaveBeenCalledWith('/api/organization/billing/mercadopago/callback', {
      code: 'auth-code', state: 'opaque-state',
    });
    expect(window.location.search).toBe('');
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Mercado Pago vinculado exitosamente'));
    expect(toast.error).not.toHaveBeenCalled();
  });
});
