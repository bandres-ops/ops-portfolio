import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  History,
  Plus,
  Search,
  Trash2,
  ArrowUp,
  ArrowDown,
  Zap,
} from "lucide-react";
import api from "../services/api";
import { Sidebar } from "../components/layout/Sidebar";
import { FEATURE_CODES } from "../services/featureEntitlementService";
import { useFeatureEntitlement } from "../hooks/useFeatureEntitlement";
import { Button } from "../components/ui/Button";
import { PageLoader } from "../components/ui/PageLoader";
import PageErrorBanner from "../components/PageErrorBanner";
import UpgradeCard from "../components/entitlements/UpgradeCard";
import { Dialog } from "../components/ui/Dialog";
import AdvancedAutomationBuilder from "../components/automations/AdvancedAutomationBuilder";

const TRIGGERS = [
  ["checkpoint.entered", "Entrada a checkpoint", "Checkpoints"],
  ["staff.gps_lost", "GPS de staff perdido", "Staff"],
  ["staff.gps_restored", "GPS de staff restaurado", "Staff"],
  ["incident.created", "Incidente creado", "Incidentes"],
  [
    "incident.severity_changed",
    "Severidad de incidente modificada",
    "Incidentes",
  ],
  ["incident.resolved", "Incidente resuelto", "Incidentes"],
  ["vehicle.offline", "Vehículo sin señal", "Vehículos"],
  ["vehicle.online", "Vehículo vuelve a estar en línea", "Vehículos"],
  ["vehicle.checkpoint_reached", "Vehículo alcanza checkpoint", "Vehículos"],
  ["vehicle.destination_reached", "Vehículo llega al destino", "Vehículos"],
  ["vehicle.route_deviation", "Vehículo se desvía de la ruta", "Vehículos"],
  ["route.progress_reached", "Progreso de ruta alcanzado", "Rutas"],
  ["CAPACITY_THRESHOLD_REACHED", "Capacidad alcanzada", "Capacidad"],
  ["REMAINING_CAPACITY_THRESHOLD", "Pocos cupos", "Capacidad"],
  ["PAYMENT_PENDING_TOO_LONG", "Pago pendiente demasiado tiempo", "Pagos"],
  ["EVENT_STARTS_IN", "El evento está por comenzar", "Evento"],
  ["EVENT_FINISHED", "El evento finalizó", "Evento"],
  ["REFUND_OR_CHARGEBACK", "Reembolso o contracargo", "Pagos"],
];
const ACTIONS = [
  ["CREATE_INTERNAL_ALERT", "Crear alerta"],
  ["NOTIFY_COORDINATORS", "Avisar coordinadores"],
  ["CREATE_INCIDENT", "Crear incidente"],
  ["SEND_EMAIL", "Enviar email"],
  ["CREATE_INTERNAL_NOTIFICATION", "Crear notificación interna"],
];
const triggerLabels = Object.fromEntries(
  TRIGGERS.map(([id, label]) => [id, label])
);
const actionLabels = Object.fromEntries(ACTIONS);
const statusLabels = {
  SUCCEEDED: "Completada",
  PARTIALLY_FAILED: "Completada parcialmente",
  PENDING: "Pendiente",
  RUNNING: "Ejecutando",
  RETRYING: "Reintentando",
  FAILED: "Fallida",
  SKIPPED: "Omitida",
  CANCELLED: "Cancelada",
};
const makeAction = () => ({
  id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  type: "CREATE_INTERNAL_ALERT",
  config: { severity: "WARNING", title: "", message: "" },
});
const emptyRule = () => ({
  name: "",
  triggerType: "incident.created",
  triggerConfig: {},
  conditions: [],
  actions: [makeAction()],
});

function Field({ label, children }) {
  return (
    <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
      {label}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

function EventAutomationsShell({ eventId, children }) {
  return (
    <div className="flex h-screen min-h-0 overflow-hidden bg-background">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto p-5 md:p-8 custom-scrollbar">
        {children}
      </main>
    </div>
  );
}

function RuleEditor({ initial, onClose, onSave, saving, vehicleAllowed }) {
  const [draft, setDraft] = useState(initial || emptyRule());
  const [error, setError] = useState("");
  const update = (patch) => setDraft((current) => ({ ...current, ...patch }));
  const updateAction = (index, patch) =>
    update({
      actions: draft.actions.map((action, i) =>
        i === index ? { ...action, ...patch } : action
      ),
    });
  const updateCondition = (index, patch) =>
    update({
      conditions: draft.conditions.map((condition, i) =>
        i === index ? { ...condition, ...patch } : condition
      ),
    });
  const vehicleTrigger = draft.triggerType.startsWith("vehicle.");
  const save = async () => {
    if (!draft.name.trim())
      return setError("Ingresá un nombre para la automatización.");
    if (!draft.actions.length) return setError("Agregá al menos una acción.");
    if (vehicleTrigger && !vehicleAllowed)
      return setError("Este trigger requiere Vehicle Tracking Enterprise.");
    setError("");
    await onSave(draft);
  };
  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={initial?.id ? "Editar automatización" : "Nueva automatización"}
      description="Configurá una regla operacional sin código."
      size="wide"
    >
      <div className="max-h-[min(70vh,680px)] space-y-6 overflow-y-auto pr-1">
        <Field label="Nombre">
          <input
            autoFocus
            value={draft.name}
            onChange={(event) => update({ name: event.target.value })}
            placeholder="Ej. Incidente crítico: avisar coordinadores"
            className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"
          />
        </Field>
        <section>
          <p className="mb-3 text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
            CUANDO
          </p>
          <Field label="Trigger">
            <select
              value={draft.triggerType}
              onChange={(event) =>
                update({ triggerType: event.target.value, conditions: [] })
              }
              className="h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-text-primary"
            >
              {TRIGGERS.map(([id, label, category]) => (
                <option
                  key={id}
                  value={id}
                  disabled={id.startsWith("vehicle.") && !vehicleAllowed}
                >
                  {category} · {label}
                  {id.startsWith("vehicle.") && !vehicleAllowed
                    ? " · Enterprise"
                    : ""}
                </option>
              ))}
            </select>
          </Field>
          <p className="mt-2 text-xs text-text-secondary">
            {triggerLabels[draft.triggerType] || "Evento operacional"} se evalúa
            en el backend cuando ocurre una señal real.
          </p>
          {vehicleTrigger && !vehicleAllowed && (
            <p className="mt-2 text-xs text-warning">
              Requiere Vehicle Tracking Enterprise.
            </p>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
              SI
            </p>
            <Button
              variant="secondary"
              size="compact"
              onClick={() =>
                update({
                  conditions: [
                    ...draft.conditions,
                    {
                      field: "incident.severity",
                      operator: "EQUALS",
                      value: "HIGH",
                    },
                  ],
                })
              }
            >
              <Plus size={14} /> Agregar condición
            </Button>
          </div>
          {!draft.conditions.length ? (
            <p className="rounded-lg bg-background p-3 text-sm text-text-secondary">
              Sin condiciones. La automatización se ejecutará cada vez que
              ocurra este trigger en el evento.
            </p>
          ) : (
            <div className="space-y-2">
              {draft.conditions.map((condition, index) => (
                <div key={index} className="flex flex-wrap items-center gap-2">
                  {index > 0 && (
                    <span className="w-full text-center text-xs font-bold text-text-muted sm:w-auto">
                      Y
                    </span>
                  )}
                  <select
                    value={condition.field}
                    onChange={(event) =>
                      updateCondition(index, { field: event.target.value })
                    }
                    className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                  >
                    <option value="vehicle.id">Vehículo</option>
                    <option value="vehicle.type">Tipo de vehículo</option>
                    <option value="route.id">Ruta</option>
                    <option value="checkpoint.id">Checkpoint</option>
                    <option value="staff.id">Staff</option>
                    <option value="staff.role">Rol de staff</option>
                    <option value="incident.type">Tipo de incidente</option>
                    <option value="incident.severity">Severidad</option>
                    <option value="route.progress">Progreso de ruta</option>
                  </select>
                  <select
                    value={condition.operator}
                    onChange={(event) =>
                      updateCondition(index, { operator: event.target.value })
                    }
                    className="h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                  >
                    <option value="EQUALS">es</option>
                    <option value="NOT_EQUALS">no es</option>
                    <option value="GREATER_THAN_OR_EQUAL">
                      es mayor o igual a
                    </option>
                    <option value="IN">está en</option>
                  </select>
                  <input
                    value={
                      Array.isArray(condition.value)
                        ? condition.value.join(", ")
                        : condition.value || ""
                    }
                    onChange={(event) =>
                      updateCondition(index, { value: event.target.value })
                    }
                    placeholder="Nombre o valor"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                  />
                  <button
                    type="button"
                    aria-label="Quitar condición"
                    onClick={() =>
                      update({
                        conditions: draft.conditions.filter(
                          (_, i) => i !== index
                        ),
                      })
                    }
                    className="rounded p-2 text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
              ENTONCES{" "}
              <span className="ml-2 text-[10px] font-normal tracking-normal text-text-muted">
                {draft.actions.length} de 5 acciones
              </span>
            </p>
            <Button
              variant="secondary"
              size="compact"
              disabled={draft.actions.length >= 5}
              onClick={() =>
                update({ actions: [...draft.actions, makeAction()] })
              }
            >
              <Plus size={14} /> Agregar acción
            </Button>
          </div>
          <div className="space-y-3">
            {draft.actions.map((action, index) => (
              <div key={action.id} className="rounded-lg bg-background p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-text-muted">
                    {index + 1}.
                  </span>
                  <select
                    value={action.type}
                    onChange={(event) =>
                      updateAction(index, {
                        type: event.target.value,
                        config: {},
                      })
                    }
                    className="h-9 min-w-[210px] flex-1 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                  >
                    {ACTIONS.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Subir acción"
                    disabled={index === 0}
                    onClick={() =>
                      update({
                        actions: draft.actions.map((item, i) =>
                          i === index - 1
                            ? action
                            : i === index
                            ? draft.actions[i - 1]
                            : item
                        ),
                      })
                    }
                    className="rounded p-2 text-text-muted disabled:opacity-30"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Bajar acción"
                    disabled={index === draft.actions.length - 1}
                    onClick={() =>
                      update({
                        actions: draft.actions.map((item, i) =>
                          i === index + 1
                            ? action
                            : i === index
                            ? draft.actions[i + 1]
                            : item
                        ),
                      })
                    }
                    className="rounded p-2 text-text-muted disabled:opacity-30"
                  >
                    <ArrowDown size={14} />
                  </button>
                  {draft.actions.length > 1 && (
                    <button
                      type="button"
                      aria-label="Quitar acción"
                      onClick={() =>
                        update({
                          actions: draft.actions.filter((_, i) => i !== index),
                        })
                      }
                      className="rounded p-2 text-danger"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                {[
                  "CREATE_INTERNAL_ALERT",
                  "NOTIFY_COORDINATORS",
                  "CREATE_INTERNAL_NOTIFICATION",
                  "CREATE_INCIDENT",
                ].includes(action.type) && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label="Título">
                      <input
                        value={action.config?.title || ""}
                        onChange={(event) =>
                          updateAction(index, {
                            config: {
                              ...action.config,
                              title: event.target.value,
                            },
                          })
                        }
                        placeholder="Título visible para el equipo"
                        className="h-9 w-full rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                      />
                    </Field>
                    <Field label="Mensaje">
                      <input
                        value={action.config?.message || ""}
                        onChange={(event) =>
                          updateAction(index, {
                            config: {
                              ...action.config,
                              message: event.target.value,
                            },
                          })
                        }
                        placeholder="Qué debe saber el equipo"
                        className="h-9 w-full rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                      />
                    </Field>
                  </div>
                )}
                {action.type === "CREATE_INTERNAL_ALERT" && (
                  <Field label="Severidad">
                    <select
                      value={action.config?.severity || "WARNING"}
                      onChange={(event) =>
                        updateAction(index, {
                          config: {
                            ...action.config,
                            severity: event.target.value,
                          },
                        })
                      }
                      className="mt-3 h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                    >
                      <option>INFO</option>
                      <option>WARNING</option>
                      <option>HIGH</option>
                      <option>CRITICAL</option>
                    </select>
                  </Field>
                )}
                {action.type === "CREATE_INTERNAL_NOTIFICATION" && (
                  <Field label="Destinatarios">
                    <select
                      value={action.config?.target || "EVENT_ADMINS"}
                      onChange={(event) =>
                        updateAction(index, {
                          config: {
                            ...action.config,
                            target: event.target.value,
                          },
                        })
                      }
                      className="mt-3 h-9 rounded-lg border border-border bg-input-background px-2 text-xs text-text-primary"
                    >
                      <option value="EVENT_ADMINS">Administradores</option>
                      <option value="EVENT_STAFF">Staff del evento</option>
                    </select>
                  </Field>
                )}
              </div>
            ))}
          </div>
        </section>
        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button
          onClick={() => void save()}
          disabled={saving}
          isLoading={saving}
        >
          Guardar automatización
        </Button>
      </div>
    </Dialog>
  );
}

export default function EventAutomationsPage() {
  const { eventId } = useParams();
  const {
    status: entitlementStatus,
    allowed,
    retry,
  } = useFeatureEntitlement(eventId, FEATURE_CODES.AUTOMATIONS);
  const { allowed: advancedAllowed } = useFeatureEntitlement(
    eventId,
    FEATURE_CODES.ADVANCED_AUTOMATIONS
  );
  const { status: vehicleEntitlementStatus, allowed: vehicleAllowed } =
    useFeatureEntitlement(eventId, FEATURE_CODES.VEHICLE_TRACKING);
  const [tab, setTab] = useState("rules");
  const [data, setData] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState(null);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyQuery, setHistoryQuery] = useState("");
  const loadRules = async () => {
    setError(null);
    try {
      const response = await api.get(`/api/events/${eventId}/automations`);
      setData(response.data?.data || null);
    } catch (requestError) {
      setError(requestError);
    }
  };
  const loadHistory = async () => {
    setError(null);
    try {
      const response = await api.get(
        `/api/events/${eventId}/automations/executions`
      );
      setHistory(response.data?.data || null);
    } catch (requestError) {
      setError(requestError);
    }
  };
  useEffect(() => {
    if (entitlementStatus === "ready" && allowed) void loadRules();
  }, [entitlementStatus, allowed, eventId]);
  useEffect(() => {
    if (tab === "history" && entitlementStatus === "ready" && allowed)
      void loadHistory();
  }, [tab, entitlementStatus, allowed, eventId]);
  const saveRule = async (draft) => {
    setSaving(true);
    try {
      const steps = draft.steps || draft.actions || [];
      const actions = steps
        .filter((step) => step.type !== "DELAY")
        .map((action, index) => ({
          ...action,
          id: action.id || `action-${index}`,
        }));
      const payload = {
        name: draft.name.trim(),
        triggerType: draft.triggerType,
        triggerConfig: draft.triggerConfig || {},
        conditionTree: draft.conditionTree,
        conditions: draft.conditionTree?.children || draft.conditions || [],
        actionType: actions[0]?.type,
        actionConfig:
          actions.length === 1 ? actions[0]?.config || {} : { actions },
        actions,
        steps,
      };
      if (draft.id)
        await api.patch(`/api/events/${eventId}/automations/${draft.id}`, {
          ...payload,
          enabled: draft.enabled !== false,
        });
      else {
        const created = await api.post(
          `/api/events/${eventId}/automations`,
          payload
        );
        await api.patch(
          `/api/events/${eventId}/automations/${created.data.data.id}`,
          { enabled: draft.enabled !== false }
        );
      }
      setEditor(null);
      await loadRules();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSaving(false);
    }
  };
  const rules = data?.rules || [];
  const activeCount = rules.filter((rule) => rule.enabled).length;
  if (entitlementStatus === "loading")
    return (
      <EventAutomationsShell eventId={eventId}>
        <div className="flex min-h-[60vh] items-center justify-center">
          <PageLoader text="Verificando acceso a automatizaciones..." />
        </div>
      </EventAutomationsShell>
    );
  if (entitlementStatus === "error")
    return (
      <EventAutomationsShell eventId={eventId}>
        <PageErrorBanner
          message="No pudimos verificar el acceso a Automations."
          onRetry={retry}
        />
      </EventAutomationsShell>
    );
  if (!allowed)
    return (
      <EventAutomationsShell eventId={eventId}>
        <div className="mx-auto w-full max-w-4xl">
          <UpgradeCard
            title="Automatizaciones"
            description="Automatizá tareas operativas del evento usando triggers y acciones controladas."
          />
        </div>
      </EventAutomationsShell>
    );
  const visibleHistory = (history?.items || []).filter((item) => {
    const matchesStatus =
      historyFilter === "all" ||
      (historyFilter === "success"
        ? item.status === "SUCCEEDED"
        : item.status !== "SUCCEEDED");
    const searchable = `${item.triggerType || ""} ${item.errorMessage || ""} ${
      item.status || ""
    }`.toLowerCase();
    return matchesStatus && searchable.includes(historyQuery.toLowerCase());
  });
  if (typeof tab === "string")
    return (
      <EventAutomationsShell eventId={eventId}>
        <div className="mx-auto max-w-[1320px] space-y-7">
          <header className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-text-primary">
                Automatizaciones
              </h1>
              <p className="mt-2 text-base text-text-secondary">
                Definí tareas que se ejecutan automáticamente cuando pasa algo
                en tu evento.
              </p>
            </div>
            <Button onClick={() => setEditor(emptyRule())}>
              <Plus size={18} /> Nueva automatización
            </Button>
          </header>

          <nav
            className="flex border-b border-border"
            aria-label="Automatizaciones"
          >
            <button
              onClick={() => setTab("rules")}
              className={`flex items-center gap-3 border-b-2 px-6 py-4 text-sm font-semibold transition ${
                tab === "rules"
                  ? "border-brand-primary bg-brand-primary/5 text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <Zap
                size={19}
                className={tab === "rules" ? "text-brand-primary" : ""}
              />{" "}
              Reglas{" "}
              <span className="rounded-full bg-background px-2 py-0.5 text-xs">
                {activeCount}
              </span>
            </button>
            <button
              onClick={() => setTab("history")}
              className={`flex items-center gap-3 border-b-2 px-6 py-4 text-sm font-semibold transition ${
                tab === "history"
                  ? "border-brand-primary bg-brand-primary/5 text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary"
              }`}
            >
              <History size={19} /> Historial
            </button>
          </nav>

          {error && (
            <PageErrorBanner
              message={
                error.response?.data?.error?.message ||
                "No pudimos completar la operación."
              }
              onRetry={tab === "history" ? loadHistory : loadRules}
            />
          )}

          {tab === "history" ? (
            <section>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1 rounded-lg border border-border bg-surface p-1">
                  <button
                    onClick={() => setHistoryFilter("all")}
                    className={`rounded-md px-4 py-2 text-sm font-medium ${
                      historyFilter === "all"
                        ? "bg-brand-primary/15 text-brand-primary"
                        : "text-text-secondary"
                    }`}
                  >
                    Todas
                  </button>
                  <button
                    onClick={() => setHistoryFilter("success")}
                    className={`rounded-md px-4 py-2 text-sm font-medium ${
                      historyFilter === "success"
                        ? "bg-brand-primary/15 text-brand-primary"
                        : "text-text-secondary"
                    }`}
                  >
                    Correctas
                  </button>
                  <button
                    onClick={() => setHistoryFilter("error")}
                    className={`rounded-md px-4 py-2 text-sm font-medium ${
                      historyFilter === "error"
                        ? "bg-danger/10 text-danger"
                        : "text-text-secondary"
                    }`}
                  >
                    Con error
                  </button>
                </div>
                <div className="flex flex-wrap gap-3">
                  <div className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-text-secondary">
                    <CalendarDays size={16} /> Últimos 30 días
                  </div>
                  <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3">
                    <Search size={16} className="text-text-muted" />
                    <input
                      value={historyQuery}
                      onChange={(event) => setHistoryQuery(event.target.value)}
                      placeholder="Buscar regla..."
                      className="w-44 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-muted"
                    />
                  </label>
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-surface">
                {!visibleHistory.length ? (
                  <div className="flex min-h-56 items-center justify-center text-sm text-text-muted">
                    Todavía no hay ejecuciones para mostrar.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className="border-b border-border-subtle text-text-secondary">
                        <tr>
                          <th className="px-5 py-4 font-medium">
                            Fecha y hora
                          </th>
                          <th className="px-5 py-4 font-medium">Regla</th>
                          <th className="px-5 py-4 font-medium">Resultado</th>
                          <th className="px-5 py-4 font-medium">Resumen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleHistory.map((item) => {
                          const succeeded = item.status === "SUCCEEDED";
                          return (
                            <tr
                              key={item.id}
                              className="border-b border-border-subtle last:border-0"
                            >
                              <td className="px-5 py-4 text-text-secondary">
                                {item.scheduledFor
                                  ? new Date(item.scheduledFor).toLocaleString(
                                      "es-AR"
                                    )
                                  : "—"}
                              </td>
                              <td className="px-5 py-4 font-medium text-text-primary">
                                {triggerLabels[item.triggerType] ||
                                  item.triggerType}
                              </td>
                              <td className="px-5 py-4">
                                <span
                                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                                    succeeded
                                      ? "bg-success/15 text-success"
                                      : "bg-danger/10 text-danger"
                                  }`}
                                >
                                  {succeeded ? (
                                    <CheckCircle2 size={14} />
                                  ) : (
                                    <AlertCircle size={14} />
                                  )}
                                  {statusLabels[item.status] || item.status}
                                </span>
                              </td>
                              <td className="px-5 py-4 text-text-secondary">
                                {item.errorMessage ||
                                  "Ejecución completada correctamente"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          ) : !rules.length ? (
            <section className="py-8 text-center">
              <div className="mx-auto flex h-18 w-18 items-center justify-center rounded-full border border-brand-primary/30 bg-brand-primary/10 text-brand-primary">
                <Zap size={32} />
              </div>
              <h2 className="mt-6 text-2xl font-bold text-text-primary">
                Todavía no tenés reglas activas
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-base text-text-secondary">
                Automatizá tareas repetitivas y ahorrá tiempo en la gestión de
                tu evento.
              </p>
              <Button className="mt-6" onClick={() => setEditor(emptyRule())}>
                Crear regla
              </Button>
              <div className="mx-auto mt-10 max-w-5xl text-left">
                <div className="mb-4 flex items-center gap-4">
                  <h3 className="font-semibold text-text-primary">
                    Empezá con una plantilla
                  </h3>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="space-y-3">
                  {[
                    [
                      "Avisar al equipo ante un incidente",
                      "Cuando se reporte un incidente → Enviar una alerta al equipo",
                    ],
                    [
                      "Confirmar una inscripción",
                      "Cuando alguien se inscriba → Enviar un email de confirmación",
                    ],
                    [
                      "Notificar pago acreditado",
                      "Cuando se acredite un pago → Notificar al equipo",
                    ],
                  ].map(([title, description]) => (
                    <button
                      key={title}
                      onClick={() => setEditor({ ...emptyRule(), name: title })}
                      className="flex w-full items-center gap-4 rounded-xl border border-border bg-surface p-5 text-left transition hover:border-brand-primary/60 hover:bg-brand-primary/5"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-background text-brand-primary">
                        <Zap size={22} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-text-primary">
                          {title}
                        </strong>
                        <span className="mt-1 block text-sm text-text-secondary">
                          {description}
                        </span>
                      </span>
                      <span className="text-xl text-text-muted">›</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : (
            <section className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="divide-y divide-border-subtle">
                {rules.map((rule) => (
                  <article
                    key={rule.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            rule.enabled ? "bg-brand-primary" : "bg-text-muted"
                          }`}
                        />
                        <h2 className="font-semibold text-text-primary">
                          {rule.name}
                        </h2>
                      </div>
                      <p className="mt-2 text-sm text-text-secondary">
                        Cuando{" "}
                        {triggerLabels[rule.triggerType] || rule.triggerType} →{" "}
                        {(rule.actions || [{ type: rule.actionType }])
                          .map(
                            (action) => actionLabels[action.type] || action.type
                          )
                          .join(", ")}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={() => setEditor(rule)}
                    >
                      Editar
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          )}
          {editor && (
            <AdvancedAutomationBuilder
              initial={editor}
              metadata={data}
              scope="EVENT"
              onCancel={() => !saving && setEditor(null)}
              onSave={saveRule}
              saving={saving}
              vehicleAllowed={vehicleAllowed}
              advancedAllowed={advancedAllowed}
            />
          )}
        </div>
      </EventAutomationsShell>
    );
  return (
    <EventAutomationsShell eventId={eventId}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-primary">
              Evento · Operación controlada
            </p>
            <h1 className="mt-1 text-2xl font-bold text-text-primary">
              Automatizaciones
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">
              Reglas operativas por evento con condiciones tipadas, acciones
              ordenadas y ejecución segura.
            </p>
          </div>
          <Button onClick={() => setEditor(emptyRule())}>
            <Plus size={16} /> Nueva automatización
          </Button>
        </header>
        <div className="flex flex-wrap items-center gap-5 border-b border-border">
          <button
            className={`flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold ${
              tab === "rules"
                ? "border-brand-primary text-brand-primary"
                : "border-transparent text-text-muted"
            }`}
            onClick={() => setTab("rules")}
          >
            <Zap size={16} /> Reglas{" "}
            <span className="rounded-full bg-background px-2 py-0.5 text-[11px]">
              {activeCount} activas
            </span>
          </button>
          <button
            className={`flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold ${
              tab === "history"
                ? "border-brand-primary text-brand-primary"
                : "border-transparent text-text-muted"
            }`}
            onClick={() => setTab("history")}
          >
            <History size={16} /> Historial
          </button>
        </div>
        {error && (
          <PageErrorBanner
            message={
              error.response?.data?.error?.message ||
              "No pudimos completar la operación."
            }
            onRetry={tab === "history" ? loadHistory : loadRules}
          />
        )}
        {tab === "history" ? (
          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="font-semibold text-text-primary">
                Historial de ejecuciones
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Las acciones y reintentos quedan registrados sin mostrar
                información técnica sensible.
              </p>
            </div>
            {!history?.items?.length ? (
              <div className="p-10 text-center text-sm text-text-muted">
                Todavía no hay ejecuciones.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="px-5 py-3">Trigger</th>
                      <th className="px-5 py-3">Estado</th>
                      <th className="px-5 py-3">Intentos</th>
                      <th className="px-5 py-3">Programada</th>
                      <th className="px-5 py-3">Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.items.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-border-subtle last:border-0"
                      >
                        <td className="px-5 py-3 text-text-primary">
                          {triggerLabels[item.triggerType] || item.triggerType}
                        </td>
                        <td className="px-5 py-3">
                          {statusLabels[item.status] || item.status}
                        </td>
                        <td className="px-5 py-3 text-text-secondary">
                          {item.attempt}
                        </td>
                        <td className="px-5 py-3 text-text-secondary">
                          {item.scheduledFor
                            ? new Date(item.scheduledFor).toLocaleString(
                                "es-AR"
                              )
                            : "—"}
                        </td>
                        <td className="max-w-xs truncate px-5 py-3 text-text-muted">
                          {item.errorMessage || "Sin errores"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            {!rules.length ? (
              <div className="p-12 text-center">
                <Zap className="mx-auto text-brand-primary" size={28} />
                <h2 className="mt-3 font-semibold text-text-primary">
                  Todavía no hay automatizaciones
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
                  Automatizá tareas repetitivas del evento usando triggers y
                  acciones controladas.
                </p>
                <Button className="mt-5" onClick={() => setEditor(emptyRule())}>
                  <Plus size={16} /> Crear automatización
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border-subtle">
                {rules.map((rule) => (
                  <article key={rule.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="font-semibold text-text-primary">
                          {rule.name}
                        </h2>
                        <p className="mt-1 text-sm text-text-secondary">
                          CUANDO ·{" "}
                          {triggerLabels[rule.triggerType] || rule.triggerType}
                        </p>
                        <p className="mt-2 text-xs text-text-muted">
                          SI ·{" "}
                          {rule.conditions?.length
                            ? rule.conditions
                                .map(
                                  (condition) =>
                                    `${
                                      condition.field
                                    } ${condition.operator.toLowerCase()}`
                                )
                                .join(" Y ")
                            : "Sin condiciones"}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          ENTONCES ·{" "}
                          {(rule.actions || [{ type: rule.actionType }])
                            .map(
                              (action) =>
                                actionLabels[action.type] || action.type
                            )
                            .join(" + ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            rule.enabled
                              ? "bg-success/10 text-success"
                              : "bg-background text-text-muted"
                          }`}
                        >
                          {rule.enabled ? "Activa" : "Desactivada"}
                        </span>
                        <Button
                          variant="secondary"
                          size="compact"
                          onClick={() => setEditor(rule)}
                        >
                          Editar
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-text-muted">
                      Última ejecución:{" "}
                      {rule.lastRunAt
                        ? new Date(rule.lastRunAt).toLocaleString("es-AR")
                        : "Sin ejecuciones"}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
        {editor && (
          <AdvancedAutomationBuilder
            initial={editor}
            metadata={data}
            scope="EVENT"
            onCancel={() => !saving && setEditor(null)}
            onSave={saveRule}
            saving={saving}
            vehicleAllowed={vehicleAllowed}
            advancedAllowed={advancedAllowed}
          />
        )}
      </div>
    </EventAutomationsShell>
  );
}
