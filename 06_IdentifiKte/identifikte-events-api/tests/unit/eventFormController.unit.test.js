import { describe, expect, it } from 'vitest';

const { getFileFieldDelta } = require('../../src/controllers/eventFormController');

const schema = (fields) => ({
  sections: [{ id: 'section-1', fields }],
});

describe('historical file field entitlement delta', () => {
  it('allows edits to a persisted file field without treating it as new', () => {
    const current = schema([{ id: 'file-1', key: 'document', type: 'file', accept: 'image/*,.pdf' }]);
    const requested = schema([{ id: 'file-1', key: 'document', type: 'file', accept: 'image/*,.pdf', label: 'Documento actualizado', required: true }]);

    expect(getFileFieldDelta(current, requested)).toEqual({
      newFileFields: [],
      removedHistoricalFileFields: [],
      changedHistoricalFileFields: [],
    });
  });

  it('detects new, removed and technically changed file fields', () => {
    const current = schema([
      { id: 'file-1', key: 'document', type: 'file', accept: 'image/*,.pdf' },
      { id: 'text-1', key: 'name', type: 'text' },
    ]);

    const added = getFileFieldDelta(current, schema([
      { id: 'file-1', key: 'document', type: 'file', accept: 'image/*,.pdf' },
      { id: 'file-2', key: 'extra', type: 'file', accept: '.pdf' },
    ]));
    expect(added.newFileFields.map((field) => field.id)).toEqual(['file-2']);

    const removed = getFileFieldDelta(current, schema([{ id: 'text-1', key: 'name', type: 'text' }]));
    expect(removed.removedHistoricalFileFields.map((field) => field.id)).toEqual(['file-1']);

    const changed = getFileFieldDelta(current, schema([{ id: 'file-1', key: 'document', type: 'file', accept: '.zip' }]));
    expect(changed.changedHistoricalFileFields.map((field) => field.id)).toEqual(['file-1']);
  });

  it('matches legacy fields by persisted key when an old schema lacks a stable id', () => {
    const current = schema([{ id: '', key: 'document', type: 'file', accept: 'image/*,.pdf' }]);
    const requested = schema([{ id: 'new-normalized-id', key: 'document', type: 'file', accept: 'image/*,.pdf' }]);

    expect(getFileFieldDelta(current, requested).newFileFields).toEqual([]);
  });
});
