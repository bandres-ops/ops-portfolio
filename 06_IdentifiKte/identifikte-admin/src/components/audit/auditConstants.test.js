import { describe, expect, it } from 'vitest';
import { auditStatusLabel, detailsSummary, getActionLabel, getEntityLabel } from './auditConstants';

describe('audit presentation labels', () => {
  it('translates known statuses without merging distinct meanings', () => {
    expect(auditStatusLabel('paid')).toBe('Pagado');
    expect(auditStatusLabel('approved')).toBe('Aprobado');
    expect(auditStatusLabel('checkout_created')).toBe('Estado no identificado');
  });

  it('keeps unknown technical keys out of primary audit labels', () => {
    expect(getActionLabel('internal_action_v2')).toBe('Acción registrada');
    expect(getEntityLabel('private_internal_table')).toBe('Recurso');
    expect(detailsSummary({ status: 'future_state_v3' })).toBe('Estado: Estado no identificado');
  });
});
