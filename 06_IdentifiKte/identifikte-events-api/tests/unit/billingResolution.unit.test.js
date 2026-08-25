import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveOrganizationBillingContext, resolveEventBillingContext } from '../../src/services/billing/planResolutionService';
const db = require('../../src/config/database');

describe('Billing Resolution Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
  });

  describe('resolveEventBillingContext', () => {
    it('resolves billing through event.organization_id, never through personal ownership IDs', async () => {
      db.query.mockResolvedValueOnce({ rows: [{
        org_id: 'org-a',
        base_plan_code: 'standard',
        base_billing_mode: 'transactional',
        base_allows_free_events: false,
        base_limits: { marketplace_fee_percent: 8 },
      }] });

      await resolveEventBillingContext('event-org-a');

      const sql = db.query.mock.calls[0][0];
      expect(sql).toContain('e.organization_id = o.id');
      expect(sql).not.toContain('e.admin_id = o.owner_id');
    });

    it('keeps plan resolution isolated when two events belong to different organizations', async () => {
      db.query
        .mockResolvedValueOnce({ rows: [{
          org_id: 'org-a',
          base_plan_code: 'standard',
          base_billing_mode: 'transactional',
          base_allows_free_events: false,
          base_limits: { marketplace_fee_percent: 8 },
        }] })
        .mockResolvedValueOnce({ rows: [{
          org_id: 'org-b',
          base_plan_code: 'pro',
          base_billing_mode: 'subscription',
          base_allows_free_events: true,
          base_limits: { marketplace_fee_percent: 5 },
        }] });

      const orgA = await resolveEventBillingContext('event-a');
      const orgB = await resolveEventBillingContext('event-b');

      expect(orgA.planCode).toBe('standard');
      expect(orgB.planCode).toBe('pro');
      expect(db.query).toHaveBeenCalledTimes(2);
    });

    it('should return Standard base plan defaults', async () => {
      db.query.mockResolvedValueOnce({
        rows: [{
          base_plan_code: 'standard',
          base_billing_mode: 'transactional',
          base_allows_free_events: false,
          base_limits: {
            marketplace_fee_percent: 8, max_attendees_per_event: 1000, paid_events: -1, staff: 5,
            allows_advanced_forms: false, allows_file_uploads: false,
            allows_live_map: false,
          },
        }]
      });

      const ctx = await resolveEventBillingContext('event-1');
      
      expect(ctx.planCode).toBe('standard');
      expect(ctx.feePercent).toBe(8);
      expect(ctx.allowsFreeEvents).toBe(false);
      expect(ctx.limits).toMatchObject({ max_attendees_per_event: 1000, paid_events: -1, staff: 5 });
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
          ent_limits: { marketplace_fee_percent: 5, max_attendees_per_event: 10000, events: -1, staff: 20 }
        }]
      });

      const ctx = await resolveEventBillingContext('event-2');
      
      expect(ctx.planCode).toBe('pro');
      expect(ctx.feePercent).toBe(5);
      expect(ctx.allowsFreeEvents).toBe(true);
      expect(ctx.limits).toMatchObject({ max_attendees_per_event: 10000, events: -1, staff: 20 });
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
          base_limits: { marketplace_fee_percent: null, custom_limits: true },
          org_plan_overrides: { marketplace_fee_percent: 2.25, max_attendees_per_event: 25000 },
        }]
      });

      const ctx = await resolveEventBillingContext('event-4');
      
      expect(ctx.planCode).toBe('enterprise');
      expect(ctx.feePercent).toBe(2.25);
      expect(ctx.limits.max_attendees_per_event).toBe(25000);
      expect(ctx.allowsFreeEvents).toBe(true);
    });
  });
});
