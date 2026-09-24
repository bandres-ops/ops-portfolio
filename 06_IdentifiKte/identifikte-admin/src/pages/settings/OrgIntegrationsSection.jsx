import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Cable, CheckCircle2, KeyRound, Link2, LockKeyhole, Webhook } from 'lucide-react';
import OrgWebhooksSection from './OrgWebhooksSection';
import OrgApiKeysSection from './OrgApiKeysSection';
import OrgConnectorsSection from './OrgConnectorsSection';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import api from '../../services/api';

const modules = [
  { title: 'Webhooks salientes', description: 'Recibí notificaciones en tiempo real sobre eventos y actividades.', icon: Webhook },
  { title: 'Claves API', description: 'Integrá tus sistemas con nuestra API REST.', icon: KeyRound },
  { title: 'Conectores', description: 'Sincronizá con tus herramientas favoritas.', icon: Cable },
];

function ModulePreview({ title, description, icon: Icon }) {
  return <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-background/35 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-text-secondary"><Icon size={22} /></span><div><h3 className="font-semibold text-text-primary">{title}</h3><p className="mt-1 text-sm text-text-secondary">{description}</p></div></div><span className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-text-secondary"><LockKeyhole size={16} />Disponible en Enterprise</span></div>;
}

function LockedIntegrations() {
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  return <><section className="overflow-hidden rounded-2xl border border-border bg-surface p-5 md:p-7"><div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_18rem]"><div><div className="flex items-start gap-4"><span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-primary/15 text-brand-primary"><Link2 size={34} /></span><div><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold text-text-primary">Integraciones avanzadas</h2><span className="rounded-full border border-brand-primary px-2.5 py-1 text-xs font-semibold text-brand-primary">Enterprise</span></div><p className="mt-2 text-sm text-text-secondary">Conectá sistemas externos mediante webhooks, API y conectores.</p></div></div><div className="mt-5 space-y-3">{modules.map((module) => <ModulePreview key={module.title} {...module} />)}</div></div><aside className="flex flex-col border-t border-border-subtle pt-6 xl:border-l xl:border-t-0 xl:pl-7 xl:pt-7"><p className="text-sm text-text-secondary">Tu plan actual:</p><div className="mt-3 rounded-xl border border-border-subtle bg-background/35 p-5"><p className="text-2xl font-bold text-text-primary">Pro</p></div><Button className="mt-5" onClick={() => setEnterpriseOpen(true)}>Conocer Enterprise <span aria-hidden="true">↗</span></Button><Link to="/settings/billing?plans=true" className="mt-4 text-center text-sm font-semibold text-brand-primary underline-offset-4 hover:underline">Comparar planes</Link></aside></div></section><Dialog isOpen={enterpriseOpen} onClose={() => setEnterpriseOpen(false)} title="Integraciones Enterprise" description="Conectá IdentifiKte con tus sistemas y herramientas de trabajo."><div className="space-y-3 text-sm text-text-secondary"><p>Enterprise habilita webhooks salientes, claves API y conectores para centralizar tu operación.</p><p>Podés comparar los planes cuando quieras desde Plan y facturación.</p></div><div className="mt-6 flex justify-end"><Button onClick={() => setEnterpriseOpen(false)}>Entendido</Button></div></Dialog></>;
}

function IntegrationRow({ icon: Icon, title, description, status, action, onClick }) {
  return <div className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-background/35 p-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"><div className="flex min-w-0 items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-text-primary"><Icon size={27} /></span><div><h3 className="font-semibold text-text-primary">{title}</h3><p className="mt-1 text-sm text-text-secondary">{description}</p></div></div><p className="text-sm text-text-secondary sm:justify-self-end">{status}</p><Button variant="outline" onClick={onClick} className="sm:min-w-40">{action}</Button></div>;
}

export default function OrgIntegrationsSection() {
  const customIntegrations = useOrganizationFeatureEntitlement(FEATURE_CODES.CUSTOM_INTEGRATIONS);
  const webhooks = useOrganizationFeatureEntitlement(FEATURE_CODES.OUTBOUND_WEBHOOKS);
  const loading = customIntegrations.status === 'loading' || webhooks.status === 'loading';
  const allowed = customIntegrations.allowed && webhooks.allowed;
  const [counts, setCounts] = useState({ webhooks: null, apiKeys: null, connectors: null });
  const [activeSection, setActiveSection] = useState(null);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    Promise.all([
      api.get('/api/organization/webhooks'),
      api.get('/api/organization/api-keys'),
      api.get('/api/organization/connectors'),
    ]).then(([webhookResponse, keyResponse, connectorResponse]) => {
      if (!active) return;
      const apiKeys = keyResponse.data?.data || [];
      setCounts({
        webhooks: (webhookResponse.data?.data || []).length,
        apiKeys: apiKeys.filter((key) => !key.revokedAt && !key.revoked_at).length,
        connectors: (connectorResponse.data?.data || []).length,
      });
    }).catch(() => {
      if (active) setCounts({ webhooks: null, apiKeys: null, connectors: null });
    });
    return () => { active = false; };
  }, [allowed]);

  if (loading) return <div className="rounded-2xl border border-border bg-surface p-7 text-sm text-text-secondary">Verificando acceso a Integraciones…</div>;
  if (!allowed) return <LockedIntegrations />;

  const sections = {
    webhooks: { title: 'Webhooks salientes', description: 'Creá endpoints y administrá las entregas de eventos.', content: <OrgWebhooksSection /> },
    apiKeys: { title: 'Claves API', description: 'Creá, rotá y revocá las credenciales de tu organización.', content: <OrgApiKeysSection /> },
    connectors: { title: 'Conectores', description: 'Conectá y administrá los servicios compatibles.', content: <OrgConnectorsSection /> },
  };
  const selected = activeSection ? sections[activeSection] : null;

  return <div className="space-y-4"><section className="overflow-hidden rounded-2xl border border-border bg-surface p-5 md:p-7"><div className="flex flex-wrap items-start justify-between gap-5"><div><h2 className="text-2xl font-bold tracking-tight text-text-primary">Integraciones</h2><p className="mt-1 text-sm text-text-secondary">Conectá IdentifiKte con tus herramientas externas.</p></div><Link to="/help/organizer-guide" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"><BookOpen size={18} />Ver documentación</Link></div><section className="mt-7 rounded-2xl border border-border-subtle bg-background/35 p-5"><h3 className="font-semibold text-text-primary">Estado de integraciones</h3><p className="mt-3 inline-flex items-center gap-2 font-semibold text-brand-primary"><CheckCircle2 size={18} />Enterprise activo</p><p className="mt-2 text-sm text-text-secondary">Las herramientas avanzadas están habilitadas para este workspace.</p></section><h3 className="mt-7 text-xl font-bold text-text-primary">Conexiones</h3><div className="mt-4 space-y-3"><IntegrationRow icon={Webhook} title="Webhooks salientes" description="Enviá eventos a sistemas externos." status={counts.webhooks === null ? '—' : `${counts.webhooks} configurado${counts.webhooks === 1 ? '' : 's'}`} action="Configurar" onClick={() => setActiveSection('webhooks')} /><IntegrationRow icon={KeyRound} title="Claves API" description="Acceso seguro a la API de IdentifiKte." status={counts.apiKeys === null ? '—' : <span className="inline-flex items-center gap-2 text-brand-primary"><span className="h-2.5 w-2.5 rounded-full bg-brand-primary" />{counts.apiKeys} activa{counts.apiKeys === 1 ? '' : 's'}</span>} action="Gestionar" onClick={() => setActiveSection('apiKeys')} /><IntegrationRow icon={Cable} title="Conectores" description="Conectá servicios compatibles." status={counts.connectors === null ? 'Explorar' : counts.connectors ? `${counts.connectors} conectado${counts.connectors === 1 ? '' : 's'}` : 'Explorar'} action="Ver conectores" onClick={() => setActiveSection('connectors')} /></div><div className="mt-7 flex items-center gap-3 rounded-xl border border-border-subtle bg-background/35 px-4 py-3 text-sm text-text-secondary"><LockKeyhole size={18} className="shrink-0" />Mercado Pago se administra desde Plan y facturación.</div></section><Dialog isOpen={Boolean(selected)} onClose={() => setActiveSection(null)} title={selected?.title} description={selected?.description} size="full" className="max-w-6xl">{selected?.content}</Dialog></div>;
}
