import {
  canAddConditionGroup,
  replaceConditionChild,
  removeConditionChild,
  appendConditionChild,
} from '../../../utils/automations/automationTree.js';
import { compactClass } from '../editors/automationFields.jsx';
import { Trash2 } from 'lucide-react';
import { Predicate } from './Predicate.jsx';
import { Button } from '../../ui/Button';
import { makePredicate } from '../../../utils/automations/automationTree.js';
import { Plus } from 'lucide-react';
import { makeGroup } from '../../../utils/automations/automationTree.js';
import { uid } from '../../../utils/automations/automationDraft.js';
export function ConditionGroup({ node, fields, depth, maxDepth, onChange, onRemove }) {
  const updateChild = (index, child) => onChange(replaceConditionChild(node, index, child));
  return (
    <div
      className={`space-y-3 rounded-xl border border-border-subtle p-3 ${
        depth ? 'ml-3 bg-background/40 sm:ml-6' : 'bg-surface'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-text-muted">Cumplir</span>
          <select
            aria-label="Operador del grupo"
            value={node.operator}
            onChange={(e) => onChange({ ...node, operator: e.target.value })}
            className={compactClass}
          >
            <option value="AND">Todas</option>
            <option value="OR">Cualquiera</option>
          </select>
          <span className="text-[11px] text-text-muted">({node.operator})</span>
        </div>
        {depth > 0 && (
          <button
            type="button"
            aria-label="Quitar grupo"
            onClick={onRemove}
            className="rounded p-2 text-danger hover:bg-danger/10"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {!node.children.length && (
        <p className="rounded-lg border border-dashed border-border p-3 text-sm text-text-secondary">
          Sin condiciones. La automatización coincidirá con cada evento compatible.
        </p>
      )}
      {node.children.map((child, index) =>
        child.type === 'group' ? (
          <ConditionGroup
            key={child.id || index}
            node={child}
            fields={fields}
            depth={depth + 1}
            maxDepth={maxDepth}
            onChange={(value) => updateChild(index, value)}
            onRemove={() => onChange(removeConditionChild(node, index))}
          />
        ) : (
          <Predicate
            key={index}
            node={child}
            fields={fields}
            onChange={(value) => updateChild(index, value)}
            onRemove={() => onChange(removeConditionChild(node, index))}
          />
        )
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="compact"
          onClick={() => onChange(appendConditionChild(node, makePredicate()))}
        >
          <Plus size={14} /> Condición
        </Button>
        {canAddConditionGroup(depth, maxDepth) && (
          <Button
            variant="ghost"
            size="compact"
            onClick={() =>
              onChange({
                ...node,
                children: [...node.children, { ...makeGroup(), id: uid('group') }],
              })
            }
          >
            <Plus size={14} /> Grupo
          </Button>
        )}
      </div>
    </div>
  );
}
