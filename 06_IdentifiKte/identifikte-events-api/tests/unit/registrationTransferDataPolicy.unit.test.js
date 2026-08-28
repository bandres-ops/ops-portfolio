import { describe, expect, it } from 'vitest';

const { buildTransferDataTransition, classifyTransferField } = require('../../src/services/registrationTransferDataPolicy');

describe('registration transfer data policy', () => {
  it('keeps purchase/internal data but resets holder data for the new holder', () => {
    const result = buildTransferDataTransition({
      full_name: 'A', medical_allergies: 'private', custom_answer: 'private',
      ticket_type: 'VIP', mp_status: 'approved',
    });

    expect(result.currentData).toEqual({ ticket_type: 'VIP', mp_status: 'approved' });
    expect(result.historicalData).toMatchObject({ full_name: 'A', medical_allergies: 'private' });
    expect(result.requiresProfileCompletion).toBe(true);
    expect(classifyTransferField('medical_allergies')).toBe('SENSITIVE_HOLDER_DATA');
  });
});
