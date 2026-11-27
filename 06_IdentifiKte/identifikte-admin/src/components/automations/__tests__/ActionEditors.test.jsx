import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ActionConfigEditor from '../editors/ActionConfigEditor';
import { ActionEditor } from '../ActionEditor';
const types = [
  'CREATE_INTERNAL_ALERT',
  'CREATE_INCIDENT',
  'NOTIFY_COORDINATORS',
  'CREATE_INTERNAL_NOTIFICATION',
  'SEND_EMAIL',
  'SEND_WEBHOOK',
];
describe('isolated action editors', () => {
  it.each(types)('%s edits local config without a draft or sibling steps', (type) => {
    const onConfigChange = vi.fn();
    render(
      <ActionConfigEditor
        type={type}
        config={{ retained: 'untouched' }}
        onConfigChange={onConfigChange}
        emailProps={{ recipientCatalog: [], organizationMembers: [], scope: 'EVENT' }}
        webhookEndpoints={[{ id: 'ep', name: 'Endpoint' }]}
      />
    );
    if (type === 'SEND_WEBHOOK')
      fireEvent.change(screen.getByLabelText('Endpoint webhook'), { target: { value: 'ep' } });
    else
      fireEvent.change(screen.getByLabelText(type === 'SEND_EMAIL' ? 'Título opcional' : 'Título'), {
        target: { value: 'Nuevo' },
      });
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        retained: 'untouched',
        [type === 'SEND_WEBHOOK' ? 'webhookEndpointId' : 'title']: type === 'SEND_WEBHOOK' ? 'ep' : 'Nuevo',
      })
    );
  });
  it('switches type once and edits delay config without losing the step identifier', () => {
    const saved = vi.fn();
    function Harness() {
      const [step, setStep] = useState({
        id: 'fixed',
        type: 'CREATE_INTERNAL_ALERT',
        config: { title: 'Old' },
      });
      return (
        <ActionEditor
          step={step}
          index={0}
          actions={[step]}
          actionCatalog={types.map((code) => ({ code, label: code }))}
          delayCapabilities={{ units: ['MINUTES', 'HOURS'] }}
          recipientCatalog={[]}
          organizationMembers={[]}
          webhookEndpoints={[]}
          onChange={(value) => {
            saved(value);
            setStep(value);
          }}
          onMove={() => {}}
          onRemove={() => {}}
        />
      );
    }
    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Tipo del paso 1'), { target: { value: 'DELAY' } });
    expect(saved).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Cantidad')).toHaveValue(5);
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '9' } });
    expect(saved.mock.calls[1][0]).toEqual({
      id: 'fixed',
      type: 'DELAY',
      delay: { mode: 'RELATIVE', amount: 9, unit: 'MINUTES' },
    });
  });
});
