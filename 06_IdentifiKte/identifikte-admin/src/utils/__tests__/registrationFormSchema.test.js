import { describe, it, expect } from 'vitest';
import {
  normalizeSectionedSchema,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  calculateTotal,
  parseOptionsText,
  splitRegistrationPayload,
  removeFieldFromSchema,
} from '../registrationFormSchema';

describe('registrationFormSchema Utilities', () => {
  describe('normalizeSectionedSchema', () => {
    it('should upgrade a flat schema (v1) to sectioned schema (v2)', () => {
      const flatSchema = {
        title: 'Flat Form',
        fields: [{ key: 'custom_field', type: 'text', label: 'Custom' }]
      };
      const result = normalizeSectionedSchema(flatSchema);
      expect(result.version).toBe(2);
      expect(result.title).toBe('Flat Form');
      expect(result.sections).toHaveLength(1);
      expect(result.sections[0].fields).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'custom_field' })
        ])
      );
    });

    it('should handle deeply invalid inputs and return default schema', () => {
      const result = normalizeSectionedSchema(null);
      expect(result.version).toBe(2);
      expect(result.sections).toHaveLength(1);
      expect(result.sections[0].fields.length).toBeGreaterThan(0);
    });
  });

  it('removes a field and clears conditional and navigation references to it', () => {
    const schema = { sections: [{ id: 's1', fields: [
      { id: 'vip', key: 'vip', type: 'checkbox' },
      { id: 'meal', key: 'meal', type: 'text', logic: { showIf: { field: 'vip', equals: 'true' } } },
    ], navigation: { rules: [{ if: { field: 'vip', equals: 'true' }, goTo: 's2' }], default: 'submit' } }] };
    const updated = removeFieldFromSchema(schema, 0, 0);
    expect(updated.sections[0].fields).toEqual([expect.objectContaining({ key: 'meal', logic: null })]);
    expect(updated.sections[0].navigation.rules).toEqual([]);
    expect(schema.sections[0].fields).toHaveLength(2);
  });

  it('keeps intentionally removed optional system fields out of the normalized schema', () => {
    const result = normalizeSectionedSchema({ version: 2, sections: [{ id: 's1', fields: [
      { id: 'name', key: 'full_name', type: 'text', system: true },
      { id: 'email', key: 'email', type: 'text', system: true },
      { id: 'phone', key: 'phone', type: 'text', system: true },
    ] }] });
    expect(result.sections[0].fields.map((field) => field.key)).toEqual(['full_name', 'email', 'phone']);
  });

  describe('evaluateFieldLogic', () => {
    it('should return true if no logic is provided', () => {
      expect(evaluateFieldLogic(null, {})).toBe(true);
    });

    it('should return true if condition is met', () => {
      const logic = { showIf: { field: 'ticket_type', equals: 'VIP' } };
      expect(evaluateFieldLogic(logic, { ticket_type: 'VIP' })).toBe(true);
    });

    it('should return false if condition is not met', () => {
      const logic = { showIf: { field: 'ticket_type', equals: 'VIP' } };
      expect(evaluateFieldLogic(logic, { ticket_type: 'General' })).toBe(false);
    });
  });

  describe('evaluateSectionNavigation', () => {
    it('should return default if no rules match', () => {
      const nav = { rules: [], default: 'submit' };
      expect(evaluateSectionNavigation(nav, {})).toBe('submit');
    });

    it('should evaluate rule correctly', () => {
      const nav = {
        rules: [
          { if: { field: 'role', equals: 'speaker' }, goTo: 'section_speaker' }
        ],
        default: 'next'
      };
      expect(evaluateSectionNavigation(nav, { role: 'speaker' })).toBe('section_speaker');
      expect(evaluateSectionNavigation(nav, { role: 'attendee' })).toBe('next');
    });
  });

  describe('calculateTotal', () => {
    it('should calculate total with checkboxes, selects, and numbers based on logic visibility', () => {
      const schema = {
        sections: [{
          fields: [
            { type: 'checkbox', key: 'lunch', price: 100, logic: null },
            { type: 'checkbox', key: 'dinner', price: 150, logic: { showIf: { field: 'vip', equals: 'true' } } },
            { type: 'number', key: 'donations', price: 10, logic: null },
            { type: 'select', key: 'tshirt', options: [{ value: 's', price: 50 }, { value: 'm', price: 60 }] }
          ]
        }]
      };

      const data = {
        lunch: true,
        dinner: true, // Should be ignored because vip != 'true'
        vip: 'false',
        donations: 5, // 5 * 10 = 50
        tshirt: 'm' // 60
      };

      const total = calculateTotal(schema, data);
      expect(total).toBe(100 + 50 + 60); // 210
    });
  });

  describe('parseOptionsText', () => {
    it('should parse options format correctly', () => {
      const text = `
        val1 | Label 1
        val2 | Label 2 | 100
        val3
      `;
      const opts = parseOptionsText(text);
      expect(opts).toHaveLength(3);
      expect(opts[0]).toMatchObject({ value: 'val1', label: 'Label 1', price: null });
      expect(opts[1]).toMatchObject({ value: 'val2', label: 'Label 2', price: 100 });
      expect(opts[2]).toMatchObject({ value: 'val3', label: 'val3', price: null });
    });
  });

  describe('splitRegistrationPayload', () => {
    it('should correctly separate standard fields and additional_data', () => {
      const schema = {
        fields: [
          { key: 'full_name', type: 'text' },
          { key: 'custom_field', type: 'text' },
          { key: 'display_text', type: 'heading' }
        ]
      };
      const formData = {
        full_name: 'John Doe',
        custom_field: 'Value',
        display_text: 'Ignored'
      };

      const payload = splitRegistrationPayload(schema, formData);
      expect(payload.full_name).toBe('John Doe');
      expect(payload.additional_data.custom_field).toBe('Value');
      expect(payload.additional_data.display_text).toBeUndefined();
    });
  });
});
