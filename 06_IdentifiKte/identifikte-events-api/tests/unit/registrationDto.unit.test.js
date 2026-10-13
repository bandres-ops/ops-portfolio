import { describe, expect, it } from 'vitest';
import {
  toAdminRegistrationDTO,
  toStaffRegistrationDTO,
  toScannerRegistrationDTO,
  toSensitiveMedicalDTO,
  toPrivilegedRegistrationDetailDTO,
} from '../../src/dtos/registrationDto';
import { requireAttendeeContext } from '../../src/auth/identityContext';

const registration = {
  id: 'registration-1',
  participant_profile_id: 'profile-1',
  event_id: 'event-1',
  full_name: 'Ana Pérez',
  email: 'ana@example.com',
  phone: '+54911',
  ticket_type: 'VIP',
  ticket_price: 100,
  payment_status: 'paid',
  checked_in: false,
  checked_in_at: null,
  document_number: '12345678',
  additional_data: { allergies: 'nuts', document: 'secret-document', custom: 'private' },
  internal_note: 'never expose',
};

describe('registration response DTOs', () => {
  it('keeps additional and medical data out of the restricted staff DTO', () => {
    const dto = toStaffRegistrationDTO(registration);
    expect(dto).not.toHaveProperty('additional_data');
    expect(dto).not.toHaveProperty('internal_note');
    expect(dto).not.toHaveProperty('allergies');
  });

  it('keeps scanner responses to operational fields only', () => {
    const dto = toScannerRegistrationDTO(registration);
    expect(dto).toEqual(expect.objectContaining({ id: 'registration-1', full_name: 'Ana Pérez', checked_in: false }));
    expect(dto).not.toHaveProperty('additional_data');
    expect(dto).not.toHaveProperty('internal_note');
    expect(dto).not.toHaveProperty('ticket_price');
  });

  it('includes complete form answers in registration-management responses', () => {
    const dto = toAdminRegistrationDTO(registration);
    expect(dto).toEqual(expect.objectContaining({
      id: 'registration-1',
      email: 'ana@example.com',
      document_number: '12345678',
    }));
    expect(dto.additional_data).toEqual({ allergies: 'nuts', document: 'secret-document', custom: 'private' });
    expect(dto).not.toHaveProperty('internal_note');
  });

  it('allows sensitive medical fields only through the explicit serializer', () => {
    const dto = toSensitiveMedicalDTO(registration);
    expect(dto).toEqual({ registrationId: 'registration-1', medical: { allergies: 'nuts' } });
    expect(dto.medical).not.toHaveProperty('document');
    expect(dto.medical).not.toHaveProperty('custom');
  });

  it('restores every form answer through the audited registration detail response', () => {
    const dto = toPrivilegedRegistrationDetailDTO(registration);
    expect(dto.additional_data).toEqual({ allergies: 'nuts', document: 'secret-document', custom: 'private' });
    expect(dto.participant_profile_id).toBe('profile-1');
  });
});

describe('attendee identity contract', () => {
  it('requires the canonical attendee context and does not fall back to req.user', () => {
    expect(requireAttendeeContext({ attendee: { id: 'attendee-1' } })).toEqual({ id: 'attendee-1' });
    expect(() => requireAttendeeContext({ user: { id: 'wrong-contract' } })).toThrow(/Contexto de asistente/);
  });
});
