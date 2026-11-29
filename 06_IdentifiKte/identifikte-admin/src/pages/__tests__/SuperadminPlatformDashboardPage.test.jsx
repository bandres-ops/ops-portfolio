import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SuperadminPlatformDashboardPage from '../SuperadminPlatformDashboardPage';

vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../components/ui/PageHeader', () => ({ PageHeader: () => null }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));
import api from '../../services/api';
const zero = { current: 0, previous: 0, currency: null, currentByCurrency: [], previousByCurrency: [] };

describe('superadmin all-method commission dashboard', () => {
  it('renders the full empty report without confusing unknown currency or cash collections', async () => {
    api.get.mockImplementation(async (url) => ({ data: { data: url.includes('/organizations') ? { organizations: [] } : {
      metrics: { mrr: { ...zero, activeSubscriptions: 0 }, commissionsCollected: zero, commissionsReceivable: zero, processedVolume: zero },
      commissions: { earned: zero, collected: zero, receivable: zero, monthly: [], organizations: [] },
      platform: {}, alerts: {}, alertDetails: [], planDistribution: [], organizations: [], monthly: [],
    } } }));
    render(React.createElement(SuperadminPlatformDashboardPage));
    expect(await screen.findByText('Comisiones generadas · todos los medios')).toBeTruthy();
    expect(screen.getByText('Comisiones por cobrar a organizaciones')).toBeTruthy();
    expect(screen.getByText('Comisiones cobradas por IdentifiKte')).toBeTruthy();
  });
});
