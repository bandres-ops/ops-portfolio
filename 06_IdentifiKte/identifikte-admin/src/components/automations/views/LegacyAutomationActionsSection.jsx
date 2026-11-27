import { Button } from '../../ui/Button';
import { makeAction } from '../../../utils/automations/automationDraft.js';
import { Plus } from 'lucide-react';
import { ActionEditor } from '../ActionEditor.jsx';
export default function LegacyAutomationActionsSection({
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
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">ENTONCES</p>
          <p className="mt-1 text-sm text-text-secondary">
            Si un paso falla definitivamente, la automatización se detiene.
          </p>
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
          <Plus size={14} /> Agregar paso
        </Button>
      </div>
      <div className="space-y-3">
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
    </section>
  );
}
