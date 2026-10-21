import { describe, expect, it } from 'vitest';

const { renderReportHtml, escapeHtml } = require('../../src/services/postEventReportRenderer');

const snapshot = {
  snapshotVersion: 1,
  finalizedAt: '2026-10-04T00:00:00.000Z',
  organizationName: 'Organización demo',
  event: { name: 'Evento demo', timezone: 'America/Argentina/Buenos_Aires', currency: 'ARS' },
  branding: { source: 'IDENTIFIKTE', organizationName: 'Organización demo', brandingOwnerName: 'Organización demo', theme: { primary: '#16c784' } },
  report: {
    event: { name: '<script>alert(1)</script>', organizationName: 'Organización demo', timezone: 'UTC', currency: 'ARS' },
    registration: { submitted: 10, eligible: 8, approved: 8 },
    attendance: { uniqueCheckedInRegistrations: 6, attendanceRate: 0.75, checkinPeak: { peakCount: 3, bucketMinutes: 15 } },
    finance: { status: 'COMPLETE', currencies: [{ currency: 'ARS', ticketSalesGrossMinor: 10000, refundsMinor: 1000, ticketSalesNetMinor: 9000 }] },
    operations: { summary: { staff: { availabilityRatio: 0.9 }, gps: { gpsUptimeRatio: 0.8 }, checkpoints: { completionRatio: 1 }, incidents: { total: 2 } } },
    dataQuality: { status: 'COMPLETE' },
  },
};

describe('post-event report renderer', () => {
  it('renders a branded HTML report from snapshot data only', () => {
    const html = renderReportHtml(snapshot);
    expect(html).toContain('Resumen ejecutivo');
    expect(html).toContain('Registraciones válidas');
    expect(html).toContain('Ventas netas registradas en el libro');
    expect(html).toContain('Resumen operacional');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('escapes user-controlled report text', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('keeps historical financial amounts in separate currency buckets', () => {
    const mixedCurrencySnapshot = structuredClone(snapshot);
    mixedCurrencySnapshot.report.finance.currencies = [
      { currency: 'ARS', ticketSalesGrossMinor: 10000, refundsMinor: 0, ticketSalesNetMinor: 10000 },
      { currency: 'USD', ticketSalesGrossMinor: 2000, refundsMinor: 0, ticketSalesNetMinor: 2000 },
    ];

    const html = renderReportHtml(mixedCurrencySnapshot);

    expect(html.match(/<h3>(?:ARS|USD)<\/h3>/g)).toEqual(['<h3>ARS</h3>', '<h3>USD</h3>']);
    expect(html).toContain(new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(100));
    expect(html).toContain(new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' }).format(20));
    expect(html).not.toContain(new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(120));
  });

  it('does not turn unknown partial financial amounts into zero', () => {
    const partialSnapshot = structuredClone(snapshot);
    partialSnapshot.report.finance = { status: 'PARTIAL', currencies: [{ currency: 'ARS', ticketSalesGrossMinor: null, refundsMinor: 75000, ticketSalesNetMinor: -75000, platformFeesChargedMinor: null }] };
    const html = renderReportHtml(partialSnapshot);
    expect(html).toContain('Datos financieros parciales');
    expect(html).toContain('—');
    expect(html).not.toContain('Neto estimado después de comisión IdentifiKte</span><strong>$ 0,00');
  });

  it('renders the ledger total separately from registration comparison values and differences', () => {
    const comparedSnapshot = structuredClone(snapshot);
    comparedSnapshot.report.finance = {
      status: 'PARTIAL',
      currencies: [{
        currency: 'ARS', ticketSalesGrossMinor: 10000, refundsMinor: 1000,
        cancellationsMinor: 0, chargebacksMinor: 0, ticketSalesNetMinor: 9000,
        platformFeesChargedMinor: 0,
        registrationComparison: {
          status: 'DIFFERENT', registrationSalesGrossMinor: 9000,
          registrationRefundsMinor: 0, registrationCancellationsMinor: 0,
          registrationChargebacksMinor: 0, registrationSalesNetMinor: 9000,
          differencesMinor: { salesGross: 1000, refunds: 1000, cancellations: 0, chargebacks: 0 },
        },
      }],
    };

    const html = renderReportHtml(comparedSnapshot);

    expect(html).toContain('Cifras registradas en el libro contable.');
    expect(html).toContain('Comparación independiente con inscripciones · diferencia detectada');
    expect(html).toContain('Diferencia ventas brutas (libro − inscripciones)');
    expect(html).toContain('Diferencia reembolsos (libro − inscripciones)');
  });
});
