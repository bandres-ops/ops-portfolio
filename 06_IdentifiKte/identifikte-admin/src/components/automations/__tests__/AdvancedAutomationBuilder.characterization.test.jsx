import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AdvancedAutomationBuilder from '../AdvancedAutomationBuilder';
const types = [
  'CREATE_INTERNAL_ALERT',
  'CREATE_INCIDENT',
  'NOTIFY_COORDINATORS',
  'CREATE_INTERNAL_NOTIFICATION',
  'SEND_WEBHOOK',
  'SEND_EMAIL',
];
const metadata = {
  triggers: [{ code: 'incident.created', label: 'Incidente' }],
  actions: types.map((code) => ({ code, label: code })),
  recipientTypes: [
    { type: 'EVENT_COORDINATORS', label: 'Coordinadores' },
    { type: 'CUSTOM_EMAILS', label: 'Emails' },
  ],
  conditionCapabilities: [
    { id: 'event.id', label: 'Evento', dataType: 'ENTITY', allowedOperators: ['EQ', 'IN'] },
  ],
};
function setup(initial = {}) {
  const onSave = vi.fn();
  render(
    <AdvancedAutomationBuilder
      initial={{ name: 'Regla de prueba', ...initial }}
      metadata={metadata}
      onSave={onSave}
      onCancel={vi.fn()}
      advancedAllowed
      vehicleAllowed
      webhookEndpoints={[{ id: 'endpoint-1', name: 'Prueba' }]}
    />
  );
  return onSave;
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar regla' }));
describe('automation builder characterization', () => {
  it.each(types)('preserves %s configuration and payload', (type) => {
    const action = {
      id: 'step-1',
      type,
      config: {
        title: 'Original',
        message: 'Mensaje',
        description: 'Detalle',
        webhookEndpointId: 'endpoint-1',
        recipients: [{ type: 'CUSTOM_EMAILS', emails: ['one@example.test'] }],
      },
    };
    const onSave = setup({ actions: [action], enabled: false });
    expect(document.body.innerHTML).toMatchSnapshot();
    save();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Regla de prueba',
        enabled: false,
        actions: [action],
        steps: [{ id: 'step-1', type: 'ACTION', action }],
      })
    );
  });
  it('normalizes legacy flat conditions without changing values', () => {
    const onSave = setup({ conditions: [{ field: 'event.id', operator: 'IN', value: ['a', 'b'] }] });
    save();
    expect(onSave.mock.calls[0][0].conditionTree).toEqual({
      type: 'group',
      operator: 'AND',
      children: [{ type: 'predicate', field: 'event.id', operator: 'IN', value: ['a', 'b'] }],
    });
  });
  it('edits and removes a nested predicate without mutating the input tree', () => {
    const tree = {
      type: 'group',
      operator: 'AND',
      children: [
        {
          type: 'group',
          operator: 'OR',
          children: [{ type: 'predicate', field: 'event.id', operator: 'EQ', value: 'old' }],
        },
      ],
    };
    const original = structuredClone(tree);
    const onSave = setup({ conditionTree: tree });
    fireEvent.change(screen.getByLabelText('Valor de condición'), { target: { value: 'new' } });
    save();
    expect(onSave.mock.calls[0][0].conditionTree.children[0].children[0].value).toBe('new');
    expect(tree).toEqual(original);
    fireEvent.click(screen.getByLabelText('Quitar condición'));
    save();
    expect(onSave.mock.calls[1][0].conditionTree.children[0].children).toEqual([]);
  });
  it('stops offering nested groups at depth five and can remove the branch', () => {
    const onSave = setup();
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getAllByRole('button', { name: 'Grupo' })[0]);
    expect(screen.getAllByRole('button', { name: 'Grupo' })).toHaveLength(5);
    expect(screen.getAllByLabelText('Operador del grupo')).toHaveLength(6);
    save();
    let tree = onSave.mock.calls[0][0].conditionTree;
    for (let i = 0; i < 5; i++) tree = tree.children[0];
    expect(tree.children).toEqual([]);
    fireEvent.click(screen.getAllByLabelText('Quitar grupo')[0]);
    expect(screen.getAllByLabelText('Operador del grupo')).toHaveLength(1);
  });
  it('keeps delay/action execution plan order', () => {
    const action = { id: 'a', type: 'CREATE_INTERNAL_ALERT', config: { title: 'Alerta' } };
    const delay = { id: 'd', type: 'DELAY', delay: { mode: 'RELATIVE', amount: 5, unit: 'MINUTES' } };
    const onSave = setup({ executionPlan: [delay, { type: 'ACTION', action }] });
    save();
    expect(onSave.mock.calls[0][0].steps).toEqual([delay, { id: 'a', type: 'ACTION', action }]);
  });
});
