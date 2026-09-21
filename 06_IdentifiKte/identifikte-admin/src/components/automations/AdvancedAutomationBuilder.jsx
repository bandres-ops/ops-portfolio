import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  ChevronDown,
  ChevronRight,
  Eye,
  Info,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "../ui/Button";

const uid = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const actionDefaults = (type) => {
  if (type === "CREATE_INTERNAL_ALERT")
    return { severity: "WARNING", title: "", message: "" };
  if (type === "CREATE_INCIDENT")
    return { type: "OTHER", severity: "MEDIUM", title: "", description: "" };
  if (type === "NOTIFY_COORDINATORS") return { title: "", message: "" };
  if (type === "CREATE_INTERNAL_NOTIFICATION")
    return { target: "EVENT_ADMINS", title: "", message: "" };
  if (type === "SEND_WEBHOOK") return { webhookEndpointId: "" };
  return {
    recipients: [{ type: "EVENT_COORDINATORS" }],
    title: "",
    message: "",
  };
};
const makeAction = (type = "CREATE_INTERNAL_ALERT") => ({
  id: uid("action"),
  type,
  config: actionDefaults(type),
});
const makePredicate = () => ({
  type: "predicate",
  field: "event.id",
  operator: "EQ",
  value: "",
});
const makeGroup = () => ({ type: "group", operator: "AND", children: [] });
const normalizeTree = (tree, conditions = []) =>
  tree || {
    type: "group",
    operator: "AND",
    children: conditions.map((item) => ({ type: "predicate", ...item })),
  };
const flattenActions = (rule) => {
  if (Array.isArray(rule?.executionPlan) && rule.executionPlan.length)
    return rule.executionPlan.map((step) =>
      step.type === "DELAY"
        ? step
        : { ...step.action, id: step.action?.id || uid("action") }
    );
  if (Array.isArray(rule?.actions) && rule.actions.length) return rule.actions;
  return [makeAction(rule?.actionType || "CREATE_INTERNAL_ALERT")];
};

const Field = ({ label, children }) => (
  <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
    {label}
    <span className="mt-1.5 block">{children}</span>
  </label>
);
const inputClass =
  "h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary";
const compactClass =
  "h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary";
const recipientLabel = (item, catalog) =>
  catalog.find((entry) => entry.type === item?.type)?.label ||
  item?.type ||
  "Destinatarios";

function Predicate({ node, fields, onChange, onRemove }) {
  const field = fields.find((item) => item.id === node.field) || fields[0];
  const operators = field?.allowedOperators || ["EQ", "NEQ"];
  const values = Array.isArray(node.value)
    ? node.value.join(", ")
    : node.value ?? "";
  return (
    <div className="grid gap-2 rounded-lg bg-background p-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(100px,.7fr)_minmax(0,1fr)_auto] sm:items-center">
      <select
        aria-label="Campo de condición"
        value={node.field}
        onChange={(e) =>
          onChange({
            ...node,
            field: e.target.value,
            operator: "EQ",
            value: "",
          })
        }
        className={compactClass}
      >
        {fields.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Operador de condición"
        value={node.operator}
        onChange={(e) => onChange({ ...node, operator: e.target.value })}
        className={compactClass}
      >
        {operators.map((operator) => (
          <option key={operator} value={operator}>
            {{
              EQ: "es",
              NEQ: "no es",
              IN: "está en",
              NOT_IN: "no está en",
              GT: "mayor que",
              GTE: "mayor o igual a",
              LT: "menor que",
              LTE: "menor o igual a",
            }[operator] || operator}
          </option>
        ))}
      </select>
      {field?.dataType === "ENUM" ? (
        <select
          aria-label="Valor de condición"
          value={node.value || ""}
          onChange={(e) => onChange({ ...node, value: e.target.value })}
          className={compactClass}
        >
          <option value="">Seleccionar...</option>
          {(field.values || []).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      ) : (
        <input
          aria-label="Valor de condición"
          value={values}
          onChange={(e) =>
            onChange({
              ...node,
              value: ["IN", "NOT_IN"].includes(node.operator)
                ? e.target.value
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean)
                : field?.dataType === "NUMBER"
                ? Number(e.target.value)
                : e.target.value,
            })
          }
          placeholder={
            field?.dataType === "ENTITY" ? "ID seleccionado" : "Valor"
          }
          className={compactClass}
        />
      )}
      <button
        type="button"
        aria-label="Quitar condición"
        onClick={onRemove}
        className="justify-self-end rounded p-2 text-danger hover:bg-danger/10"
      >
        <Trash2 size={15} />
      </button>
    </div>
  );
}

function ConditionGroup({ node, fields, depth, maxDepth, onChange, onRemove }) {
  const updateChild = (index, child) =>
    onChange({
      ...node,
      children: node.children.map((item, i) => (i === index ? child : item)),
    });
  return (
    <div
      className={`space-y-3 rounded-xl border border-border-subtle p-3 ${
        depth ? "ml-3 bg-background/40 sm:ml-6" : "bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-text-muted">
            Cumplir
          </span>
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
          Sin condiciones. La automatización coincidirá con cada evento
          compatible.
        </p>
      )}
      {node.children.map((child, index) =>
        child.type === "group" ? (
          <ConditionGroup
            key={child.id || index}
            node={child}
            fields={fields}
            depth={depth + 1}
            maxDepth={maxDepth}
            onChange={(value) => updateChild(index, value)}
            onRemove={() =>
              onChange({
                ...node,
                children: node.children.filter((_, i) => i !== index),
              })
            }
          />
        ) : (
          <Predicate
            key={index}
            node={child}
            fields={fields}
            onChange={(value) => updateChild(index, value)}
            onRemove={() =>
              onChange({
                ...node,
                children: node.children.filter((_, i) => i !== index),
              })
            }
          />
        )
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          size="compact"
          onClick={() =>
            onChange({ ...node, children: [...node.children, makePredicate()] })
          }
        >
          <Plus size={14} /> Condición
        </Button>
        {depth < maxDepth && (
          <Button
            variant="ghost"
            size="compact"
            onClick={() =>
              onChange({
                ...node,
                children: [
                  ...node.children,
                  { ...makeGroup(), id: uid("group") },
                ],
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

function ActionEditor({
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
  const isDelay = step.type === "DELAY";
  const config = step.config || {};
  const updateType = (type) =>
    onChange(
      type === "DELAY"
        ? {
            id: step.id || uid("delay"),
            type,
            delay: { mode: "RELATIVE", amount: 5, unit: "MINUTES" },
          }
        : makeAction(type)
    );
  const firstRecipient = config.recipients?.[0] || {
    type:
      scope === "ORGANIZATION" ? "ORGANIZATION_ADMINS" : "EVENT_COORDINATORS",
  };
  const updateRecipientType = (type) =>
    onChange({
      ...step,
      config: {
        ...config,
        recipients: [
          {
            type,
            ...(type === "SPECIFIC_ORGANIZATION_MEMBERS"
              ? { userIds: [] }
              : type === "SPECIFIC_STAFF"
              ? { staffIds: [] }
              : type === "CUSTOM_EMAILS"
              ? { emails: [] }
              : {}),
          },
        ],
      },
    });
  const updateMemberSelection = (value) =>
    onChange({
      ...step,
      config: {
        ...config,
        recipients: [
          {
            type: "SPECIFIC_ORGANIZATION_MEMBERS",
            userIds: Array.from(value.target.selectedOptions).map(
              (option) => option.value
            ),
          },
        ],
      },
    });
  return (
    <article className="rounded-xl border border-border-subtle bg-background p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-xs font-bold text-text-muted">
          {index + 1}
        </span>
        <select
          aria-label={`Tipo del paso ${index + 1}`}
          value={isDelay ? "DELAY" : step.type}
          onChange={(e) => onChange(updateType(e.target.value))}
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
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Modo">
            <select
              value={config.mode}
              onChange={(e) =>
                onChange({
                  ...step,
                  delay: { ...config, mode: e.target.value },
                })
              }
              className={compactClass}
            >
              <option value="RELATIVE">Durante un tiempo</option>
              <option value="EVENT_TIME_OFFSET">
                En relación al inicio del evento
              </option>
            </select>
          </Field>
          {config.mode === "RELATIVE" ? (
            <>
              <Field label="Cantidad">
                <input
                  type="number"
                  min="1"
                  value={config.amount || ""}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      delay: { ...config, amount: Number(e.target.value) },
                    })
                  }
                  className={compactClass}
                />
              </Field>
              <Field label="Unidad">
                <select
                  value={config.unit || "MINUTES"}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      delay: { ...config, unit: e.target.value },
                    })
                  }
                  className={compactClass}
                >
                  {(
                    delayCapabilities?.units || ["MINUTES", "HOURS", "DAYS"]
                  ).map((unit) => (
                    <option key={unit} value={unit}>
                      {unit.toLowerCase()}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          ) : (
            <>
              <Field label="Referencia">
                <select
                  value={config.reference || "EVENT_START"}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      delay: { ...step.delay, reference: e.target.value },
                    })
                  }
                  className={compactClass}
                >
                  <option value="EVENT_START">Inicio del evento</option>
                </select>
              </Field>
              <Field label="Minutos antes/después">
                <input
                  type="number"
                  value={Math.round((step.delay?.offsetSeconds || 0) / 60)}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      delay: {
                        ...step.delay,
                        offsetSeconds: Number(e.target.value) * 60,
                      },
                    })
                  }
                  className={compactClass}
                />
              </Field>
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            "CREATE_INTERNAL_ALERT",
            "NOTIFY_COORDINATORS",
            "CREATE_INTERNAL_NOTIFICATION",
            "CREATE_INCIDENT",
          ].includes(step.type) && (
            <>
              <Field label="Título">
                <input
                  value={config.title || ""}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      config: { ...config, title: e.target.value },
                    })
                  }
                  className={inputClass}
                  placeholder="Título para el equipo"
                />
              </Field>
              <Field
                label={
                  step.type === "CREATE_INCIDENT" ? "Descripción" : "Mensaje"
                }
              >
                <input
                  value={config.message || config.description || ""}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      config: {
                        ...config,
                        [step.type === "CREATE_INCIDENT"
                          ? "description"
                          : "message"]: e.target.value,
                      },
                    })
                  }
                  className={inputClass}
                  placeholder="Información útil"
                />
              </Field>
            </>
          )}
          {step.type === "CREATE_INTERNAL_ALERT" && (
            <Field label="Severidad">
              <select
                value={config.severity || "WARNING"}
                onChange={(e) =>
                  onChange({
                    ...step,
                    config: { ...config, severity: e.target.value },
                  })
                }
                className={compactClass}
              >
                <option>INFO</option>
                <option>WARNING</option>
                <option>HIGH</option>
                <option>CRITICAL</option>
              </select>
            </Field>
          )}
          {step.type === "CREATE_INCIDENT" && (
            <>
              <Field label="Tipo">
                <select
                  value={config.type || "OTHER"}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      config: { ...config, type: e.target.value },
                    })
                  }
                  className={compactClass}
                >
                  {[
                    "MEDICAL",
                    "SECURITY",
                    "LOGISTICS",
                    "LOST_PERSON",
                    "VEHICLE",
                    "INFRASTRUCTURE",
                    "OTHER",
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
              <Field label="Severidad">
                <select
                  value={config.severity || "MEDIUM"}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      config: { ...config, severity: e.target.value },
                    })
                  }
                  className={compactClass}
                >
                  {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
          {step.type === "CREATE_INTERNAL_NOTIFICATION" && (
            <Field label="Destinatarios">
              <select
                value={config.target || "EVENT_ADMINS"}
                onChange={(e) =>
                  onChange({
                    ...step,
                    config: { ...config, target: e.target.value },
                  })
                }
                className={compactClass}
              >
                <option value="EVENT_ADMINS">Administradores del evento</option>
                <option value="EVENT_STAFF">Staff del evento</option>
              </select>
            </Field>
          )}
          {step.type === "SEND_WEBHOOK" && (
            <Field label="Endpoint webhook">
              <select
                required
                value={config.webhookEndpointId || ""}
                onChange={(e) =>
                  onChange({
                    ...step,
                    config: { ...config, webhookEndpointId: e.target.value },
                  })
                }
                className={compactClass}
              >
                <option value="">Seleccionar endpoint...</option>
                {webhookEndpoints.map((endpoint) => (
                  <option key={endpoint.id} value={endpoint.id}>
                    {endpoint.name || endpoint.url || endpoint.id}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {step.type === "SEND_EMAIL" && (
            <>
              <Field label="Título opcional">
                <input
                  value={config.title || ""}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      config: { ...config, title: e.target.value },
                    })
                  }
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
                    .filter(
                      (item) =>
                        scope === "ORGANIZATION" ||
                        item.scope !== "ORGANIZATION"
                    )
                    .map((item) => (
                      <option key={item.type} value={item.type}>
                        {item.label}
                      </option>
                    ))}
                </select>
              </Field>
              {firstRecipient.type === "SPECIFIC_ORGANIZATION_MEMBERS" && (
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
              {firstRecipient.type === "CUSTOM_EMAILS" && (
                <Field label="Emails">
                  <input
                    value={firstRecipient.emails?.join(", ") || ""}
                    onChange={(e) =>
                      onChange({
                        ...step,
                        config: {
                          ...config,
                          recipients: [
                            {
                              type: "CUSTOM_EMAILS",
                              emails: e.target.value
                                .split(",")
                                .map((email) => email.trim())
                                .filter(Boolean),
                            },
                          ],
                        },
                      })
                    }
                    className={inputClass}
                    placeholder="correo@cliente.com"
                  />
                </Field>
              )}
              {firstRecipient.type !== "CUSTOM_EMAILS" &&
                firstRecipient.type !== "SPECIFIC_ORGANIZATION_MEMBERS" && (
                  <p className="text-xs text-text-secondary">
                    {recipientLabel(firstRecipient, recipientCatalog)}
                  </p>
                )}
            </>
          )}
        </div>
      )}
    </article>
  );
}

export default function AdvancedAutomationBuilder({
  initial,
  metadata,
  scope = "EVENT",
  onCancel,
  onSave,
  saving = false,
  vehicleAllowed = true,
  advancedAllowed = true,
  webhookEndpoints = [],
  organizationMembers = [],
}) {
  const triggerCatalog = metadata?.triggers || [];
  const actionCatalog = metadata?.actions || [];
  const fields = metadata?.conditionCapabilities || [];
  const delayCapabilities = metadata?.delayCapabilities || {};
  const [draft, setDraft] = useState(() => ({
    name: initial?.name || "",
    triggerType:
      initial?.triggerType || triggerCatalog[0]?.code || "incident.created",
    triggerConfig: initial?.triggerConfig || {},
    conditionTree: normalizeTree(initial?.conditionTree, initial?.conditions),
    steps: flattenActions(initial),
    enabled: initial?.enabled !== false,
  }));
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(true);
  useEffect(() => {
    if (!draft.triggerType && triggerCatalog[0])
      setDraft((current) => ({
        ...current,
        triggerType: triggerCatalog[0].code,
      }));
  }, [triggerCatalog, draft.triggerType]);
  const trigger = triggerCatalog.find(
    (item) => (item.code || item.id) === draft.triggerType
  );
  const advanced = Boolean(
    draft.conditionTree?.operator === "OR" ||
      draft.conditionTree?.children?.some((item) => item.type === "group") ||
      draft.steps.length > 1 ||
      draft.steps.some((item) => item.type === "DELAY") ||
      scope === "ORGANIZATION"
  );
  const usableFields = useMemo(
    () =>
      fields.filter(
        (field) =>
          !field.triggerCompatibility ||
          field.triggerCompatibility.includes(draft.triggerType)
      ),
    [fields, draft.triggerType]
  );
  const updateStep = (index, value) =>
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((item, i) =>
        i === index
          ? { ...value, id: value.id || item.id || uid("step") }
          : item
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
    if (!draft.name.trim())
      return setError("Ingresá un nombre para la automatización.");
    if (!draft.steps.length || draft.steps.at(-1).type === "DELAY")
      return setError(
        "Agregá una acción final. Una automatización no puede terminar con una espera."
      );
    if (advanced && !advancedAllowed)
      return setError(
        "Estas funciones requieren Automatizaciones avanzadas Enterprise."
      );
    if (
      draft.steps.some((item) => item.type === "SEND_WEBHOOK") &&
      !draft.steps.find((item) => item.type === "SEND_WEBHOOK").config
        ?.webhookEndpointId
    )
      return setError("Seleccioná un endpoint webhook existente.");
    setError("");
    onSave({
      ...draft,
      id: initial?.id,
      actions: draft.steps.filter((item) => item.type !== "DELAY"),
      steps: draft.steps.map((item) =>
        item.type === "DELAY"
          ? item
          : { id: item.id, type: "ACTION", action: item }
      ),
    });
  };
  const preview = `${trigger?.label || draft.triggerType}${
    draft.conditionTree?.children?.length
      ? ` · ${draft.conditionTree.children.length} condición(es)`
      : ""
  } → ${draft.steps
    .map((item) =>
      item.type === "DELAY"
        ? "esperar"
        : actionCatalog.find((action) => action.code === item.type)?.label ||
          item.type
    )
    .join(", ")}`;
  if (draft)
    return (
      <div className="fixed inset-0 z-[9999] overflow-y-auto bg-background custom-scrollbar">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-6 md:px-8 md:py-8">
          <header className="flex flex-wrap items-start justify-between gap-5 border-b border-border pb-6">
            <div>
              <button
                type="button"
                onClick={onCancel}
                className="mb-4 flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
              >
                <ArrowLeft size={16} /> Automatizaciones
              </button>
              <h1 className="text-3xl font-bold tracking-tight text-text-primary">
                {initial?.id ? "Editar automatización" : "Nueva automatización"}
              </h1>
              <p className="mt-2 text-base text-text-secondary">
                Definí cuándo se ejecuta y qué acciones realizar. En simples
                pasos.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, enabled: !draft.enabled })}
                className="flex items-center gap-2 text-sm font-semibold text-text-primary"
                aria-pressed={draft.enabled}
              >
                <span
                  className={`relative h-7 w-12 rounded-full border transition ${
                    draft.enabled
                      ? "border-brand-primary bg-brand-primary"
                      : "border-border bg-surface"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                      draft.enabled ? "left-6" : "left-0.5"
                    }`}
                  />
                </span>{" "}
                Activa
              </button>
              <Button onClick={save} disabled={saving} isLoading={saving}>
                Guardar regla
              </Button>
            </div>
          </header>
          <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
            <div className="space-y-4">
              <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-text-primary">
                      Nombre de la regla
                    </h2>
                    <p className="mt-1 text-sm text-text-secondary">
                      Un nombre claro te ayuda a identificarla después.
                    </p>
                    <input
                      autoFocus
                      value={draft.name}
                      onChange={(e) =>
                        setDraft({ ...draft, name: e.target.value })
                      }
                      placeholder="Ej. Avisar incidente crítico"
                      className={`${inputClass} mt-4`}
                    />
                    <p className="mt-2 text-right text-xs text-text-muted">
                      {draft.name.length}/100
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
                    2
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-text-primary">
                      CUANDO
                    </h2>
                    <p className="mt-1 text-sm text-text-secondary">
                      Seleccioná el evento que activa la regla.
                    </p>
                    <select
                      value={draft.triggerType}
                      onChange={(e) =>
                        setDraft({ ...draft, triggerType: e.target.value })
                      }
                      className={`${inputClass} mt-4`}
                    >
                      {triggerCatalog.map((item) => (
                        <option
                          key={item.code || item.id}
                          value={item.code || item.id}
                          disabled={
                            String(item.code || item.id).startsWith(
                              "vehicle."
                            ) && !vehicleAllowed
                          }
                        >
                          {item.label || item.code}
                          {String(item.code || item.id).startsWith(
                            "vehicle."
                          ) && !vehicleAllowed
                            ? " · Enterprise"
                            : ""}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-xs text-text-muted">
                      {trigger?.code || draft.triggerType}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
                    3
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold text-text-primary">
                      SOLO SI{" "}
                      <span className="text-sm font-normal text-text-muted">
                        (opcional)
                      </span>
                    </h2>
                    <p className="mt-1 text-sm text-text-secondary">
                      Agregá condiciones para que la regla se ejecute sólo en
                      ciertos casos.
                    </p>
                    <div className="mt-4">
                      <ConditionGroup
                        node={draft.conditionTree}
                        fields={
                          usableFields.length
                            ? usableFields
                            : [
                                {
                                  id: "event.id",
                                  label: "Evento",
                                  dataType: "ENTITY",
                                  allowedOperators: ["EQ", "IN"],
                                },
                              ]
                        }
                        depth={0}
                        maxDepth={5}
                        onChange={(conditionTree) =>
                          setDraft({ ...draft, conditionTree })
                        }
                      />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-text-secondary">
                      <Info size={15} /> Si no agregás condiciones, se ejecutará
                      siempre.
                    </div>
                  </div>
                </div>
              </section>
              <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 font-bold text-brand-primary">
                    4
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold text-text-primary">
                          ENTONCES
                        </h2>
                        <p className="mt-1 text-sm text-text-secondary">
                          Definí una o más acciones que se ejecutarán.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="compact"
                        disabled={
                          draft.steps.length >=
                          (delayCapabilities.maxPlanSteps || 25)
                        }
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
              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
                >
                  {error}
                </p>
              )}
            </div>
            <aside className="rounded-xl border border-border bg-surface p-5 xl:sticky xl:top-6">
              <div className="flex items-center gap-2 text-brand-primary">
                <Bell size={20} />
                <h2 className="text-lg font-semibold text-text-primary">
                  Resumen de la regla
                </h2>
              </div>
              <div className="mt-5 rounded-lg border border-border bg-background p-5 text-lg font-semibold leading-7 text-text-primary">
                Cuando se {trigger?.label?.toLowerCase() || "active el evento"},{" "}
                {draft.steps.length
                  ? `ejecutá ${
                      draft.steps.length === 1
                        ? "una acción"
                        : `${draft.steps.length} acciones`
                    }`
                  : "definí qué debe suceder"}
                .
              </div>
              <div className="my-5 border-t border-border" />
              <div className="flex items-center gap-2 text-sm font-semibold text-brand-primary">
                <Eye size={17} /> Vista previa de la regla
              </div>
              <p className="mt-3 text-sm leading-6 text-text-secondary">
                {preview}
              </p>
              <div className="mt-5 flex gap-2 rounded-lg bg-background p-3 text-xs leading-5 text-text-secondary">
                <Info className="mt-0.5 shrink-0" size={15} /> Este es un
                resumen en lenguaje natural. La regla se guardará con la
                configuración que definiste.
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/80 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
              Builder de automatizaciones
            </p>
            <h1 className="mt-1 text-2xl font-bold text-text-primary">
              {initial?.id ? "Editar automatización" : "Nueva automatización"}
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              Configurá tu regla con una estructura clara y sin código.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar"
            title="Cerrar"
            className="rounded-lg p-2 text-text-secondary hover:bg-surface"
          >
            <X size={20} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-6 sm:py-5">
          <div className="space-y-5">
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <Field label="Nombre de la automatización">
                  <input
                    autoFocus
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                    placeholder="Ej. Avisar incidente crítico"
                    className={inputClass}
                  />
                </Field>
                <div className="rounded-lg bg-background px-3 py-2 text-xs text-text-secondary">
                  Alcance
                  <br />
                  <strong className="text-text-primary">
                    {scope === "ORGANIZATION"
                      ? "Toda la organización"
                      : "Este evento"}
                  </strong>
                </div>
              </div>
              {scope === "ORGANIZATION" && (
                <p className="mt-3 text-sm text-text-secondary">
                  Esta automatización puede ejecutarse en varios eventos de la
                  organización. Usá la condición Evento para limitar su alcance.
                </p>
              )}
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
              <p className="mb-3 text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
                CUANDO
              </p>
              <Field label="Disparador">
                <select
                  value={draft.triggerType}
                  onChange={(e) =>
                    setDraft({ ...draft, triggerType: e.target.value })
                  }
                  className={inputClass}
                >
                  {triggerCatalog.map((item) => (
                    <option
                      key={item.code || item.id}
                      value={item.code || item.id}
                      disabled={
                        String(item.code || item.id).startsWith("vehicle.") &&
                        !vehicleAllowed
                      }
                    >
                      {item.label || item.code}
                      {String(item.code || item.id).startsWith("vehicle.") &&
                      !vehicleAllowed
                        ? " · Enterprise"
                        : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="mt-2 text-xs text-text-secondary">
                {trigger?.label || draft.triggerType} ·{" "}
                {trigger?.code || draft.triggerType}
              </p>
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
                  SI
                </p>
                <span className="text-xs text-text-muted">
                  {advanced ? "Función avanzada" : "Regla simple"}
                </span>
              </div>
              <ConditionGroup
                node={draft.conditionTree}
                fields={
                  usableFields.length
                    ? usableFields
                    : [
                        {
                          id: "event.id",
                          label: "Evento",
                          dataType: "ENTITY",
                          allowedOperators: ["EQ", "IN"],
                        },
                      ]
                }
                depth={0}
                maxDepth={5}
                onChange={(conditionTree) =>
                  setDraft({ ...draft, conditionTree })
                }
              />
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
                    ENTONCES
                  </p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Si un paso falla definitivamente, la automatización se
                    detiene.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="compact"
                  disabled={
                    draft.steps.length >= (delayCapabilities.maxPlanSteps || 25)
                  }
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
            <section className="rounded-2xl border border-border bg-background p-4">
              <button
                type="button"
                className="flex w-full items-center justify-between text-left"
                onClick={() => setPreviewOpen(!previewOpen)}
              >
                <span className="text-sm font-semibold text-text-primary">
                  Vista previa
                </span>
                {previewOpen ? (
                  <ChevronDown size={16} />
                ) : (
                  <ChevronRight size={16} />
                )}
              </button>
              {previewOpen && (
                <p className="mt-3 text-sm leading-6 text-text-secondary">
                  Cuando ocurra{" "}
                  <strong className="text-text-primary">{preview}</strong>.
                </p>
              )}
            </section>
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
