import { normalizeTree } from './automationTree.js';
export const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
export const actionDefaults = (type) => {
  if (type === 'CREATE_INTERNAL_ALERT') return { severity: 'WARNING', title: '', message: '' };
  if (type === 'CREATE_INCIDENT') return { type: 'OTHER', severity: 'MEDIUM', title: '', description: '' };
  if (type === 'NOTIFY_COORDINATORS') return { title: '', message: '' };
  if (type === 'CREATE_INTERNAL_NOTIFICATION') return { target: 'EVENT_ADMINS', title: '', message: '' };
  if (type === 'SEND_WEBHOOK') return { webhookEndpointId: '' };
  return {
    recipients: [{ type: 'EVENT_COORDINATORS' }],
    title: '',
    message: '',
  };
};
export const makeAction = (type = 'CREATE_INTERNAL_ALERT') => ({
  id: uid('action'),
  type,
  config: actionDefaults(type),
});

export const flattenActions = (rule) => {
  if (Array.isArray(rule?.executionPlan) && rule.executionPlan.length)
    return rule.executionPlan.map((step) =>
      step.type === 'DELAY' ? step : { ...step.action, id: step.action?.id || uid('action') }
    );
  if (Array.isArray(rule?.actions) && rule.actions.length) return rule.actions;
  return [makeAction(rule?.actionType || 'CREATE_INTERNAL_ALERT')];
};

export function createAutomationDraft(initial, triggerCatalog) {
  return {
    name: initial?.name || '',
    triggerType: initial?.triggerType || triggerCatalog[0]?.code || 'incident.created',
    triggerConfig: initial?.triggerConfig || {},
    conditionTree: normalizeTree(initial?.conditionTree, initial?.conditions),
    steps: flattenActions(initial),
    enabled: initial?.enabled !== false,
  };
}
