import { uid } from '../../utils/automations/automationDraft.js';
import { makeAction } from '../../utils/automations/automationDraft.js';
import { compactClass } from './editors/automationFields.jsx';
import { ArrowUp } from 'lucide-react';
import { ArrowDown } from 'lucide-react';
import { Trash2 } from 'lucide-react';
import DelayActionEditor from './editors/DelayActionEditor.jsx';
import ActionConfigEditor from './editors/ActionConfigEditor.jsx';
export function ActionEditor({
  step,
  index,
  actions,
  actionCatalog,
  delayCapabilities,
  webhookEndpoints,
  recipientCatalog,
  organizationMembers,
  scope,
  onChange,
  onMove,
  onRemove,
}) {
  const isDelay = step.type === 'DELAY';
  const config = (isDelay ? step.delay : step.config) || {};
  const updateType = (type) =>
    onChange(
      type === 'DELAY'
        ? {
            id: step.id || uid('delay'),
            type,
            delay: { mode: 'RELATIVE', amount: 5, unit: 'MINUTES' },
          }
        : makeAction(type)
    );

  return (
    <article className="rounded-xl border border-border-subtle bg-background p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-xs font-bold text-text-muted">
          {index + 1}
        </span>
        <select
          aria-label={`Tipo del paso ${index + 1}`}
          value={isDelay ? 'DELAY' : step.type}
          onChange={(e) => updateType(e.target.value)}
          className={`${compactClass} min-w-[190px] flex-1`}
        >
          <option value="DELAY">Espera</option>
          {actionCatalog.map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Mover paso hacia arriba"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          className="rounded p-2 text-text-muted disabled:opacity-30"
        >
          <ArrowUp size={15} />
        </button>
        <button
          type="button"
          aria-label="Mover paso hacia abajo"
          disabled={index === actions.length - 1}
          onClick={() => onMove(1)}
          className="rounded p-2 text-text-muted disabled:opacity-30"
        >
          <ArrowDown size={15} />
        </button>
        {actions.length > 1 && (
          <button
            type="button"
            aria-label="Quitar paso"
            onClick={onRemove}
            className="rounded p-2 text-danger"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {isDelay ? (
        <DelayActionEditor
          config={config}
          delayCapabilities={delayCapabilities}
          onConfigChange={(delay) => onChange({ ...step, delay })}
        />
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <ActionConfigEditor
            type={step.type}
            config={config}
            onConfigChange={(config) => onChange({ ...step, config })}
            webhookEndpoints={webhookEndpoints}
            emailProps={{
              recipientCatalog,
              organizationMembers,
              scope,
            }}
          />
        </div>
      )}
    </article>
  );
}
