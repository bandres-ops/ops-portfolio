import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ALLOWED_MIMES, MAX_FILES_PER_INCIDENT, isAllowedEvidenceMime } = require('../../src/services/incidentEvidenceService');

describe('incident evidence policy', () => {
  it('accepts only safe image and PDF MIME types', () => {
    expect(ALLOWED_MIMES).toEqual(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    expect(isAllowedEvidenceMime('image/png')).toBe(true);
    expect(isAllowedEvidenceMime('image/svg+xml')).toBe(false);
    expect(isAllowedEvidenceMime('application/javascript')).toBe(false);
  });

  it('limits the number of attachments per incident', () => {
    expect(MAX_FILES_PER_INCIDENT).toBe(10);
  });
});
