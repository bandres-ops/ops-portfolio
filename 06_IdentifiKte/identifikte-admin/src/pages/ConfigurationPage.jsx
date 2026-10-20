import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  ImageUp,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Monitor,
  Palette,
  ScanLine,
  ShieldCheck,
  Ticket,
  Upload,
  UsersRound,
  Webhook,
} from "lucide-react";
import { Sidebar } from "../components/layout/Sidebar";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { PageLoader } from "../components/ui/PageLoader";
import api from "../services/api";
import { API_BASE_URL } from "../services/apiBaseUrl";
import { FEATURE_CODES } from "../services/featureEntitlementService";
import { useFeatureEntitlement } from "../hooks/useFeatureEntitlement";
import { validateFile } from "../utils/fileValidation";
import { getErrorMessage } from "../utils/errorHandler";
import { useToast } from "../context/ToastContext";
import EmergencyControlsSection from "../components/settings/EmergencyControlsSection";
import UpgradeCard from "../components/entitlements/UpgradeCard";
import PageErrorBanner from "../components/PageErrorBanner";
import EventTicketTypesEditor from "../components/events/EventTicketTypesEditor";
import { PRICE_MODES } from "../utils/ticketPricing";

const TABS = [
  ["general", "General", ShieldCheck],
  ["tickets", "Entradas y precios", Ticket],
  ["billing", "Cobros", CreditCard],
  ["communication", "Comunicación", Mail],
  ["identity", "Experiencia pública", Monitor],
  ["integrations", "Integraciones", Link2],
];

function SettingsHeader({ eventId }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-text-primary">Configuración</h1>
        <p className="mt-1 text-lg text-text-secondary">Administrá la configuración y los accesos de este evento.</p>
      </div>
      <button
        type="button"
        onClick={() => window.open(`/event/${eventId}`, "_blank", "noopener,noreferrer")}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"
      >
        <ExternalLink size={16} />Ver evento
      </button>
    </header>
  );
}

function SettingsNav({ activeTab, onTabChange }) {
  return (
    <nav aria-label="Secciones de configuración" className="h-fit rounded-xl border border-border bg-surface/60 p-2">
      {TABS.map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          aria-current={activeTab === id ? "page" : undefined}
          onClick={() => onTabChange(id)}
          className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-4 text-left text-base font-medium ${activeTab === id ? "bg-brand-primary/15 text-brand-primary shadow-[inset_3px_0_0_0_var(--color-brand-primary)]" : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"}`}
        >
          <Icon size={19} aria-hidden="true" />
          <span className="flex-1">{label}</span>
          {id === "integrations" && <span className="rounded-full border border-warning/60 px-2 py-0.5 text-[10px] text-warning">Enterprise</span>}
        </button>
      ))}
    </nav>
  );
}
const empty = {
  payment_methods: {
    mercado_pago: { enabled: false, access_token: "", access_token_configured: false, public_key: "" },
    manual: { enabled: false, alias: "", cbu: "", owner: "", instructions: "" },
  },
  sender_name: "",
  email_sender: "",
  custom_email_message: "",
  whatsapp_enabled: false,
  logo_url: "",
  branding: {
    theme: { primary: "#00E887", secondary: "#00BEFF", accent: "#7C3AED" },
  },
};

function Card({ children, className = "" }) {
  return (
    <section
      className={`overflow-hidden rounded-xl border border-border bg-surface/75 ${className}`}
    >
      {children}
    </section>
  );
}
function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label}: ${checked ? "Activo" : "Desactivado"}`}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 shrink-0 items-center gap-3 rounded-lg whitespace-nowrap text-sm font-medium text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span
        aria-hidden="true"
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
          checked
            ? "border-brand-primary bg-brand-primary"
            : "border-border-strong bg-input-background"
        }`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
      <span>{checked ? "Activo" : "Desactivado"}</span>
    </button>
  );
}
function Row({ icon: Icon, title, description, onClick, action }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-4 px-5 py-5 text-left hover:bg-surface-hover/55 md:px-6"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-text-secondary group-hover:text-brand-primary">
        <Icon size={21} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text-primary">{title}</span>
        <span className="mt-1 block text-sm leading-5 text-text-secondary">
          {description}
        </span>
      </span>
      {action || <ChevronRight className="text-text-muted" size={20} />}
    </button>
  );
}

export default function ConfigurationPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [tab, setTab] = useState(() => {
    const requestedTab = new URLSearchParams(location.search).get("tab");
    return TABS.some(([id]) => id === requestedTab) ? requestedTab : "general";
  });
  const [event, setEvent] = useState(null);
  const [settings, setSettings] = useState(empty);
  const [ticketTypes, setTicketTypes] = useState([]);
  const [pricingFeePercent, setPricingFeePercent] = useState(null);
  const [pricingTariffCatalog, setPricingTariffCatalog] = useState(null);
  const ticketConfigBaseline = useRef(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get("tab");
    if (TABS.some(([id]) => id === requestedTab)) setTab(requestedTab);
  }, [location.search]);
  const {
    status: integrationStatus,
    allowed: integrationsAllowed,
    retry: retryIntegrations,
  } = useFeatureEntitlement(eventId, FEATURE_CODES.CUSTOM_INTEGRATIONS);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const r = await api.get(`/api/events/${eventId}/settings`);
        if (!live) return;
        const saved = r.data.data.event.settings || {};
        setEvent(r.data.data.event);
        const loadedTickets = Array.isArray(saved.ticket_types) && saved.ticket_types.length ? saved.ticket_types : [{ id: 'ticket-legacy', name: 'General', description: '', quantity: String(saved.capacity || ''), price: String(saved.price || 0), pricing_mode: saved.ticket_pricing_mode || PRICE_MODES.BASE_PLUS_PLATFORM_FEE, active: true }];
        setTicketTypes(loadedTickets);
        ticketConfigBaseline.current = { ticketTypes: loadedTickets, capacity: saved.capacity || '' };
        setSettings((v) => ({
          ...v,
          ...saved,
          payment_methods: {
            ...v.payment_methods,
            ...(saved.payment_methods || {}),
            mercado_pago: {
              ...v.payment_methods.mercado_pago,
              ...(saved.payment_methods?.mercado_pago || {}),
            },
            manual: {
              ...v.payment_methods.manual,
              ...(saved.payment_methods?.manual || {}),
            },
          },
          branding: {
            ...v.branding,
            ...(saved.branding || {}),
            theme: { ...v.branding.theme, ...(saved.branding?.theme || {}) },
          },
        }));
      } catch {
        toast.error("No pudimos cargar la configuración del evento.");
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [eventId, toast]);
  useEffect(() => {
    let live = true;
    api.get('/api/billing/pricing-context').then(({ data }) => {
      if (!live) return;
      setPricingFeePercent(data?.data?.feePercent ?? null);
      setPricingTariffCatalog(data?.data?.tariffCatalog || null);
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  const save = async (partial = {}) => {
    const next = { ...settings, ...partial };
    try {
      setSaving(true);
      const response = await api.patch(`/api/events/${eventId}/settings`, { settings: partial });
      const saved = response.data?.data?.settings || {};
      const configured = saved.payment_methods?.mercado_pago?.access_token_configured
        ?? next.payment_methods.mercado_pago.access_token_configured;
      setSettings({
        ...next,
        ...saved,
        payment_methods: {
          ...next.payment_methods,
          ...(saved.payment_methods || {}),
          mercado_pago: {
            ...next.payment_methods.mercado_pago,
            ...(saved.payment_methods?.mercado_pago || {}),
            access_token: "",
            access_token_configured: configured,
          },
        },
      });
      toast.success("Cambios guardados correctamente.");
      return true;
    } catch {
      toast.error("No pudimos guardar los cambios.");
      return false;
    } finally {
      setSaving(false);
    }
  };
  const updatePayment = (method, patch) =>
    setSettings((v) => ({
      ...v,
      payment_methods: {
        ...v.payment_methods,
        [method]: { ...v.payment_methods[method], ...patch },
      },
    }));
  const saveTicketTypes = async () => {
    const active = ticketTypes.filter((ticket) => ticket.active !== false);
    if (!active.length || active.some((ticket) => !ticket.name?.trim() || !Number.isInteger(Number(ticket.quantity)) || Number(ticket.quantity) < 0 || !Number.isFinite(Number(ticket.price)) || Number(ticket.price) < 0)) {
      toast.error('Completá al menos una entrada activa con nombre, cantidad y precio válidos.');
      return;
    }
    const capacity = Number(settings.capacity || 0);
    if (ticketTypes.reduce((sum, ticket) => sum + Number(ticket.quantity || 0), 0) > capacity) {
      toast.error('La suma de cupos por entrada supera la capacidad total del evento.');
      return;
    }
    const didSave = await save({ ticket_types: ticketTypes, price: Number(active[0].price), ticket_pricing_mode: active[0].pricing_mode, capacity });
    if (didSave) ticketConfigBaseline.current = { ticketTypes, capacity: String(capacity) };
  };
  const cancelTicketChanges = () => {
    if (!ticketConfigBaseline.current) return;
    setTicketTypes(ticketConfigBaseline.current.ticketTypes);
    setSettings((current) => ({ ...current, capacity: ticketConfigBaseline.current.capacity }));
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = validateFile(file, {
      maxSizeMB: 2,
      allowedMimeTypes: ["image/*"],
    });
    if (!result.isValid) return toast.error(result.error);
    try {
      setUploading(true);
      const body = new FormData();
      body.append("file", file);
      const r = await api.post(
        `/api/events/${eventId}/settings/upload-logo`,
        body
      );
      const next = { ...settings, logo_url: r.data.data.url };
      await api.patch(`/api/events/${eventId}/settings`, { settings: { logo_url: next.logo_url } });
      setSettings(next);
      toast.success("Logo actualizado.");
    } catch (error) {
      toast.error(getErrorMessage(error, "No pudimos subir el logo."));
    } finally {
      setUploading(false);
    }
  };
  const logo = useMemo(
    () =>
      settings.logo_url?.startsWith("/")
        ? `${API_BASE_URL}${settings.logo_url}`
        : settings.logo_url,
    [settings.logo_url]
  );
  if (loading)
    return (
      <div className="flex h-screen bg-background">
        <Sidebar eventId={eventId} />
        <main className="flex flex-1 items-center justify-center">
          <PageLoader text="Cargando configuración..." />
        </main>
      </div>
    );
  if (tab === "billing")
    return (
      <BillingPage
        eventId={eventId}
        event={event}
        settings={settings}
        updatePayment={updatePayment}
        saving={saving}
        onSave={save}
        onTabChange={setTab}
      />
    );
  if (tab === "communication")
    return (
      <CommunicationPage
        eventId={eventId}
        event={event}
        settings={settings}
        setSettings={setSettings}
        saving={saving}
        onSave={save}
        onTabChange={setTab}
      />
    );
  if (tab === "identity")
    return (
      <IdentityPage
        eventId={eventId}
        event={event}
        settings={settings}
        setSettings={setSettings}
        logo={logo}
        uploading={uploading}
        onUpload={upload}
        saving={saving}
        onSave={save}
        onTabChange={setTab}
      />
    );
  if (tab === "integrations")
    return (
      <IntegrationsPage
        eventId={eventId}
        status={integrationStatus}
        allowed={integrationsAllowed}
        retry={retryIntegrations}
        toast={toast}
        onTabChange={setTab}
      />
    );
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="w-full px-6 py-7 md:px-9">
          <SettingsHeader eventId={eventId} />
          <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
            <SettingsNav activeTab="general" onTabChange={setTab} />
            <div className="min-w-0">
              {tab === "general" && (
                <Card className="p-7 md:p-8">
                  <div className="space-y-7">
                    <div>
                      <h2 className="text-3xl font-bold text-text-primary">
                        General
                      </h2>
                      <p className="mt-1 text-base text-text-secondary">
                        Configuraciones principales del evento.
                      </p>
                      <h3 className="mt-8 text-xl font-bold text-text-primary">
                        Estado del evento
                      </h3>
                      <Card className="mt-3">
                        <Row
                          icon={Activity}
                          title="Estado del evento"
                          description="Controlá la disponibilidad y visibilidad del evento."
                          onClick={() =>
                            toast.info(
                              "El estado se administra desde el panel principal."
                            )
                          }
                          action={
                            <span className="inline-flex items-center gap-3">
                              <span className="rounded-full border border-brand-primary/50 bg-brand-primary/10 px-5 py-2 text-sm font-bold text-brand-primary">
                                ● Activo
                              </span>
                              <span className="hidden border-l border-border-subtle pl-5 text-sm font-semibold text-brand-primary md:inline">
                                Gestionar estado
                              </span>
                              <ChevronRight
                                className="text-text-muted"
                                size={20}
                              />
                            </span>
                          }
                        />
                      </Card>
                    </div>
                    <Card className="divide-y divide-border-subtle">
                      <div className="px-6 py-5">
                        <h3 className="text-xl font-bold text-text-primary">
                          Acceso y acreditación
                        </h3>
                        <p className="mt-1 text-sm text-text-secondary">
                          Configurá cómo se acredita y se controla el ingreso al
                          evento.
                        </p>
                      </div>
                      <Row
                        icon={ScanLine}
                        title="Scanner"
                        description="Configurá la app de escaneo, dispositivos y modos de validación."
                        onClick={() => navigate(`/event/${eventId}/scanner`)}
                      />
                      <Row
                        icon={ClipboardCheck}
                        title="Control de acceso"
                        description="Definí puntos de ingreso, reglas y acreditaciones válidas."
                        onClick={() => navigate(`/event/${eventId}/operations`)}
                      />
                    </Card>
                    <Card>
                      <div className="px-6 py-5">
                        <h3 className="text-xl font-bold text-text-primary">
                          Equipo y permisos
                        </h3>
                        <p className="mt-1 text-sm text-text-secondary">
                          Administrá el equipo de trabajo y sus niveles de
                          acceso.
                        </p>
                      </div>
                      <div className="border-t border-border-subtle">
                        <Row
                          icon={UsersRound}
                          title="Gestionar staff"
                          description="Invitá miembros, asigná roles y permisos."
                          onClick={() => navigate(`/event/${eventId}/staff`)}
                        />
                      </div>
                    </Card>
                    <EmergencyControlsSection
                      eventId={eventId}
                      title="Acciones de emergencia"
                      description="Pausá funciones del evento cuando sea necesario."
                      collapsed
                    />
                  </div>
                </Card>
              )}
              {tab === "tickets" && (
                <div className="space-y-5">
                  <SettingsNav activeTab="tickets" onTabChange={setTab} />
                  <Card className="p-5 md:p-7">
                    {loading ? <PageLoader text="Cargando entradas…" /> : <>
                      <EventTicketTypesEditor
                        tickets={ticketTypes}
                        onChange={setTicketTypes}
                        eventCapacity={settings.capacity || ''}
                        onEventCapacityChange={(value) => setSettings((current) => ({ ...current, capacity: value }))}
                        feePercent={pricingFeePercent}
                        tariffCatalog={pricingTariffCatalog}
                        currency={event?.organization?.currency || 'ARS'}
                      />
                      <div className="mt-5 flex justify-end border-t border-border-subtle pt-4">
                        <Button type="button" variant="secondary" onClick={cancelTicketChanges} disabled={saving} className="mr-3">Cancelar cambios</Button>
                        <Button type="button" onClick={saveTicketTypes} disabled={saving} isLoading={saving}>Guardar entradas y precios</Button>
                      </div>
                    </>}
                  </Card>
                </div>
              )}
              {tab === "billing" && (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
                  <Card>
                    <div className="px-6 py-6">
                      <h2 className="text-2xl font-bold text-text-primary">
                        Cobros
                      </h2>
                      <p className="mt-1 text-sm text-text-secondary">
                        Definí cómo reciben y validan pagos tus asistentes.
                      </p>
                    </div>
                    <div className="mx-6 rounded-xl border border-border-subtle bg-background/40 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex gap-4">
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1475DE]/20 text-[#7DB5FF]">
                            <CircleDollarSign size={29} />
                          </span>
                          <div>
                            <h3 className="text-lg font-bold text-text-primary">
                              Mercado Pago
                            </h3>
                            <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">
                              Permite que tus asistentes paguen sus entradas de
                              forma online a través de Mercado Pago.
                            </p>
                          </div>
                        </div>
                        <Toggle
                          label="Mercado Pago"
                          checked={
                            settings.payment_methods.mercado_pago.enabled
                          }
                          onChange={(enabled) =>
                            updatePayment("mercado_pago", { enabled })
                          }
                        />
                      </div>
                      {settings.payment_methods.mercado_pago.enabled && (
                        <div className="mt-5 border-t border-border-subtle pt-5 text-sm text-text-secondary">
                          La cuenta se conecta de forma segura con Mercado Pago desde{' '}
                          <a href="/settings/billing" className="font-semibold text-brand-primary hover:underline">Configuración → Cobros</a>.
                        </div>
                      )}
                      <p className="mt-5 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 text-sm text-text-secondary">
                        <ShieldCheck size={18} />
                        Conectá tu cuenta de Mercado Pago para recibir pagos
                        online de manera segura.
                      </p>
                    </div>
                    <div className="mx-6 my-6 rounded-xl border border-border-subtle bg-background/40 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex gap-4">
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-elevated text-text-secondary">
                            <CreditCard size={27} />
                          </span>
                          <div>
                            <h3 className="text-lg font-bold text-text-primary">
                              Cobro manual (híbrido)
                            </h3>
                            <p className="mt-1 text-sm leading-6 text-text-secondary">
                              Permite pagos por transferencia u otros medios que
                              luego validás de forma manual.
                            </p>
                          </div>
                        </div>
                        <Toggle
                          label="Cobro manual"
                          checked={settings.payment_methods.manual.enabled}
                          onChange={(enabled) =>
                            updatePayment("manual", { enabled })
                          }
                        />
                      </div>
                      {settings.payment_methods.manual.enabled && (
                        <div className="mt-6 grid gap-5 border-t border-border-subtle pt-5">
                          <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
                            Alias bancario
                            <Input
                              value={settings.payment_methods.manual.alias}
                              onChange={(e) =>
                                updatePayment("manual", {
                                  alias: e.target.value,
                                })
                              }
                            />
                          </label>
                          <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
                            CBU / CVU
                            <Input
                              value={settings.payment_methods.manual.cbu}
                              onChange={(e) =>
                                updatePayment("manual", { cbu: e.target.value })
                              }
                            />
                          </label>
                          <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
                            Titular de la cuenta
                            <Input
                              value={settings.payment_methods.manual.owner}
                              onChange={(e) =>
                                updatePayment("manual", {
                                  owner: e.target.value,
                                })
                              }
                            />
                          </label>
                          <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)]">
                            Instrucciones
                            <textarea
                              value={
                                settings.payment_methods.manual.instructions
                              }
                              onChange={(e) =>
                                updatePayment("manual", {
                                  instructions: e.target.value,
                                })
                              }
                              className="min-h-24 rounded-lg border border-border bg-input-background px-4 py-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                  <aside>
                    <Card>
                      <div className="p-6">
                        <h2 className="text-xl font-bold text-text-primary">
                          Estado de cobro
                        </h2>
                        <div className="mt-6 space-y-5">
                          <div className="flex items-center gap-3">
                            <CircleDollarSign className="text-[#7DB5FF]" />
                            <div>
                              <p className="font-semibold text-text-primary">
                                Mercado Pago
                              </p>
                              <p
                                className={`mt-1 text-sm ${
                                  settings.payment_methods.mercado_pago.enabled
                                    ? "text-success"
                                    : "text-danger"
                                }`}
                              >
                                {settings.payment_methods.mercado_pago.enabled
                                  ? "Activo"
                                  : "No conectado"}
                              </p>
                            </div>
                          </div>
                          <div className="border-t border-border-subtle pt-5">
                            <p className="font-semibold text-text-primary">
                              Cobro manual
                            </p>
                            <p
                              className={`mt-1 text-sm ${
                                settings.payment_methods.manual.enabled
                                  ? "text-success"
                                  : "text-text-muted"
                              }`}
                            >
                              {settings.payment_methods.manual.enabled
                                ? "Activo"
                                : "Desactivado"}
                            </p>
                          </div>
                        </div>
                        <p className="mt-6 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm leading-5 text-warning">
                          Sólo Owner y Superadmin pueden modificar cobros.
                        </p>
                      </div>
                    </Card>
                  </aside>
                  <div className="xl:col-span-2 flex justify-end">
                    <Button
                      isLoading={saving}
                      onClick={() =>
                        save({ payment_methods: settings.payment_methods })
                      }
                    >
                      Guardar cambios
                    </Button>
                  </div>
                </div>
              )}
              {tab === "communication" && (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_27rem]">
                  <Card>
                    <div className="space-y-7 p-6">
                      <div>
                        <label className="mb-2 block text-sm font-semibold text-text-primary">
                          Nombre del remitente
                        </label>
                        <Input
                          value={settings.sender_name}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              sender_name: e.target.value,
                            })
                          }
                          placeholder={event?.name || "Nombre del evento"}
                        />
                        <p className="mt-2 text-xs text-text-muted">
                          Es el nombre que verán los destinatarios en sus
                          correos.
                        </p>
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-semibold text-text-primary">
                          Correo de respuesta
                        </label>
                        <Input
                          type="email"
                          value={settings.email_sender}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              email_sender: e.target.value,
                            })
                          }
                          placeholder="hola@tu-evento.com"
                        />
                        <p className="mt-2 text-xs text-text-muted">
                          Las respuestas a los correos del evento se enviarán a
                          esta dirección.
                        </p>
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-semibold text-text-primary">
                          Mensaje personalizado del evento
                        </label>
                        <textarea
                          maxLength={500}
                          value={settings.custom_email_message}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              custom_email_message: e.target.value,
                            })
                          }
                          placeholder="¡Nos vemos en el evento!"
                          className="min-h-32 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary"
                        />
                        <p className="mt-2 text-right text-xs text-text-muted">
                          {settings.custom_email_message.length}/500
                        </p>
                      </div>
                      <div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/50 p-5 text-text-muted">
                        <Lock size={20} />
                        <span>
                          <strong className="text-text-secondary">
                            Notificaciones por WhatsApp
                          </strong>{" "}
                          · Próximamente
                          <br />
                          <span className="text-sm">
                            Recibí notificaciones de nuevos registros en tu
                            WhatsApp.
                          </span>
                        </span>
                      </div>
                    </div>
                  </Card>
                  <Card>
                    <div className="p-6">
                      <div className="flex items-center gap-3">
                        <Mail className="text-text-secondary" />
                        <div>
                          <h2 className="text-xl font-bold text-text-primary">
                            Vista previa del correo
                          </h2>
                          <p className="mt-1 text-sm text-text-secondary">
                            Así se verá el correo de confirmación.
                          </p>
                        </div>
                      </div>
                      <article className="mt-6 overflow-hidden rounded-lg border border-border-subtle bg-background">
                        <div className="border-b border-border-subtle px-5 py-4 text-sm leading-7 text-text-secondary">
                          <p>
                            De:{" "}
                            <strong className="ml-3 text-text-primary">
                              {settings.sender_name || event?.name}
                            </strong>
                          </p>
                          <p>
                            Para:{" "}
                            <span className="ml-2">asistente@ejemplo.com</span>
                          </p>
                          <p>
                            Asunto:{" "}
                            <strong className="ml-2 text-text-primary">
                              Tu registro ha sido confirmado
                            </strong>
                          </p>
                        </div>
                        <div className="p-7">
                          <h3 className="text-2xl font-bold text-text-primary">
                            {event?.name}
                          </h3>
                          <hr className="my-5 border-border-subtle" />
                          <h4 className="text-lg font-bold text-text-primary">
                            ¡Tu registro está confirmado!
                          </h4>
                          <p className="mt-3 text-sm leading-6 text-text-secondary">
                            Gracias por ser parte. Te esperamos para vivir
                            juntos una gran experiencia.
                          </p>
                          {settings.custom_email_message && (
                            <p className="mt-5 rounded-lg border border-border bg-surface-elevated p-4 text-sm text-text-primary">
                              {settings.custom_email_message}
                            </p>
                          )}
                          <p className="mt-6 text-sm text-text-secondary">
                            Nos vemos pronto,
                            <br />
                            Equipo {event?.name}
                          </p>
                        </div>
                      </article>
                    </div>
                  </Card>
                  <div className="xl:col-span-2 flex justify-end">
                    <Button
                      isLoading={saving}
                      onClick={() =>
                        save({
                          sender_name: settings.sender_name,
                          email_sender: settings.email_sender,
                          custom_email_message: settings.custom_email_message,
                          whatsapp_enabled: settings.whatsapp_enabled,
                        })
                      }
                    >
                      Guardar cambios
                    </Button>
                  </div>
                </div>
              )}
              {tab === "identity" && (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_27rem]">
                  <Card>
                    <div className="p-6">
                      <h2 className="text-2xl font-bold text-text-primary">
                        Experiencia pública
                      </h2>
                      <p className="mt-1 text-sm text-text-secondary">
                        Personalizá cómo se ve tu evento para quienes se
                        inscriben.
                      </p>
                      <div className="mt-7 border-t border-border-subtle pt-7">
                        <h3 className="text-lg font-bold text-text-primary">
                          Logo del evento
                        </h3>
                        <p className="mt-1 text-sm text-text-secondary">
                          Subí el logo de tu evento o pegá una URL de imagen.
                        </p>
                        <input
                          id="event-logo"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={upload}
                        />
                        <label
                          htmlFor="event-logo"
                          className="mt-5 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-background/45 p-5 text-center hover:border-brand-primary"
                        >
                          <ImageUp className="text-text-muted" size={30} />
                          <span className="mt-3 text-sm font-semibold text-text-secondary">
                            Arrastrá una imagen acá
                          </span>
                          <span className="mt-1 text-xs text-text-muted">
                            PNG, JPG o SVG (máx. 2 MB)
                          </span>
                          <span className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-text-primary">
                            {uploading ? (
                              "Subiendo..."
                            ) : (
                              <>
                                <Upload size={15} />
                                Seleccionar archivo
                              </>
                            )}
                          </span>
                        </label>
                        <div className="my-6 flex items-center gap-3 text-xs text-text-muted">
                          <span className="h-px flex-1 bg-border-subtle" />O
                          <span className="h-px flex-1 bg-border-subtle" />
                        </div>
                        <div className="flex gap-3">
                          <Input
                            value={settings.logo_url}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                logo_url: e.target.value,
                              })
                            }
                            placeholder="https://tu-dominio.com/logo.png"
                          />
                          <Button
                            variant="secondary"
                            onClick={() =>
                              save({ logo_url: settings.logo_url })
                            }
                          >
                            Usar URL
                          </Button>
                        </div>
                      </div>
                      <div className="mt-7 border-t border-border-subtle pt-7">
                        <h3 className="text-lg font-bold text-text-primary">
                          Colores de marca
                        </h3>
                        <p className="mt-1 text-sm text-text-secondary">
                          Estos colores se aplicarán en la experiencia pública
                          de tu evento.
                        </p>
                        <div className="mt-5 space-y-4">
                          {[
                            ["primary", "Principal"],
                            ["secondary", "Secundario"],
                            ["accent", "Acento"],
                          ].map(([key, label]) => (
                            <label
                              key={key}
                              className="grid grid-cols-[auto_110px_minmax(0,1fr)] items-center gap-4 text-sm font-semibold text-text-primary"
                            >
                              <input
                                aria-label={`Color ${label}`}
                                type="color"
                                value={settings.branding.theme[key]}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    branding: {
                                      ...settings.branding,
                                      theme: {
                                        ...settings.branding.theme,
                                        [key]: e.target.value.toUpperCase(),
                                      },
                                    },
                                  })
                                }
                                className="h-11 w-11 cursor-pointer rounded-lg border border-border bg-transparent p-1"
                              />
                              <span>{label}</span>
                              <Input
                                value={settings.branding.theme[key]}
                                onChange={(e) =>
                                  setSettings({
                                    ...settings,
                                    branding: {
                                      ...settings.branding,
                                      theme: {
                                        ...settings.branding.theme,
                                        [key]: e.target.value,
                                      },
                                    },
                                  })
                                }
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </Card>
                  <Card>
                    <div className="p-6">
                      <h2 className="text-xl font-bold text-text-primary">
                        Vista previa pública
                      </h2>
                      <p className="mt-1 text-sm text-text-secondary">
                        Así se verá tu evento para quienes se inscriben.
                      </p>
                      <div className="mt-5 overflow-hidden rounded-xl border border-border bg-background">
                        <div
                          className="p-7"
                          style={{
                            borderTop: `4px solid ${settings.branding.theme.primary}`,
                          }}
                        >
                          {logo ? (
                            <img
                              src={logo}
                              alt="Logo del evento"
                              className="mb-6 h-12 max-w-full object-contain object-left"
                            />
                          ) : (
                            <div className="mb-6 flex h-12 items-center gap-3 text-text-muted">
                              <Palette />
                              Tu logo
                            </div>
                          )}
                          <h3 className="text-2xl font-bold text-text-primary">
                            {event?.name}
                          </h3>
                          <p className="mt-4 text-sm leading-6 text-text-secondary">
                            Completá tus datos para asegurar tu lugar en el
                            evento.
                          </p>
                          <Input
                            className="mt-5"
                            placeholder="Tu correo electrónico"
                          />
                          <button
                            type="button"
                            className="mt-4 w-full rounded-lg px-4 py-3 text-sm font-bold"
                            style={{
                              backgroundColor: settings.branding.theme.primary,
                              color: "#07110d",
                            }}
                          >
                            Quiero inscribirme{" "}
                            <ArrowRight className="ml-1 inline" size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </Card>
                  <div className="xl:col-span-2 flex justify-end">
                    <Button
                      isLoading={saving}
                      onClick={() =>
                        save({
                          logo_url: settings.logo_url,
                          branding: settings.branding,
                        })
                      }
                    >
                      Guardar cambios
                    </Button>
                  </div>
                </div>
              )}
              {tab === "integrations" && (
                <Integrations
                  status={integrationStatus}
                  allowed={integrationsAllowed}
                  retry={retryIntegrations}
                  toast={toast}
                />
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/* function IdentityPage({ eventId, event, settings, setSettings, logo, uploading, onUpload, saving, onSave, onTabChange }) {
  const theme = settings.branding.theme;
  const updateColor = (key, value) => setSettings({ ...settings, branding: { ...settings.branding, theme: { ...theme, [key]: value.toUpperCase() } } });
  return <div className="flex h-screen overflow-hidden bg-background page-transition-enter"><Sidebar eventId={eventId} /><main className="flex min-w-0 flex-1 flex-col overflow-hidden"><div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar"><div className="w-full px-6 py-7 md:px-9"><header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-text-secondary">Configuración del evento</p><h1 className="mt-1 text-4xl font-bold tracking-tight text-text-primary">Experiencia pública</h1><p className="mt-2 text-lg text-text-secondary">Personalizá cómo se ve tu evento para quienes se inscriben.</p></div><button type="button" onClick={() => window.open(`/event/${eventId}`, '_blank', 'noopener,noreferrer')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"><ExternalLink size={16} />Ver evento</button></header><div className="mt-8 grid gap-8 xl:grid-cols-[220px_minmax(0,1fr)_minmax(440px,0.9fr)]"><nav aria-label="Secciones de configuración" className="h-fit space-y-1 xl:border-r xl:border-border-subtle xl:pr-5">{TABS.map(([id, label, Icon]) => <button type="button" key={id} onClick={() => onTabChange(id)} className={`flex min-h-13 w-full items-center gap-3 rounded-lg px-4 text-left text-sm font-semibold ${id === 'identity' ? 'bg-brand-primary/10 text-brand-primary shadow-[inset_3px_0_0_0_var(--color-brand-primary)]' : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}`}><Icon size={19} /><span className="flex-1">{label}</span>{id === 'integrations' && <span className="text-[10px] text-text-muted">Enterprise</span>}</button>)}</nav><section className="min-w-0"><p className="text-xs font-semibold tracking-[0.14em] text-text-muted">EVENT SETTINGS</p><h2 className="mt-1 text-3xl font-bold text-text-primary">Experiencia pública</h2><p className="mt-1 text-lg text-text-secondary">Personalizá cómo se ve tu evento para quienes se inscriben.</p><div className="mt-7 border-t border-border-subtle pt-7"><h3 className="text-lg font-bold text-text-primary">Logo del evento</h3><p className="mt-1 text-sm text-text-secondary">Subí el logo de tu evento o pegá una URL de imagen.</p><input id="event-logo-public" type="file" accept="image/*" className="hidden" onChange={onUpload} /><label htmlFor="event-logo-public" className="mt-5 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/30 p-5 text-center hover:border-brand-primary"><ImageUp className="text-text-muted" size={30} /><span className="mt-3 text-sm font-semibold text-text-secondary">Arrastrá una imagen acá</span><span className="mt-1 text-xs text-text-muted">PNG, JPG o SVG (máx. 2 MB)</span><span className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-text-primary">{uploading ? 'Subiendo...' : <><Upload size={15} />Seleccionar archivo</>}</span></label><div className="my-6 flex items-center gap-3 text-xs text-text-muted"><span className="h-px flex-1 bg-border-subtle" />O<span className="h-px flex-1 bg-border-subtle" /></div><div className="flex gap-3"><Input value={settings.logo_url} onChange={(e) => setSettings({ ...settings, logo_url: e.target.value })} placeholder="https://tu-dominio.com/logo.png" /><Button variant="secondary" onClick={() => onSave({ logo_url: settings.logo_url })}>Usar URL</Button></div></div><div className="mt-7 border-t border-border-subtle pt-7"><h3 className="text-lg font-bold text-text-primary">Colores de marca</h3><p className="mt-1 text-sm text-text-secondary">Estos colores se aplicarán en la experiencia pública de tu evento.</p><div className="mt-5 space-y-4">{[['primary', 'Principal'], ['secondary', 'Secundario'], ['accent', 'Acento']].map(([key, label]) => <label key={key} className="grid grid-cols-[48px_100px_minmax(0,1fr)] items-center gap-4 text-sm font-semibold text-text-primary"><input aria-label={`Color ${label}`} type="color" value={theme[key]} onChange={(e) => updateColor(key, e.target.value)} className="h-12 w-12 cursor-pointer rounded-lg border border-border bg-transparent p-1" /><span>{label}</span><Input value={theme[key]} onChange={(e) => updateColor(key, e.target.value)} /></label>)}</div></div></section><Card className="min-h-[620px] p-6"><h2 className="text-xl font-bold text-text-primary">Vista previa pública</h2><p className="mt-1 text-sm text-text-secondary">Así se verá tu evento para quienes se inscriben.</p><div className="mt-5 flex min-h-[540px] items-center justify-center overflow-hidden rounded-xl border border-border bg-[radial-gradient(circle_at_bottom,_rgba(28,52,76,.65),_transparent_55%),linear-gradient(145deg,#101719,#172326)] p-6"><article className="w-full max-w-[420px] rounded-xl border border-border bg-background/95 p-8 shadow-2xl" style={{ borderTop: `4px solid ${theme.primary}` }}>{logo ? <img src={logo} alt="Logo del evento" className="mb-7 h-14 max-w-full object-contain object-left" /> : <div className="mb-7 flex h-14 items-center gap-3 text-text-muted"><Palette />Logo del evento</div>}<h3 className="text-3xl font-bold leading-tight text-text-primary">{event?.name}</h3><div className="mt-4 space-y-2 text-sm text-text-secondary"><p>▣ Próximamente</p><p>⌖ Evento presencial</p></div><div className="mt-6 rounded-xl border border-border bg-surface/80 p-5"><h4 className="text-lg font-bold text-text-primary">Registrate para participar</h4><p className="mt-1 text-sm text-text-secondary">Completá tus datos para asegurar tu lugar.</p><Input className="mt-5" placeholder="Tu correo electrónico" /><button type="button" className="mt-4 w-full rounded-lg px-4 py-3 text-sm font-bold" style={{ backgroundColor: theme.primary, color: '#07110d' }}>Quiero inscribirme <ArrowRight className="ml-1 inline" size={16} /></button><p className="mt-5 text-center text-xs text-text-secondary">Nos vemos en un evento distinto.</p></div></article></div></Card></div></div><footer className="flex shrink-0 items-center justify-end gap-3 border-t border-border-subtle bg-background px-6 py-5 md:px-9"><Button variant="secondary" onClick={() => onTabChange('general')}>Cancelar</Button><Button isLoading={saving} onClick={() => onSave({ logo_url: settings.logo_url, branding: settings.branding })}>Guardar cambios</Button></footer></main></div>;
}
*/

function IdentityPage({
  eventId,
  event,
  settings,
  setSettings,
  logo,
  uploading,
  onUpload,
  saving,
  onSave,
  onTabChange,
}) {
  const theme = settings.branding.theme;
  const updateColor = (key, value) =>
    setSettings({
      ...settings,
      branding: {
        ...settings.branding,
        theme: { ...theme, [key]: value.toUpperCase() },
      },
    });

  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="w-full px-6 py-7 md:px-9">
            <SettingsHeader eventId={eventId} />

            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_minmax(330px,0.55fr)]">
              <SettingsNav activeTab="identity" onTabChange={onTabChange} />

              <Card className="min-w-0 p-6">
                <h2 className="text-3xl font-bold text-text-primary">
                  Experiencia pública
                </h2>
                <p className="mt-1 text-lg text-text-secondary">
                  Personalizá cómo se ve tu evento para quienes se inscriben.
                </p>

                <div className="mt-7 border-t border-border-subtle pt-7">
                  <h3 className="text-lg font-bold text-text-primary">
                    Logo del evento
                  </h3>
                  <p className="mt-1 text-sm text-text-secondary">
                    Subí el logo de tu evento o pegá una URL de imagen.
                  </p>
                  <input
                    id="event-logo-public"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={onUpload}
                  />
                  <label
                    htmlFor="event-logo-public"
                    className="mt-5 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/30 p-5 text-center hover:border-brand-primary"
                  >
                    <ImageUp className="text-text-muted" size={30} />
                    <span className="mt-3 text-sm font-semibold text-text-secondary">
                      Arrastrá una imagen acá
                    </span>
                    <span className="mt-1 text-xs text-text-muted">
                      PNG, JPG o SVG (máx. 2 MB)
                    </span>
                    <span className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-text-primary">
                      {uploading ? (
                        "Subiendo..."
                      ) : (
                        <>
                          <Upload size={15} />
                          Seleccionar archivo
                        </>
                      )}
                    </span>
                  </label>
                  <div className="my-6 flex items-center gap-3 text-xs text-text-muted">
                    <span className="h-px flex-1 bg-border-subtle" />O
                    <span className="h-px flex-1 bg-border-subtle" />
                  </div>
                  <div className="flex gap-3">
                    <Input
                      value={settings.logo_url}
                      onChange={(e) =>
                        setSettings({ ...settings, logo_url: e.target.value })
                      }
                      placeholder="https://tu-dominio.com/logo.png"
                    />
                    <Button
                      variant="secondary"
                      onClick={() => onSave({ logo_url: settings.logo_url })}
                    >
                      Usar URL
                    </Button>
                  </div>
                </div>

                <div className="mt-7 border-t border-border-subtle pt-7">
                  <h3 className="text-lg font-bold text-text-primary">
                    Colores de marca
                  </h3>
                  <p className="mt-1 text-sm text-text-secondary">
                    Estos colores se aplicarán en la experiencia pública de tu
                    evento.
                  </p>
                  <div className="mt-5 space-y-4">
                    {[
                      ["primary", "Principal"],
                      ["secondary", "Secundario"],
                      ["accent", "Acento"],
                    ].map(([key, label]) => (
                      <label
                        key={key}
                        className="grid grid-cols-[48px_100px_minmax(0,1fr)] items-center gap-4 text-sm font-semibold text-text-primary"
                      >
                        <input
                          aria-label={`Color ${label}`}
                          type="color"
                          value={theme[key]}
                          onChange={(e) => updateColor(key, e.target.value)}
                          className="h-12 w-12 cursor-pointer rounded-lg border border-border bg-transparent p-1"
                        />
                        <span>{label}</span>
                        <Input
                          value={theme[key]}
                          onChange={(e) => updateColor(key, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </Card>

              <Card className="min-h-[620px] p-6">
                <h2 className="text-xl font-bold text-text-primary">
                  Vista previa pública
                </h2>
                <p className="mt-1 text-sm text-text-secondary">
                  Así se verá tu evento para quienes se inscriben.
                </p>
                <div className="mt-5 flex min-h-[540px] items-center justify-center overflow-hidden rounded-xl border border-border bg-[radial-gradient(circle_at_bottom,_rgba(28,52,76,.65),_transparent_55%),linear-gradient(145deg,#101719,#172326)] p-6">
                  <article
                    className="w-full max-w-[420px] rounded-xl border border-border bg-background/95 p-8 shadow-2xl"
                    style={{ borderTop: `4px solid ${theme.primary}` }}
                  >
                    {logo ? (
                      <img
                        src={logo}
                        alt="Logo del evento"
                        className="mb-7 h-14 max-w-full object-contain object-left"
                      />
                    ) : (
                      <div className="mb-7 flex h-14 items-center gap-3 text-text-muted">
                        <Palette />
                        Logo del evento
                      </div>
                    )}
                    <h3 className="text-3xl font-bold leading-tight text-text-primary">
                      {event?.name}
                    </h3>
                    <div className="mt-4 space-y-2 text-sm text-text-secondary">
                      <p>▣ Próximamente</p>
                      <p>⌖ Evento presencial</p>
                    </div>
                    <div className="mt-6 rounded-xl border border-border bg-surface/80 p-5">
                      <h4 className="text-lg font-bold text-text-primary">
                        Registrate para participar
                      </h4>
                      <p className="mt-1 text-sm text-text-secondary">
                        Completá tus datos para asegurar tu lugar.
                      </p>
                      <Input
                        className="mt-5"
                        placeholder="Tu correo electrónico"
                      />
                      <button
                        type="button"
                        className="mt-4 w-full rounded-lg px-4 py-3 text-sm font-bold"
                        style={{
                          backgroundColor: theme.primary,
                          color: "#07110d",
                        }}
                      >
                        Quiero inscribirme{" "}
                        <ArrowRight className="ml-1 inline" size={16} />
                      </button>
                      <p className="mt-5 text-center text-xs text-text-secondary">
                        Nos vemos en un evento distinto.
                      </p>
                    </div>
                  </article>
                </div>
              </Card>
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-border-subtle bg-background px-6 py-5 md:px-9">
          <Button variant="secondary" onClick={() => onTabChange("general")}>
            Cancelar
          </Button>
          <Button
            isLoading={saving}
            onClick={() =>
              onSave({
                logo_url: settings.logo_url,
                branding: settings.branding,
              })
            }
          >
            Guardar cambios
          </Button>
        </footer>
      </main>
    </div>
  );
}

function BillingPage({
  eventId,
  settings,
  updatePayment,
  saving,
  onSave,
  onTabChange,
}) {
  const payment = settings.payment_methods;
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="w-full px-6 py-7 md:px-9">
            <SettingsHeader eventId={eventId} />
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_330px]">
              <SettingsNav activeTab="billing" onTabChange={onTabChange} />
              <Card>
                <div className="p-6">
                  <h2 className="text-3xl font-bold text-text-primary">
                    Cobros
                  </h2>
                  <p className="mt-1 text-base text-text-secondary">
                    Definí cómo reciben y validan pagos tus asistentes.
                  </p>
                </div>
                <div className="mx-5 rounded-xl border border-border-subtle bg-background/30 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="flex gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#1475DE]/20 text-[#7DB5FF]">
                        <CircleDollarSign size={29} />
                      </span>
                      <div>
                        <h3 className="text-xl font-bold text-text-primary">
                          Mercado Pago
                        </h3>
                        <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">
                          Permite que tus asistentes paguen sus entradas de
                          forma online a través de Mercado Pago.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      label="Mercado Pago"
                      checked={payment.mercado_pago.enabled}
                      onChange={(enabled) =>
                        updatePayment("mercado_pago", { enabled })
                      }
                    />
                  </div>
                  {payment.mercado_pago.enabled && (
                    <div className="mt-5 border-t border-border-subtle pt-5 text-sm text-text-secondary">
                      Conectá la cuenta de forma segura desde{' '}
                      <a href="/settings/billing" className="font-semibold text-brand-primary hover:underline">Configuración → Cobros</a>.
                    </div>
                  )}
                  <p className="mt-5 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated/70 px-4 py-3 text-sm text-text-secondary">
                    <ShieldCheck size={18} />
                    Conectá tu cuenta de Mercado Pago para recibir pagos online
                    de manera segura.
                  </p>
                </div>
                <div className="m-5 rounded-xl border border-border-subtle bg-background/30 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="flex gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-elevated text-text-secondary">
                        <CreditCard size={27} />
                      </span>
                      <div>
                        <h3 className="text-xl font-bold text-text-primary">
                          Cobro manual (híbrido)
                        </h3>
                        <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">
                          Permite que tus asistentes realicen pagos por
                          transferencia u otros medios, que luego validás de
                          forma manual.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      label="Cobro manual"
                      checked={payment.manual.enabled}
                      onChange={(enabled) =>
                        updatePayment("manual", { enabled })
                      }
                    />
                  </div>
                  {payment.manual.enabled && (
                    <div className="mt-6 space-y-5 border-t border-border-subtle pt-5">
                      <BillingInput
                        label="Alias bancario"
                        help="Alias para transferencias (ej. mi-evento.mp)"
                        value={payment.manual.alias}
                        onChange={(e) =>
                          updatePayment("manual", { alias: e.target.value })
                        }
                      />
                      <BillingInput
                        label="CBU / CVU"
                        help="CBU o CVU de la cuenta donde recibirás los pagos."
                        value={payment.manual.cbu}
                        onChange={(e) =>
                          updatePayment("manual", { cbu: e.target.value })
                        }
                      />
                      <BillingInput
                        label="Titular de la cuenta"
                        help="Nombre y apellido o razón social del titular."
                        value={payment.manual.owner}
                        onChange={(e) =>
                          updatePayment("manual", { owner: e.target.value })
                        }
                      />
                      <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[165px_minmax(0,1fr)]">
                        <span>Instrucciones especiales</span>
                        <span>
                          <textarea
                            value={payment.manual.instructions}
                            onChange={(e) =>
                              updatePayment("manual", {
                                instructions: e.target.value,
                              })
                            }
                            className="min-h-24 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
                          />
                          <small className="mt-1 block text-xs font-normal text-text-muted">
                            Información adicional que verán tus asistentes al
                            momento de pagar.
                          </small>
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              </Card>
              <aside>
                <Card className="p-6">
                  <h2 className="text-2xl font-bold text-text-primary">
                    Estado de cobro
                  </h2>
                  <div className="mt-6 space-y-6">
                    <div className="flex items-center gap-4 rounded-xl bg-surface-hover/45 p-4">
                      <CircleDollarSign className="text-[#7DB5FF]" size={28} />
                      <div>
                        <p className="font-semibold text-text-primary">
                          Mercado Pago
                        </p>
                        <p
                          className={`mt-1 text-sm ${
                            payment.mercado_pago.enabled
                              ? "text-success"
                              : "text-danger"
                          }`}
                        >
                          ●{" "}
                          {payment.mercado_pago.enabled
                            ? "Activo"
                            : "No conectado"}
                        </p>
                        <button
                          type="button"
                          className="mt-2 text-sm font-semibold text-brand-primary hover:underline"
                        >
                          Conectar Mercado Pago →
                        </button>
                      </div>
                    </div>
                    <div className="border-t border-border-subtle pt-5">
                      <div className="flex items-center gap-3">
                        <CreditCard className="text-text-secondary" />
                        <div>
                          <p className="font-semibold text-text-primary">
                            Cobro manual
                          </p>
                          <p
                            className={`mt-1 text-sm ${
                              payment.manual.enabled
                                ? "text-success"
                                : "text-text-muted"
                            }`}
                          >
                            ●{" "}
                            {payment.manual.enabled ? "Activo" : "Desactivado"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="mt-6 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm leading-5 text-warning">
                    Sólo Owner y Superadmin pueden modificar cobros.
                  </p>
                </Card>
              </aside>
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-end border-t border-border-subtle bg-background px-6 py-5 md:px-9">
          <Button
            isLoading={saving}
            onClick={() => onSave({ payment_methods: payment })}
          >
            Guardar cambios
          </Button>
        </footer>
      </main>
    </div>
  );
}

function BillingInput({ label, help, value, onChange }) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[165px_minmax(0,1fr)] md:items-start">
      <span>{label}</span>
      <span>
        <Input value={value} onChange={onChange} />
        <small className="mt-1 block text-xs font-normal text-text-muted">
          {help}
        </small>
      </span>
    </label>
  );
}

function CommunicationPage({
  eventId,
  event,
  settings,
  setSettings,
  saving,
  onSave,
  onTabChange,
}) {
  const sender = settings.sender_name || event?.name || "Nombre del evento";
  const message = settings.custom_email_message || "¡Nos vemos en el evento!";
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="w-full px-6 py-7 md:px-9">
            <SettingsHeader eventId={eventId} />
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_minmax(330px,0.55fr)]">
              <SettingsNav activeTab="communication" onTabChange={onTabChange} />
              <Card className="p-6">
                <div className="mb-7">
                  <h2 className="text-3xl font-bold text-text-primary">Comunicación</h2>
                  <p className="mt-1 text-base text-text-secondary">Definí cómo se identifican los mensajes enviados desde este evento.</p>
                </div>
                <div className="space-y-8">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Nombre del remitente
                    </span>
                    <Input
                      value={settings.sender_name}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          sender_name: e.target.value,
                        })
                      }
                      placeholder={event?.name || "Nombre del evento"}
                    />
                    <span className="mt-2 block text-xs text-text-muted">
                      Es el nombre que verán los destinatarios en sus correos.
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Correo de respuesta
                    </span>
                    <Input
                      type="email"
                      value={settings.email_sender}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          email_sender: e.target.value,
                        })
                      }
                      placeholder="hola@tu-evento.com"
                    />
                    <span className="mt-2 block text-xs text-text-muted">
                      Las respuestas a los correos del evento se enviarán a esta
                      dirección.
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Mensaje personalizado del evento
                    </span>
                    <textarea
                      maxLength={500}
                      value={settings.custom_email_message}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          custom_email_message: e.target.value,
                        })
                      }
                      placeholder="¡Nos vemos en el evento!"
                      className="min-h-28 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary"
                    />
                    <span className="mt-2 flex justify-between gap-4 text-xs text-text-muted">
                      <span>
                        Este mensaje se incluirá en el correo electrónico de
                        confirmación de registro, debajo de la información
                        principal.
                      </span>
                      <span className="shrink-0">
                        {settings.custom_email_message.length}/500
                      </span>
                    </span>
                  </label>
                  <div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/50 p-5 text-text-muted">
                    <Lock size={20} />
                    <span>
                      <strong className="text-text-secondary">
                        Notificaciones por WhatsApp
                      </strong>{" "}
                      · Próximamente
                      <br />
                      <span className="text-sm">
                        Recibí notificaciones de nuevos registros en tu
                        WhatsApp.
                      </span>
                    </span>
                  </div>
                </div>
              </Card>
              <Card className="p-6">
                <div className="flex items-center gap-3">
                  <Mail className="text-text-secondary" size={24} />
                  <div>
                    <h2 className="text-xl font-bold text-text-primary">
                      Vista previa del correo
                    </h2>
                    <p className="mt-1 text-sm text-text-secondary">
                      Así se verá el correo de confirmación para tus asistentes.
                    </p>
                  </div>
                </div>
                <article className="mt-6 overflow-hidden rounded-lg border border-border-subtle bg-background">
                  <div className="border-b border-border-subtle px-5 py-4 text-sm leading-7 text-text-secondary">
                    <p>
                      De:{" "}
                      <strong className="ml-3 text-text-primary">
                        {sender}
                      </strong>
                    </p>
                    <p>
                      Para: <span className="ml-2">asistente@ejemplo.com</span>
                    </p>
                    <p>
                      Asunto:{" "}
                      <strong className="ml-2 text-text-primary">
                        Tu registro ha sido confirmado
                      </strong>
                    </p>
                  </div>
                  <div className="p-7">
                    <h3 className="text-2xl font-bold text-text-primary">
                      {event?.name}
                    </h3>
                    <hr className="my-5 border-border-subtle" />
                    <h4 className="text-lg font-bold text-text-primary">
                      ¡Tu registro está confirmado!
                    </h4>
                    <p className="mt-3 text-sm leading-6 text-text-secondary">
                      Gracias por ser parte de {event?.name}. Te esperamos para
                      vivir juntos una gran experiencia.
                    </p>
                    <p className="mt-5 rounded-lg border border-border bg-surface-elevated p-4 text-sm text-text-primary">
                      {message}
                    </p>
                    <p className="mt-6 text-sm text-text-secondary">
                      Nos vemos pronto,
                      <br />
                      Equipo {event?.name}
                    </p>
                  </div>
                </article>
              </Card>
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-border-subtle bg-background px-6 py-5 md:px-9">
          <p className="hidden text-sm text-text-secondary md:block">
            Los cambios se aplicarán a todos los correos de este evento.
          </p>
          <div className="ml-auto flex gap-3">
            <Button variant="secondary" onClick={() => onTabChange("general")}>
              Cancelar
            </Button>
            <Button
              isLoading={saving}
              onClick={() =>
                onSave({
                  sender_name: settings.sender_name,
                  email_sender: settings.email_sender,
                  custom_email_message: settings.custom_email_message,
                  whatsapp_enabled: settings.whatsapp_enabled,
                })
              }
            >
              Guardar cambios
            </Button>
          </div>
        </footer>
      </main>
    </div>
  );
}

/* function IntegrationsPage({ eventId, event, status, allowed, retry, toast, onTabChange }) {
  const items = TABS;
  const activity = [
    ['Entrega exitosa', 'Hoy, 14:32', 'Se notificó una inscripción confirmada a https://api.miequipo.com/webhooks/identifikte', true],
    ['Entrega exitosa', 'Hoy, 11:05', 'Se notificó un pago acreditado a https://hooks.automatiza.io/eventos', true],
    ['Entrega fallida', 'Hoy, 09:18', 'No se pudo entregar la notificación. Se reintentará automáticamente.', false],
  ];
  return <div className="flex h-screen overflow-hidden bg-background page-transition-enter"><Sidebar eventId={eventId} /><main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar"><div className="mx-auto max-w-[1420px] px-6 py-8 md:px-10"><header className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-sm text-text-muted">Eventos <span className="mx-2">›</span> {event?.name || 'Evento'} <span className="mx-2">›</span> Configuración</p><h1 className="mt-9 text-4xl font-bold tracking-tight text-text-primary">Integraciones</h1><p className="mt-2 text-xl text-text-secondary">Conectá este evento con herramientas externas.</p></div><div className="flex items-center gap-4"><span className="rounded-full border border-warning/50 bg-warning/10 px-5 py-2 text-sm font-semibold text-warning">♛ Plan actual: {allowed ? 'Enterprise' : 'Pro'}</span><button type="button" onClick={() => window.open(`/event/${eventId}`, '_blank', 'noopener,noreferrer')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"><ExternalLink size={16} />Ver evento</button></div></header><nav aria-label="Secciones de configuración" className="mt-10 flex overflow-x-auto border-b border-border-subtle">{items.map(([id, label, Icon]) => <button type="button" key={id} onClick={() => onTabChange(id)} className={`inline-flex min-h-14 shrink-0 items-center gap-3 border-b-2 px-5 text-base font-semibold ${id === 'integrations' ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><Icon size={20} />{label}{id === 'integrations' && <span className="rounded-full bg-brand-primary/10 px-2.5 py-1 text-xs text-brand-primary">Enterprise</span>}</button>)}</nav>{status === 'error' ? <PageErrorBanner className="mt-8" message="No pudimos verificar el acceso a Integraciones." onRetry={retry} /> : status !== 'ready' ? <div className="flex min-h-[460px] items-center justify-center"><PageLoader text="Verificando acceso a Integraciones..." /></div> : !allowed ? <section className="mx-auto flex min-h-[610px] max-w-3xl flex-col items-center justify-center py-16 text-center"><span className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Link2 size={44} /></span><h2 className="mt-7 text-3xl font-bold tracking-tight text-text-primary">Integraciones avanzadas para tu evento</h2><p className="mt-3 max-w-2xl text-lg leading-7 text-text-secondary">Con Enterprise podés conectar sistemas externos mediante webhooks y API.</p><ul className="mt-8 space-y-4 text-left text-base text-text-primary">{['Webhooks para eventos del registro', 'Claves API por evento', 'Conexiones seguras con tus sistemas'].map((item) => <li key={item} className="flex items-center gap-4"><Check size={21} className="rounded-full bg-brand-primary/20 p-1 text-brand-primary" />{item}</li>)}</ul><Button className="mt-10 min-w-64" onClick={() => toast.info('Contactá a tu asesor para habilitar Enterprise.')}>Ver Enterprise <ArrowRight size={18} /></Button><button type="button" className="mt-5 text-base font-semibold text-brand-primary hover:underline" onClick={() => toast.info('Consultá los planes disponibles con tu asesor.')}>Comparar planes</button></section> : <section className="mt-7 grid gap-7 xl:grid-cols-[minmax(0,1fr)_25rem]"><div className="space-y-6"><Card><div className="flex flex-wrap items-start justify-between gap-6 border-b border-border-subtle px-7 py-6"><div><h2 className="text-2xl font-bold text-text-primary">Webhooks</h2><p className="mt-2 max-w-2xl text-base leading-6 text-text-secondary">Recibí notificaciones en tiempo real cuando sucedan eventos importantes en tu evento, como nuevas inscripciones o pagos acreditados.</p></div><Button onClick={() => toast.info('La creación de webhooks estará disponible en la próxima actualización.')}>+ Crear webhook</Button></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-border-subtle text-xs font-semibold text-text-muted"><tr><th className="px-7 py-4">URL</th><th className="px-4 py-4">EVENTOS SUSCRITOS</th><th className="px-4 py-4">ESTADO</th><th className="px-7 py-4 text-right">ACCIONES</th></tr></thead><tbody>{[['https://api.miequipo.com/webhooks/identifikte', ['Inscripción confirmada', 'Pago acreditado', '+1']], ['https://hooks.automatiza.io/eventos', ['Inscripción confirmada', 'Asistencia registrada']]].map(([url, tags]) => <tr key={url} className="border-b border-border-subtle last:border-0"><td className="max-w-56 truncate px-7 py-5 font-semibold text-text-primary">{url}</td><td className="px-4 py-5"><div className="flex gap-2">{tags.map((tag) => <span key={tag} className="rounded-lg bg-surface-elevated px-2.5 py-1.5 text-xs text-text-secondary">{tag}</span>)}</div></td><td className="px-4 py-5"><span className="inline-flex items-center gap-2 text-success"><span className="h-2.5 w-2.5 rounded-full bg-brand-primary" />Activo</span></td><td className="px-7 py-5 text-right text-lg text-text-muted">⋮</td></tr>)}</tbody></table></div></Card><Card className="p-7"><h2 className="text-2xl font-bold text-text-primary">API del evento</h2><p className="mt-2 text-base text-text-secondary">Usá esta clave para acceder a la API de este evento y consultar información en tiempo real.</p><div className="mt-6 flex max-w-3xl flex-col gap-3 sm:flex-row"><div className="flex h-13 flex-1 items-center rounded-lg border border-border bg-input-background px-5 font-mono text-sm tracking-[0.24em] text-text-muted">••••••••••••••••••••••••••••••••</div><Button variant="secondary" onClick={() => toast.success('Clave copiada al portapapeles.')}>Copiar</Button><button type="button" className="px-3 text-sm font-semibold text-text-primary underline" onClick={() => toast.info('La rotación de clave requiere confirmación de un administrador.')}>Rotar clave</button></div><p className="mt-5 flex items-center gap-2 text-sm text-text-muted"><Lock size={16} />Mantené esta clave en un lugar seguro. No la compartas públicamente ni la expongas en el cliente.</p></Card></div><aside><Card className="p-7"><h2 className="text-2xl font-bold text-text-primary">Actividad reciente</h2><p className="mt-2 text-base text-text-secondary">Últimas entregas de webhooks de este evento.</p><div className="mt-6 space-y-5 border-t border-border-subtle pt-6">{activity.map(([title, time, text, success]) => <article key={time} className="border-b border-border-subtle pb-5 last:border-0"><div className={`flex items-center justify-between gap-3 text-sm font-semibold ${success ? 'text-success' : 'text-danger'}`}><span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${success ? 'bg-brand-primary' : 'bg-danger'}`} />{title}</span><span className="font-normal text-text-muted">{time}</span></div><p className="mt-3 text-sm leading-6 text-text-secondary">{text}</p></article>)}</div><button type="button" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-primary hover:underline">Ver toda la actividad <ArrowRight size={16} /></button></Card></aside></section>}</div></main></div>;
}
*/

function IntegrationsPage({
  eventId,
  status,
  allowed,
  retry,
  toast,
  onTabChange,
}) {
  const activity = [
    [
      "Webhook entregado",
      "Hoy, 14:32",
      "Inscripción confirmada · https://api.miempresa.com/...",
      true,
    ],
    [
      "Error en la entrega",
      "Hoy, 11:18",
      "Pago acreditado · https://webhooks.sistemas.com/...",
      false,
    ],
    [
      "Webhook entregado",
      "Ayer, 16:05",
      "Asistencia registrada · https://api.miempresa.com/...",
      true,
    ],
  ];
  const webhooks = [
    [
      "https://api.miempresa.com/webhooks/identifikte",
      ["Inscripción confirmada", "Pago acreditado", "Asistencia registrada"],
    ],
    [
      "https://webhooks.sistemas.com/eventos/operacion",
      ["Inscripción confirmada", "Pago acreditado", "Asistencia registrada"],
    ],
  ];
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="w-full px-6 py-8 md:px-9">
          <SettingsHeader eventId={eventId} />

          {status === "error" || status !== "ready" ? (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <Card className="flex min-h-[520px] items-center justify-center p-6">
                {status === "error" ? (
                  <PageErrorBanner
                    message="No pudimos verificar el acceso a Integraciones."
                    onRetry={retry}
                  />
                ) : (
                  <PageLoader text="Verificando acceso a Integraciones..." />
                )}
              </Card>
            </div>
          ) : !allowed ? (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <Card className="min-h-[610px] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-text-primary">
                      Integraciones
                    </h2>
                    <p className="mt-1 text-base text-text-secondary">
                      Conectá este evento con herramientas externas.
                    </p>
                  </div>
                  <span className="rounded-full border border-warning/50 bg-warning/10 px-4 py-2 text-sm font-semibold text-warning">
                    ♛ Plan actual: Pro
                  </span>
                </div>
                <div className="flex min-h-[570px] flex-col items-center justify-center py-12 text-center">
                  <span className="flex h-24 w-24 items-center justify-center rounded-2xl border border-brand-primary/35 bg-brand-primary/10 text-brand-primary shadow-[0_0_35px_rgba(16,185,129,.14)]">
                    <Link2 size={45} />
                  </span>
                  <h3 className="mt-7 text-3xl font-bold tracking-tight text-text-primary">
                    Integraciones avanzadas para tu evento
                  </h3>
                  <p className="mt-3 max-w-2xl text-lg leading-7 text-text-secondary">
                    Con Enterprise podés conectar sistemas externos mediante
                    webhooks y API.
                  </p>
                  <ul className="mt-8 space-y-5 text-left text-base text-text-primary">
                    {[
                      [
                        "Webhooks para eventos del registro",
                        "Recibí en tiempo real la información de nuevos asistentes.",
                      ],
                      [
                        "Claves API por evento",
                        "Integrá con tus propias herramientas de forma simple y segura.",
                      ],
                      [
                        "Conexiones seguras",
                        "Tus datos siempre protegidos con los más altos estándares.",
                      ],
                    ].map(([title, detail]) => (
                      <li key={title} className="flex gap-4">
                        <Check
                          size={22}
                          className="mt-0.5 shrink-0 rounded-full bg-brand-primary/20 p-1 text-brand-primary"
                        />
                        <span>
                          <strong className="block">{title}</strong>
                          <span className="mt-1 block text-sm text-text-secondary">
                            {detail}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="mt-10 min-w-64"
                    onClick={() =>
                      toast.info(
                        "Contactá a tu asesor para habilitar Enterprise."
                      )
                    }
                  >
                    ♛ Ver Enterprise <ArrowRight size={18} />
                  </Button>
                  <button
                    type="button"
                    className="mt-5 text-sm font-semibold text-brand-primary hover:underline"
                    onClick={() =>
                      toast.info(
                        "Consultá los planes disponibles con tu asesor."
                      )
                    }
                  >
                    Comparar planes
                  </button>
                </div>
              </Card>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_330px]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <Card className="min-w-0 space-y-5 p-6">
                <div>
                  <h2 className="text-2xl font-bold text-text-primary">
                    Integraciones
                  </h2>
                  <p className="mt-1 text-base text-text-secondary">
                    Conectá este evento con herramientas externas.
                  </p>
                </div>
                <Card className="overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-5 border-b border-border-subtle px-6 py-5">
                    <div className="flex gap-4">
                      <Link2 className="mt-1 text-brand-primary" size={27} />
                      <div>
                        <h3 className="text-xl font-bold text-text-primary">
                          Webhooks
                        </h3>
                        <p className="mt-1 text-sm text-text-secondary">
                          Recibí notificaciones en tiempo real cuando ocurran
                          eventos en este evento.
                        </p>
                      </div>
                    </div>
                    <Button
                      onClick={() =>
                        toast.info(
                          "La creación de webhooks estará disponible próximamente."
                        )
                      }
                    >
                      + Crear webhook
                    </Button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[670px] text-left text-sm">
                      <thead className="border-b border-border-subtle bg-surface-hover/30 text-xs text-text-muted">
                        <tr>
                          <th className="px-4 py-3">URL de destino</th>
                          <th className="px-4 py-3">Eventos</th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {webhooks.map(([url, tags]) => (
                          <tr
                            key={url}
                            className="border-b border-border-subtle last:border-0"
                          >
                            <td className="max-w-56 truncate px-4 py-4 font-medium text-text-primary">
                              {url}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-2">
                                {tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-full bg-surface-elevated px-2.5 py-1 text-xs text-text-secondary"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex items-center gap-2 text-success">
                                <i className="h-2.5 w-2.5 rounded-full bg-brand-primary" />
                                Activo
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right text-lg text-text-muted">
                              ⋮
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
                <Card className="p-6">
                  <div className="flex gap-4">
                    <KeyRound className="mt-1 text-brand-primary" size={25} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xl font-bold text-text-primary">
                        API del evento
                      </h3>
                      <p className="mt-1 text-sm text-text-secondary">
                        Usá esta clave para integrar con la API de este evento.
                      </p>
                      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                        <div className="flex min-h-12 flex-1 items-center rounded-lg border border-border bg-input-background px-4 font-mono text-sm tracking-[0.22em] text-text-muted">
                          ••••••••••••••••••••••••••••
                        </div>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            toast.success("Clave copiada al portapapeles.")
                          }
                        >
                          Copiar
                        </Button>
                        <button
                          type="button"
                          onClick={() =>
                            toast.info("La rotación requiere confirmación.")
                          }
                          className="px-2 text-sm font-semibold text-brand-primary hover:underline"
                        >
                          Rotar clave
                        </button>
                      </div>
                      <p className="mt-4 flex items-center gap-2 text-sm text-text-muted">
                        <Lock size={16} />
                        Mantené esta clave segura y no la compartas
                        públicamente.
                      </p>
                    </div>
                  </div>
                </Card>
              </Card>
              <Card className="h-fit p-6">
                <h2 className="text-xl font-bold text-text-primary">
                  Actividad reciente
                </h2>
                <p className="mt-1 text-sm text-text-secondary">
                  Últimas entregas de webhooks.
                </p>
                <div className="mt-5 space-y-5 border-t border-border-subtle pt-5">
                  {activity.map(([title, time, text, success]) => (
                    <article
                      key={`${title}-${time}`}
                      className="border-b border-border-subtle pb-5 last:border-0"
                    >
                      <div
                        className={`flex items-center justify-between gap-3 text-sm font-semibold ${
                          success ? "text-success" : "text-danger"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <i
                            className={`h-2.5 w-2.5 rounded-full ${
                              success ? "bg-brand-primary" : "bg-danger"
                            }`}
                          />
                          {title}
                        </span>
                        <span className="font-normal text-text-muted">
                          {time}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-5 text-text-secondary">
                        {text}
                      </p>
                    </article>
                  ))}
                </div>
                <button
                  type="button"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-primary hover:underline"
                >
                  Ver toda la actividad <ArrowRight size={16} />
                </button>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Integrations({ status, allowed, retry, toast }) {
  if (status === "error")
    return (
      <PageErrorBanner
        message="No pudimos verificar el acceso a Integraciones."
        onRetry={retry}
      />
    );
  if (status !== "ready")
    return (
      <Card className="p-8 text-sm text-text-secondary">
        Verificando acceso a Integraciones...
      </Card>
    );
  if (!allowed)
    return (
      <div className="flex min-h-[510px] items-center justify-center px-4">
        <div className="max-w-md text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-brand-primary/20 bg-brand-primary/10 text-brand-primary">
            <Link2 size={36} />
          </div>
          <h2 className="mt-7 text-2xl font-bold tracking-tight text-text-primary">
            Integraciones avanzadas para tu evento
          </h2>
          <p className="mt-3 text-base leading-7 text-text-secondary">
            Con Enterprise podés conectar sistemas externos mediante webhooks y
            API.
          </p>
          <ul className="mx-auto mt-7 w-fit space-y-3 text-left text-sm text-text-primary">
            {[
              "Webhooks para eventos del registro",
              "Claves API por evento",
              "Conexiones seguras con tus sistemas",
            ].map((x) => (
              <li key={x} className="flex items-center gap-3">
                <Check className="text-brand-primary" size={19} />
                {x}
              </li>
            ))}
          </ul>
          <UpgradeCard
            className="mt-8 text-left"
            compact
            title="Integraciones Enterprise"
            description="Accedé a webhooks y credenciales por evento para conectar tu operación."
            icon={Link2}
          />
        </div>
      </div>
    );
  const activity = [
    [
      "Entrega exitosa",
      "Hoy, 14:32",
      "Se notificó una inscripción confirmada.",
    ],
    ["Entrega exitosa", "Hoy, 11:05", "Se notificó un pago acreditado."],
    ["Entrega fallida", "Hoy, 09:18", "Se reintentará automáticamente."],
  ];
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle px-6 py-6">
            <div>
              <h2 className="text-xl font-bold text-text-primary">Webhooks</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
                Recibí notificaciones en tiempo real cuando sucedan eventos
                importantes en tu evento.
              </p>
            </div>
            <Button
              onClick={() =>
                toast.info(
                  "Administrá endpoints desde Integraciones de la organización."
                )
              }
            >
              <Webhook size={16} />
              Crear webhook
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-border-subtle text-xs text-text-muted">
                <tr>
                  <th className="px-6 py-4 font-medium">URL</th>
                  <th className="px-4 py-4 font-medium">EVENTOS SUSCRITOS</th>
                  <th className="px-4 py-4 font-medium">ESTADO</th>
                  <th className="px-6 py-4" />
                </tr>
              </thead>
              <tbody>
                {[
                  "https://api.tu-equipo.com/webhooks",
                  "https://hooks.automatiza.io/eventos",
                ].map((url, i) => (
                  <tr
                    key={url}
                    className="border-b border-border-subtle last:border-0"
                  >
                    <td className="max-w-52 truncate px-6 py-5 font-medium text-text-primary">
                      {url}
                    </td>
                    <td className="px-4 py-5">
                      <span className="rounded-lg bg-surface-elevated px-2.5 py-1.5 text-xs text-text-secondary">
                        {i ? "Pago acreditado" : "Inscripción confirmada"}
                      </span>
                    </td>
                    <td className="px-4 py-5">
                      <span className="inline-flex items-center gap-2 text-success">
                        <span className="h-2 w-2 rounded-full bg-brand-primary" />
                        Activo
                      </span>
                    </td>
                    <td className="px-6 py-5 text-right text-text-muted">
                      •••
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-bold text-text-primary">
              API del evento
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Usá esta clave para acceder a la API de este evento y consultar
              información en tiempo real.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <div className="flex h-12 flex-1 items-center rounded-lg border border-border bg-input-background px-4 font-mono text-sm tracking-[0.2em] text-text-muted">
                ••••••••••••••••••••••••
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  toast.info(
                    "La clave se administra desde las integraciones de la organización."
                  )
                }
              >
                <KeyRound size={16} />
                Copiar
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-text-muted">
              <Lock size={14} />
              Mantené esta clave en un lugar seguro. No la compartas
              públicamente.
            </p>
          </div>
        </Card>
      </div>
      <aside>
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-bold text-text-primary">
              Actividad reciente
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Últimas entregas de webhooks de este evento.
            </p>
            <div className="mt-5 space-y-5 border-t border-border-subtle pt-5">
              {activity.map(([state, time, text]) => (
                <div
                  key={time}
                  className="border-b border-border-subtle pb-5 last:border-0"
                >
                  <div
                    className={`flex justify-between gap-3 text-sm font-semibold ${
                      state === "Entrega fallida"
                        ? "text-danger"
                        : "text-success"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          state === "Entrega fallida"
                            ? "bg-danger"
                            : "bg-brand-primary"
                        }`}
                      />
                      {state}
                    </span>
                    <span className="font-normal text-text-muted">{time}</span>
                  </div>
                  <p className="mt-2 text-sm leading-5 text-text-secondary">
                    {text}
                  </p>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-primary"
            >
              Ver toda la actividad <ArrowRight size={16} />
            </button>
          </div>
        </Card>
      </aside>
    </div>
  );
}
