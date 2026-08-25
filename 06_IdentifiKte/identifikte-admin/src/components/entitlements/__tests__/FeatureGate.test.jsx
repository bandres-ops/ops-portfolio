import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { FeatureGate } from '../FeatureGate';

const entitlementState = { current: { status: 'ready', allowed: false, retry: vi.fn() } };

vi.mock('../../../hooks/useFeatureEntitlement', () => ({
  useFeatureEntitlement: () => entitlementState.current,
}));
vi.mock('../../layout/Sidebar', () => ({ Sidebar: () => <aside data-testid="sidebar" /> }));
vi.mock('../../ui/PageLoader', () => ({ PageLoader: ({ text }) => <div>{text}</div> }));
vi.mock('../../ui/Button', () => ({ Button: ({ children }) => <button>{children}</button> }));
vi.mock('../../PageErrorBanner', () => ({ default: ({ message, onRetry }) => <div><span>{message}</span><button onClick={onRetry}>retry</button></div> }));

const renderGate = () => render(
  <MemoryRouter>
    <FeatureGate eventId="event-1" feature="LIVE_MAP" title="Mapa en vivo" description="Descripción comercial">
      <div data-testid="protected-map">mapa operativo</div>
    </FeatureGate>
  </MemoryRouter>
);

describe('FeatureGate', () => {
  beforeEach(() => {
    entitlementState.current = { status: 'ready', allowed: false, retry: vi.fn() };
  });

  it('does not mount protected content when the feature is locked', () => {
    renderGate();
    expect(screen.getByText('Mapa en vivo')).toBeInTheDocument();
    expect(screen.getByText('Mejorar plan')).toBeInTheDocument();
    expect(screen.queryByTestId('protected-map')).not.toBeInTheDocument();
    expect(screen.queryByText(/LIVE_MAP/)).not.toBeInTheDocument();
  });

  it('mounts protected content for an allowed entitlement', () => {
    entitlementState.current = { status: 'ready', allowed: true, retry: vi.fn() };
    renderGate();
    expect(screen.getByTestId('protected-map')).toBeInTheDocument();
    expect(screen.queryByText('Mejorar plan')).not.toBeInTheDocument();
  });

  it('keeps entitlement failures separate from upgrade messaging', () => {
    entitlementState.current = { status: 'error', allowed: false, retry: vi.fn() };
    renderGate();
    expect(screen.getByText('No pudimos verificar el acceso a esta función.')).toBeInTheDocument();
    expect(screen.queryByText('Mejorar plan')).not.toBeInTheDocument();
  });
});
