import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FinancialDashboardPage from '../FinancialDashboardPage';
import api from '../../services/api';

const { toast } = vi.hoisted(() => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'owner', permissions: {} } }),
}));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../hooks/useOrganizationFeatureEntitlement', () => ({
  useOrganizationFeatureEntitlement: () => ({ status: 'ready', allowed: true }),
}));
vi.mock('../../components/entitlements/FeatureGate', () => ({ FeatureGate: ({ children }) => children }));
vi.mock('../AdvancedAnalyticsPage', () => ({
  AnalyticsContent: ({ section }) => <div>Analytics {section}</div>,
}));
vi.mock('../../components/reports/OperationalAnalyticsContent', () => ({
  default: () => <div>Operación</div>,
}));
vi.mock('../../components/reports/OrganizationAnalyticsSection', () => ({
  default: () => <div>Asistencia de la organización</div>,
}));
vi.mock('../../components/reports/PostEventReportSection', () => ({
  default: () => <div>Informe final</div>,
}));
vi.mock('recharts', () => {
  const Container = ({ children }) => <div>{children}</div>;
  const Empty = () => null;
  return {
    ComposedChart: Container,
    ResponsiveContainer: Container,
    Bar: Empty,
    Area: Empty,
    Line: Empty,
    XAxis: Empty,
    YAxis: Empty,
    CartesianGrid: Empty,
    Tooltip: Empty,
    Legend: Empty,
  };
});
const report = {
  scope: 'organization',
  summary: {
    currency: 'ARS',
    defaultCurrency: 'ARS',
    feePercent: 8,
    totalIncome: 10000,
    pendingCollection: 2000,
    ticketsPaid: 2,
    ticketsSold: 2,
    ticketsPending: 1,
    ticketsRefunded: 1,
    checkIns: 1,
    averagePerRegistration: 5000,
    projectedRevenue: 20000,
    totalsByCurrency: [
      { currency: 'ARS', totalIncome: 10000, pendingCollection: 2000, averagePerRegistration: 5000 },
    ],
  },
  events: [
    {
      eventId: 'event-1',
      eventName: 'Evento de prueba',
      eventSlug: 'prueba',
      eventStatus: 'finished',
      // Midday keeps this fixture on the same calendar day in local and CI timezones.
      eventDate: '2026-11-01T12:00:00Z',
      currency: 'ARS',
      income: 10000,
      ticketsPaid: 2,
      ticketsSold: 2,
      ticketsPending: 1,
      checkIns: 1,
    },
  ],
  monthly: [],
  daily: [],
  ticketCategories: [],
  addons: { income: 0, projected: 0, details: [] },
  recentMovements: [],
};
const mount = (url = '/reports') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/reports" element={<FinancialDashboardPage />} />
        <Route path="/event/:eventId/reports" element={<FinancialDashboardPage />} />
      </Routes>
    </MemoryRouter>
  );
beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (url) => {
    if (url.endsWith('/stats')) return { data: { data: { totalRegistrations: 4 } } };
    if (url.endsWith('/export'))
      return {
        data: new Blob(['file']),
        headers: { 'content-disposition': 'attachment; filename="reporte-prueba.xlsx"' },
      };
    if (url.includes('/financial-summary')) return { data: { data: { byCurrency: [] } } };
    return { data: { data: structuredClone(report) } };
  });
  URL.createObjectURL = vi.fn(() => 'blob:financial-report');
  URL.revokeObjectURL = vi.fn();
});
describe('FinancialDashboardPage characterization', () => {
  it.each(['/reports', '/event/event-1/reports', '/reports?tab=sales', '/event/event-1/reports?tab=sales'])(
    'preserves the rendered report markup for %s',
    async (url) => {
      const view = mount(url);
      await waitFor(() => expect(screen.queryByText('Cargando dashboard financiero...')).toBeNull());
      if (url.includes('tab=sales')) {
        await screen.findByText('No hay pagos online registrados para este alcance.');
      }
      const markup = view.container.cloneNode(true);
      for (const element of markup.querySelectorAll('*')) {
        for (const attribute of element.attributes) {
          attribute.value = attribute.value.replace(/_r_[a-z0-9]+_/g, '_react-id_');
        }
      }
      expect(markup).toMatchSnapshot();
    }
  );
  it('loads the owner report and keeps organization summary, currencies and report tabs', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Reportes', exact: true })).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/superadmin/owner-finance-dashboard'));
    expect(await screen.findByRole('button', { name: 'Finanzas', exact: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar reporte' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Cargando dashboard financiero...')).toBeNull());
    expect(screen.getAllByText(/ARS/).length).toBeGreaterThan(0);
    expect(api.get.mock.calls.filter(([url]) => url.endsWith('finance-dashboard'))).toHaveLength(1);
  });
  it('loads event-only report and stats without exposing organization export', async () => {
    mount('/event/event-1/reports');
    expect(await screen.findByRole('heading', { name: 'Reportes del evento' })).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/events/event-1/stats'));
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/finance-dashboard');
    expect(screen.queryByRole('button', { name: 'Exportar reporte' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Operación', exact: true })).toBeInTheDocument();
  });
  it('switches to finance and attendance tabs without reloading the dashboard', async () => {
    mount();
    await waitFor(() => expect(screen.queryByText('Cargando dashboard financiero...')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Finanzas', exact: true }));
    expect(await screen.findByRole('button', { name: 'Período financiero' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Asistencia', exact: true }));
    expect(await screen.findByText('Asistencia de la organización')).toBeInTheDocument();
    expect(api.get.mock.calls.filter(([url]) => url.endsWith('owner-finance-dashboard'))).toHaveLength(1);
  });
  it('keeps the XLSX endpoint, blob response, pagination and server filename', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Exportar reporte' }));
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/api/superadmin/owner-finance-dashboard/export', {
        params: { page: 1, limit: 100 },
        responseType: 'blob',
      })
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Reporte descargado correctamente.'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:financial-report');
    expect(click.mock.instances[0].download).toBe('reporte-prueba.xlsx');
    click.mockRestore();
  });
  it('keeps period and daily/monthly filters independent from report loading', async () => {
    mount('/reports?tab=sales');
    expect(await screen.findByRole('button', { name: 'Período financiero' })).toBeInTheDocument();
    const daily = screen.getByRole('button', { name: 'Diario', exact: true });
    const monthly = screen.getByRole('button', { name: 'Mensual', exact: true });
    expect(monthly).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(daily);
    expect(daily).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(monthly);
    expect(monthly).toHaveAttribute('aria-pressed', 'true');
    expect(api.get.mock.calls.filter(([url]) => url.endsWith('owner-finance-dashboard'))).toHaveLength(1);
  });
  it('shows the server error and allows retrying the same report', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { error: { message: 'No disponible' } } } });
    mount();
    expect(await screen.findByText('No disponible')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    await waitFor(() =>
      expect(api.get.mock.calls.filter(([url]) => url.endsWith('owner-finance-dashboard'))).toHaveLength(2)
    );
  });
});
