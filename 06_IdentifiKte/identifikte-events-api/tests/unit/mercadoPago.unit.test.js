import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import {
  mapMercadoPagoStatus,
  normalizeAmount,
  verifyWebhookSignature,
  createFullRefund,
} from '../../src/services/mercadoPagoService';
import { AppError } from '../../src/middleware/errorHandler';

describe('Mercado Pago Service Unit Tests', () => {
  describe('normalizeAmount', () => {
    it('should normalize valid numbers to 2 decimals', () => {
      expect(normalizeAmount(100)).toBe(100.00);
      expect(normalizeAmount(100.123)).toBe(100.12);
      expect(normalizeAmount('50.5')).toBe(50.50);
    });

    it('should throw AppError for invalid amounts', () => {
      expect(() => normalizeAmount(-10)).toThrow(/Monto de pago invalido/);
      expect(() => normalizeAmount('invalid')).toThrow(/Monto de pago invalido/);
      expect(() => normalizeAmount(NaN)).toThrow(/Monto de pago invalido/);
    });
  });

  describe('mapMercadoPagoStatus', () => {
    it('should map approved to paid', () => {
      expect(mapMercadoPagoStatus('approved')).toBe('paid');
      expect(mapMercadoPagoStatus('APPROVED')).toBe('paid');
    });

    it('should map pending statuses to pending', () => {
      expect(mapMercadoPagoStatus('pending')).toBe('pending');
      expect(mapMercadoPagoStatus('in_process')).toBe('pending');
    });

    it('should map refunded to refunded', () => {
      expect(mapMercadoPagoStatus('refunded')).toBe('refunded');
    });

    it('should map rejected/voided to failed', () => {
      expect(mapMercadoPagoStatus('rejected')).toBe('failed');
      expect(mapMercadoPagoStatus('voided')).toBe('failed');
    });

    it('should map cancelled to cancelled', () => {
      expect(mapMercadoPagoStatus('cancelled')).toBe('cancelled');
    });

    it('should map charged_back to charged_back', () => {
      expect(mapMercadoPagoStatus('charged_back')).toBe('charged_back');
    });

    it('should map unknown status to failed', () => {
      expect(mapMercadoPagoStatus('unknown_status')).toBe('failed');
      expect(mapMercadoPagoStatus(null)).toBe('failed');
    });
  });

  describe('verifyWebhookSignature', () => {
    let originalEnv;

    beforeEach(() => {
      originalEnv = process.env.MERCADOPAGO_WEBHOOK_SECRET;
      process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test_secret';
    });

    afterEach(() => {
      process.env.MERCADOPAGO_WEBHOOK_SECRET = originalEnv;
    });

    it('should throw if no secret is configured (or return true if dev)', () => {
      process.env.MERCADOPAGO_WEBHOOK_SECRET = '';
      try {
        const result = verifyWebhookSignature({});
        expect(result).toBe(true);
      } catch (err) {
        expect(err.message).toMatch(/MERCADOPAGO_WEBHOOK_SECRET no configurado/);
      }
    });

    it('should throw if headers are missing', () => {
      const req = { headers: {}, body: { data: { id: '123' } } };
      expect(() => verifyWebhookSignature(req)).toThrow(/Faltan cabeceras/);
    });

    it('should throw if signature is malformed', () => {
      const req = {
        headers: {
          'x-signature': 'invalid_format',
          'x-request-id': 'req123',
        },
        body: { data: { id: '123' } },
      };
      expect(() => verifyWebhookSignature(req)).toThrow(/malformada/);
    });

    it('should throw if timestamp is expired (replay attack)', () => {
      const oldTs = Math.floor(Date.now() / 1000) - 1000; // > 10 min
      const req = {
        headers: {
          'x-signature': `ts=${oldTs},v1=dummy`,
          'x-request-id': 'req123',
        },
        body: { data: { id: '123' } },
      };
      expect(() => verifyWebhookSignature(req)).toThrow(/Replay attack detectado/);
    });

    it('should return true for a valid signature', () => {
      const ts = Math.floor(Date.now() / 1000);
      const dataId = 'data123';
      const requestId = 'req123';
      const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
      const secret = 'test_secret';
      const validHmac = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

      const req = {
        headers: {
          'x-signature': `ts=${ts},v1=${validHmac}`,
          'x-request-id': requestId,
        },
        body: { data: { id: dataId } },
      };

      expect(verifyWebhookSignature(req)).toBe(true);
    });

    it('should throw if signature is invalid (mismatch)', () => {
      const ts = Math.floor(Date.now() / 1000);
      const req = {
        headers: {
          'x-signature': `ts=${ts},v1=invalid_hmac`,
          'x-request-id': 'req123',
        },
        body: { data: { id: 'data123' } },
      };
      expect(() => verifyWebhookSignature(req)).toThrow(/invalida/);
    });
  });

  describe('createFullRefund', () => {
    it('calls the provider refund endpoint with a stable idempotency key', async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ id: 'refund-1', payment_id: 'payment-1' }),
      });

      await expect(createFullRefund({
        paymentId: 'payment-1',
        tenantToken: 'tenant-token',
        idempotencyKey: 'registration:registration-1:full-refund',
      })).resolves.toMatchObject({ id: 'refund-1' });

      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.mercadopago.com/v1/payments/payment-1/refunds',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer tenant-token',
            'X-Idempotency-Key': 'registration:registration-1:full-refund',
          }),
          body: '{}',
        })
      );

      fetchSpy.mockRestore();
      process.env.NODE_ENV = originalNodeEnv;
    });

    it('rejects a refund request without idempotency', async () => {
      await expect(createFullRefund({ paymentId: 'payment-1', tenantToken: 'tenant-token' }))
        .rejects.toMatchObject({ code: 'REFUND_IDEMPOTENCY_REQUIRED' });
    });

    it('classifies provider 5xx as reconciliation-required instead of a safe retry', async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: 'temporary provider failure' }),
      });

      await expect(createFullRefund({
        paymentId: 'payment-1',
        tenantToken: 'tenant-token',
        idempotencyKey: 'registration:registration-1:full-refund',
      })).rejects.toMatchObject({ code: 'MERCADOPAGO_REFUND_RECONCILIATION_REQUIRED' });

      fetchSpy.mockRestore();
      process.env.NODE_ENV = originalNodeEnv;
    });
  });
});
