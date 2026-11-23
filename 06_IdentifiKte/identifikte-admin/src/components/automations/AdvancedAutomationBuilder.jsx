import { useAutomationDraft } from '../../hooks/automations/useAutomationDraft.js';
import AutomationLegacyBuilderView from './views/AutomationLegacyBuilderView.jsx';
import AutomationBuilderView from './views/AutomationBuilderView.jsx';

export default function AdvancedAutomationBuilder({
  initial,
  metadata,
  scope = 'EVENT',
  onCancel,
  onSave,
  saving = false,
  vehicleAllowed = true,
  advancedAllowed = true,
  webhookEndpoints = [],
  organizationMembers = [],
}) {
  const {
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
  } = useAutomationDraft({ metadata, initial, scope, advancedAllowed, onSave });
  if (draft)
    return (
      <AutomationBuilderView
        onCancel={onCancel}
        initial={initial}
        setDraft={setDraft}
        draft={draft}
        save={save}
        saving={saving}
        triggerCatalog={triggerCatalog}
        vehicleAllowed={vehicleAllowed}
        trigger={trigger}
        usableFields={usableFields}
        delayCapabilities={delayCapabilities}
        actionCatalog={actionCatalog}
        webhookEndpoints={webhookEndpoints}
        metadata={metadata}
        organizationMembers={organizationMembers}
        scope={scope}
        updateStep={updateStep}
        moveStep={moveStep}
        error={error}
        preview={preview}
      />
    );
  return (
    <AutomationLegacyBuilderView
      initial={initial}
      onCancel={onCancel}
      draft={draft}
      setDraft={setDraft}
      scope={scope}
      triggerCatalog={triggerCatalog}
      vehicleAllowed={vehicleAllowed}
      trigger={trigger}
      advanced={advanced}
      usableFields={usableFields}
      delayCapabilities={delayCapabilities}
      actionCatalog={actionCatalog}
      webhookEndpoints={webhookEndpoints}
      metadata={metadata}
      organizationMembers={organizationMembers}
      updateStep={updateStep}
      moveStep={moveStep}
      setPreviewOpen={setPreviewOpen}
      previewOpen={previewOpen}
      preview={preview}
      error={error}
      saving={saving}
      save={save}
    />
  );
}
