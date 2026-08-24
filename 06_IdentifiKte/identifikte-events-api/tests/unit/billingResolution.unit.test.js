import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveOrganizationBillingContext, resolveEventBillingContext } from '../../src/services/billing/planResolutionService';
import db from '../../src/config/database';

vi.mock('../../src/config/database', () => ({
  default: {
    query: vi.fn()
  }
}));

describe('Billing Resolution Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('resolveEventBillingContext', () => {
    it('should return Standard base plan defaults', async () => {
      db.query.mockResolvedValueOnce({
        rows: [{
          base_plan_code: 'standard',
          base_billing_mode: 'transactional',
          base_allows_free_events: false,
          base_limits: { marketplace_fee_percent: 8 },
        }]
      });

      const ctx = await resolveEventBillingContext('event-1');
      
      expect(ctx.planCode).toBe('standard');
      expect(ctx.feePercent).toBe(8);
      expect(ctx.allowsFreeEvents).toBe(false);
    });

    it('should override Standard with Pro Event Entitlement', async () => {
      db.query.mockResolvedValueOnce({
        rows: [{
          base_plan_code: 'standard',
          base_billing_mode: 'transactional',
          base_allows_free_events: false,
          base_limits: { marketplace_fee_percent: 8 },
          ent_plan_code: 'pro',
          ent_billing_mode: 'subscription', // Actually event
          ent_allows_free_events: true,
          ent_limits: { marketplace_fee_percent: 5 }
        }]
      });

      const ctx = await resolveEventBillingContext('event-2');
      
      expect(ctx.planCode).toBe('pro');
      expect(ctx.feePercent).toBe(5);
      expect(ctx.allowsFreeEvents).toBe(true);
    });

    it('should override Standard with Pro Subscription', async () => {
      db.query.mockResolvedValueOnce({
        rows: [{
          base_plan_code: 'standard',
          base_billing_mode: 'transactional',
          base_allows_free_events: false,
          base_limits: { marketplace_fee_percent: 8 },
          sub_plan_code: 'pro',
          sub_billing_mode: 'subscription',
          sub_allows_free_events: true,
          sub_limits: { marketplace_fee_percent: 5 }
        }]
      });

      const ctx = await resolveEventBillingContext('event-3');
      
      expect(ctx.planCode).toBe('pro');
      expect(ctx.feePercent).toBe(5);
      expect(ctx.allowsFreeEvents).toBe(true);
    });

    it('should resolve Enterprise custom fee', async () => {
      db.query.mockResolvedValueOnce({
        rows: [{
          base_plan_code: 'enterprise',
          base_billing_mode: 'custom',
          base_allows_free_events: true,
          base_limits: { marketplace_fee_percent: 1.5 },
        }]
      });

      const ctx = await resolveEventBillingContext('event-4');
      
      expect(ctx.planCode).toBe('enterprise');
      expect(ctx.feePercent).toBe(1.5);
      expect(ctx.allowsFreeEvents).toBe(true);
    });
  });
});
