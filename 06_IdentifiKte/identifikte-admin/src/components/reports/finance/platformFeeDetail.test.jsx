import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DollarSign } from 'lucide-react';
import { platformFeeDetail } from './platformFeeDetail.js';
import FinanceMetricCards from './FinanceMetricCards.jsx';
import { buildOrganizationMetricCards } from './organizationMetricCards.js';
const fees = (rates, amount, totalsByCurrency = []) => ({ rates, amount, totalsByCurrency, complete: true, unknownRate: false });

describe('IdentifiKte fee in revenue cards', () => {
  it('shows the plan percentage and fee in the same card without changing revenue', () => {
    const { metrics } = buildOrganizationMetricCards({
      report: { summary: { totalIncome: 7513000, feePercent: 2, platformFees: fees([5], 375650) } },
      currency: 'ARS', collectionRate: 97.3,
    });
    render(React.createElement(FinanceMetricCards, { financeCards: [metrics[0]] }));
    expect(screen.getByText(/7\.513\.000/)).toBeTruthy();
    expect(screen.getByText('− 5% IdentifiKte · $ 375.650,00 ARS')).toBeTruthy();
  });

  it('uses the recorded amounts including zero fees instead of recalculating', () => {
    expect(platformFeeDetail({ totalIncome: 5000, feePercent: 2, platformFees: fees([7.5], 7.57) }, 'ARS'))
      .toBe('− 7,5% IdentifiKte · $\u00a07,57 ARS');
    expect(platformFeeDetail({ totalIncome: 100, feePercent: 5, platformFees: fees([0], 0) }, 'ARS'))
      .toBe('− 0% IdentifiKte · $\u00a00,00 ARS');
  });

  it('keeps currencies separate and does not invent missing rates or income', () => {
    const detail = platformFeeDetail({ platformFees: fees([5, 8], null, [
      { currency: 'ARS', amount: 50 }, { currency: 'USD', amount: 10 },
    ]) });
    expect(detail).toContain('5% / 8%');
    expect(detail).toContain('$\u00a050,00 ARS');
    expect(detail).toContain('$10.00 USD');
    expect(platformFeeDetail({}, 'ARS')).toContain('no disponible');
    expect(platformFeeDetail({ platformFees: { complete: false } }, 'ARS')).toContain('faltan datos históricos');
  });

  it('keeps unrelated cards without a commission detail', () => {
    render(<FinanceMetricCards financeCards={[{ label: 'Otros cobros', value: '100', icon: DollarSign }]} />);
    expect(screen.queryByText(/IdentifiKte/)).toBeNull();
  });
});
