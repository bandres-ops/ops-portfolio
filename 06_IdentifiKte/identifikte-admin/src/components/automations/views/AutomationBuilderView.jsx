import AutomationRuleSummary from './AutomationRuleSummary.jsx';
import AutomationBuilderViewHeader from './AutomationBuilderViewHeader.jsx';
import AutomationActionsSection from './AutomationActionsSection.jsx';
import AutomationConditionsSection from './AutomationConditionsSection.jsx';
import AutomationTriggerSection from './AutomationTriggerSection.jsx';
import AutomationRuleNameSection from './AutomationRuleNameSection.jsx';

export default function AutomationBuilderView({
  onCancel,
  initial,
  setDraft,
  draft,
  save,
  saving,
  triggerCatalog,
  vehicleAllowed,
  trigger,
  usableFields,
  delayCapabilities,
  actionCatalog,
  webhookEndpoints,
  metadata,
  organizationMembers,
  scope,
  updateStep,
  moveStep,
  error,
  preview,
}) {
  return (
    <div className="fixed inset-0 z-[9999] overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto w-full max-w-[1440px] px-5 py-6 md:px-8 md:py-8">
        <AutomationBuilderViewHeader
          onCancel={onCancel}
          initial={initial}
          setDraft={setDraft}
          draft={draft}
          save={save}
          saving={saving}
        />
        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
          <div className="space-y-4">
            <AutomationRuleNameSection draft={draft} setDraft={setDraft} />
            <AutomationTriggerSection
              draft={draft}
              setDraft={setDraft}
              triggerCatalog={triggerCatalog}
              vehicleAllowed={vehicleAllowed}
              trigger={trigger}
            />
            <AutomationConditionsSection draft={draft} usableFields={usableFields} setDraft={setDraft} />
            <AutomationActionsSection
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
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
              >
                {error}
              </p>
            )}
          </div>
          <AutomationRuleSummary trigger={trigger} draft={draft} preview={preview} />
        </div>
      </div>
    </div>
  );
}
