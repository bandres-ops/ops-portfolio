import AutomationLegacyBuilderViewHeader from './AutomationLegacyBuilderViewHeader.jsx';
import LegacyAutomationPreviewSection from './LegacyAutomationPreviewSection.jsx';
import LegacyAutomationActionsSection from './LegacyAutomationActionsSection.jsx';
import LegacyAutomationConditionsSection from './LegacyAutomationConditionsSection.jsx';
import LegacyAutomationTriggerSection from './LegacyAutomationTriggerSection.jsx';
import LegacyAutomationIdentitySection from './LegacyAutomationIdentitySection.jsx';

import { Button } from '../../ui/Button';

export default function AutomationLegacyBuilderView({
  initial,
  onCancel,
  draft,
  setDraft,
  scope,
  triggerCatalog,
  vehicleAllowed,
  trigger,
  advanced,
  usableFields,
  delayCapabilities,
  actionCatalog,
  webhookEndpoints,
  metadata,
  organizationMembers,
  updateStep,
  moveStep,
  setPreviewOpen,
  previewOpen,
  preview,
  error,
  saving,
  save,
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/80 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <AutomationLegacyBuilderViewHeader initial={initial} onCancel={onCancel} />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-6 sm:py-5">
          <div className="space-y-5">
            <LegacyAutomationIdentitySection draft={draft} setDraft={setDraft} scope={scope} />
            <LegacyAutomationTriggerSection
              draft={draft}
              setDraft={setDraft}
              triggerCatalog={triggerCatalog}
              vehicleAllowed={vehicleAllowed}
              trigger={trigger}
            />
            <LegacyAutomationConditionsSection
              advanced={advanced}
              draft={draft}
              usableFields={usableFields}
              setDraft={setDraft}
            />
            <LegacyAutomationActionsSection
              draft={draft}
              delayCapabilities={delayCapabilities}
              setDraft={setDraft}
              actionCatalog={actionCatalog}
              webhookEndpoints={webhookEndpoints}
              metadata={metadata}
              organizationMembers={organizationMembers}
              scope={scope}
              updateStep={updateStep}
              moveStep={moveStep}
            />
            <LegacyAutomationPreviewSection
              setPreviewOpen={setPreviewOpen}
              previewOpen={previewOpen}
              preview={preview}
            />
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
              >
                {error}
              </p>
            )}
          </div>
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-border bg-surface/80 px-4 pb-4 pt-4 sm:px-6">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving} isLoading={saving}>
            Guardar automatización
          </Button>
        </footer>
      </div>
    </div>
  );
}
