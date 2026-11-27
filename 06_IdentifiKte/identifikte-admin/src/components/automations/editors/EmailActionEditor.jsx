import { Field } from './automationFields.jsx';
import { inputClass } from './automationFields.jsx';
import { recipientLabel } from './automationFields.jsx';
export default function EmailActionEditor({
  config,
  onConfigChange,
  recipientCatalog,
  organizationMembers,
  scope,
}) {
  const firstRecipient = config.recipients?.[0] || {
    type: scope === 'ORGANIZATION' ? 'ORGANIZATION_ADMINS' : 'EVENT_COORDINATORS',
  };
  const updateRecipientType = (type) =>
    onConfigChange({
      ...config,
      recipients: [
        {
          type,
          ...(type === 'SPECIFIC_ORGANIZATION_MEMBERS'
            ? { userIds: [] }
            : type === 'SPECIFIC_STAFF'
            ? { staffIds: [] }
            : type === 'CUSTOM_EMAILS'
            ? { emails: [] }
            : {}),
        },
      ],
    });
  const updateMemberSelection = (value) =>
    onConfigChange({
      ...config,
      recipients: [
        {
          type: 'SPECIFIC_ORGANIZATION_MEMBERS',
          userIds: Array.from(value.target.selectedOptions).map((option) => option.value),
        },
      ],
    });
  return (
    <>
      <Field label="Título opcional">
        <input
          value={config.title || ''}
          onChange={(e) => onConfigChange({ ...config, title: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="Tipo de destinatario">
        <select
          value={firstRecipient.type}
          onChange={(e) => updateRecipientType(e.target.value)}
          className={inputClass}
        >
          {recipientCatalog
            .filter((item) => scope === 'ORGANIZATION' || item.scope !== 'ORGANIZATION')
            .map((item) => (
              <option key={item.type} value={item.type}>
                {item.label}
              </option>
            ))}
        </select>
      </Field>
      {firstRecipient.type === 'SPECIFIC_ORGANIZATION_MEMBERS' && (
        <Field label="Miembros">
          <select
            multiple
            value={firstRecipient.userIds || []}
            onChange={updateMemberSelection}
            className={`${inputClass} h-24`}
          >
            {organizationMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName || member.email} · {member.role}
              </option>
            ))}
          </select>
        </Field>
      )}
      {firstRecipient.type === 'CUSTOM_EMAILS' && (
        <Field label="Emails">
          <input
            value={firstRecipient.emails?.join(', ') || ''}
            onChange={(e) =>
              onConfigChange({
                ...config,
                recipients: [
                  {
                    type: 'CUSTOM_EMAILS',
                    emails: e.target.value
                      .split(',')
                      .map((email) => email.trim())
                      .filter(Boolean),
                  },
                ],
              })
            }
            className={inputClass}
            placeholder="correo@cliente.com"
          />
        </Field>
      )}
      {firstRecipient.type !== 'CUSTOM_EMAILS' && firstRecipient.type !== 'SPECIFIC_ORGANIZATION_MEMBERS' && (
        <p className="text-xs text-text-secondary">{recipientLabel(firstRecipient, recipientCatalog)}</p>
      )}
    </>
  );
}
