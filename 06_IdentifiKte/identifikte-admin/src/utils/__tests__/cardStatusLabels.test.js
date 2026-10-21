import { describe, expect, it } from 'vitest';
import {
  cardHistoryLabel,
  cardStatusLabel,
  credentialStatusLabel,
  credentialTypeLabel,
  registrationAttendanceLabel,
  registrationPaymentLabel,
} from '../cardStatusLabels';

describe('participant identity status labels', () => {
  it('translates known card and credential statuses without exposing raw codes', () => {
    expect(cardStatusLabel('ISSUED')).toBe('Emitido');
    expect(cardStatusLabel('DELIVERED')).toBe('Entregado');
    expect(cardStatusLabel('CANCELLED')).toBe('Cancelado');
    expect(credentialStatusLabel('active')).toBe('Activa');
    expect(credentialStatusLabel('revoked')).toBe('Revocada');
    expect(credentialTypeLabel('physical')).toBe('Carnet físico');
    expect(cardStatusLabel('UNKNOWN_INTERNAL_VALUE')).toBe('Estado no disponible');
  });

  it('uses plain language for registration payment, attendance, and card history', () => {
    expect(registrationPaymentLabel('manual_approved')).toBe('Aprobada manualmente');
    expect(registrationPaymentLabel('charged_back')).toBe('En disputa');
    expect(registrationPaymentLabel('new_internal_value')).toBe('Estado de pago no disponible');
    expect(registrationAttendanceLabel(true)).toBe('Asistencia registrada');
    expect(registrationAttendanceLabel(false)).toBe('Sin check-in registrado');
    expect(cardHistoryLabel('REPLACED')).toBe('Carnet reemitido');
    expect(cardHistoryLabel('UNRECOGNIZED')).toBe('Actualización del carnet');
  });
});
