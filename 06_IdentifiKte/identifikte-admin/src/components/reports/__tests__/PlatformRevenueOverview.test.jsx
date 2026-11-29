import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PlatformRevenueOverview from '../PlatformRevenueOverview';

const MetricCard = ({ label, metric }) => <article>{label}<span>{metric.current ?? 'Sin datos'}</span></article>;
describe('platform income overview', () => {
  it('shows commissions from all sources and separates generated, collected and receivable amounts', () => {
    render(React.createElement(PlatformRevenueOverview, { MetricCard, data: { metrics: { mrr: { current: 100 } }, commissions: {
      earned: { current: 190, estimatedCount: 1 }, collected: { current: 50 }, receivable: { current: 140 },
    } } }));
    expect(screen.getByText('Comisiones generadas · todos los medios')).toBeTruthy();
    expect(screen.getByText('Comisiones cobradas por IdentifiKte')).toBeTruthy();
    expect(screen.getByText('Comisiones por cobrar a organizaciones')).toBeTruthy();
    expect(screen.getByText('190')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('140')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('estimada');
  });
  it('does not manufacture zero income when the new report is unavailable', () => {
    render(React.createElement(PlatformRevenueOverview, { MetricCard, data: { metrics: { mrr: { current: 0 }, commissionsCollected: { current: 10 } } } }));
    expect(screen.getAllByText('Sin datos')).toHaveLength(2);
  });
});
