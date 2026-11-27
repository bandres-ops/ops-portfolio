import { Button } from '../../ui/Button';
import { makeAction } from '../../../utils/automations/automationDraft.js';
import { Plus } from 'lucide-react';
import { ActionEditor } from '../ActionEditor.jsx';
export default function AutomationActionsSection({
  draft,
  delayCapabilities,
  setDraft,
  actionCatalog,
  webhookEndpoints,
  metadata,
  organizationMembers,
  scope,
  updateStep,
  moveStep,
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
          4
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-text-primary">ENTONCES</h2>
              <p className="mt-1 text-sm text-text-secondary">Definí una o más acciones que se ejecutarán.</p>
            </div>
            <Button
              variant="secondary"
              size="compact"
              disabled={draft.steps.length >= (delayCapabilities.maxPlanSteps || 25)}
              onClick={() =>
                setDraft({
                  ...draft,
                  steps: [...draft.steps, makeAction()],
                })
              }
            >
              <Plus size={14} /> Agregar acción
            </Button>
          </div>
          <div className="mt-4 space-y-3">
            {draft.steps.map((step, index) => (
              <ActionEditor
                key={step.id || index}
                step={step}
                index={index}
                actions={draft.steps}
                actionCatalog={actionCatalog}
                delayCapabilities={delayCapabilities}
                webhookEndpoints={webhookEndpoints}
                recipientCatalog={metadata?.recipientTypes || []}
                organizationMembers={organizationMembers}
                scope={scope}
                onChange={(value) => updateStep(index, value)}
                onMove={(delta) => moveStep(index, delta)}
                onRemove={() =>
                  setDraft({
                    ...draft,
                    steps: draft.steps.filter((_, i) => i !== index),
                  })
                }
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
