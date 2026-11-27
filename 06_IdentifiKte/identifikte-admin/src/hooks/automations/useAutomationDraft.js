import { createAutomationDraft } from '../../utils/automations/automationDraft.js';
import { useState } from 'react';

import { useEffect } from 'react';
import { useMemo } from 'react';
import { uid } from '../../utils/automations/automationDraft.js';
export function useAutomationDraft({ metadata, initial, scope, advancedAllowed, onSave }) {
  const triggerCatalog = useMemo(() => metadata?.triggers || [], [metadata?.triggers]);
  const actionCatalog = metadata?.actions || [];
  const fields = useMemo(() => metadata?.conditionCapabilities || [], [metadata?.conditionCapabilities]);
  const delayCapabilities = metadata?.delayCapabilities || {};
  const [draft, setDraft] = useState(() => createAutomationDraft(initial, triggerCatalog));
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(true);
  useEffect(() => {
    if (!draft.triggerType && triggerCatalog[0])
      setDraft((current) => ({
        ...current,
        triggerType: triggerCatalog[0].code,
      }));
  }, [triggerCatalog, draft.triggerType]);
  const trigger = triggerCatalog.find((item) => (item.code || item.id) === draft.triggerType);
  const advanced = Boolean(
    draft.conditionTree?.operator === 'OR' ||
      draft.conditionTree?.children?.some((item) => item.type === 'group') ||
      draft.steps.length > 1 ||
      draft.steps.some((item) => item.type === 'DELAY') ||
      scope === 'ORGANIZATION'
  );
  const usableFields = useMemo(
    () =>
      fields.filter(
        (field) => !field.triggerCompatibility || field.triggerCompatibility.includes(draft.triggerType)
      ),
    [fields, draft.triggerType]
  );
  const updateStep = (index, value) =>
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((item, i) =>
        i === index ? { ...value, id: value.id || item.id || uid('step') } : item
      ),
    }));
  const moveStep = (index, delta) =>
    setDraft((current) => {
      const next = [...current.steps];
      const target = index + delta;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, steps: next };
    });
  const save = () => {
    if (!draft.name.trim()) return setError('Ingresá un nombre para la automatización.');
    if (!draft.steps.length || draft.steps.at(-1).type === 'DELAY')
      return setError('Agregá una acción final. Una automatización no puede terminar con una espera.');
    if (advanced && !advancedAllowed)
      return setError('Estas funciones requieren Automatizaciones avanzadas Enterprise.');
    if (
      draft.steps.some((item) => item.type === 'SEND_WEBHOOK') &&
      !draft.steps.find((item) => item.type === 'SEND_WEBHOOK').config?.webhookEndpointId
    )
      return setError('Seleccioná un endpoint webhook existente.');
    setError('');
    onSave({
      ...draft,
      id: initial?.id,
      actions: draft.steps.filter((item) => item.type !== 'DELAY'),
      steps: draft.steps.map((item) =>
        item.type === 'DELAY' ? item : { id: item.id, type: 'ACTION', action: item }
      ),
    });
  };
  const preview = `${trigger?.label || draft.triggerType}${
    draft.conditionTree?.children?.length ? ` · ${draft.conditionTree.children.length} condición(es)` : ''
  } → ${draft.steps
    .map((item) =>
      item.type === 'DELAY'
        ? 'esperar'
        : actionCatalog.find((action) => action.code === item.type)?.label || item.type
    )
    .join(', ')}`;
  return {
    triggerCatalog,
    actionCatalog,
    delayCapabilities,
    draft,
    setDraft,
    error,
    previewOpen,
    setPreviewOpen,
    trigger,
    advanced,
    usableFields,
    updateStep,
    moveStep,
    save,
    preview,
  };
}
