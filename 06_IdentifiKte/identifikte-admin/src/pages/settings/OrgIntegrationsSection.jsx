import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Cable, CheckCircle2, KeyRound, LockKeyhole, Webhook } from 'lucide-react';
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
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-start gap-3"><Icon size={19} className="mt-0.5 shrink-0 text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">{title}</p><p className="mt-0.5 text-sm text-text-secondary">{description}</p></div></div>
      <span className="inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-text-secondary"><LockKeyhole size={15} />Disponible en Enterprise</span>
    </div>
  );
}

function LockedIntegrations() {
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  return (
    <div className="w-full">
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h2 className="text-base font-bold text-text-primary">Integraciones avanzadas</h2><span className="rounded-md border border-brand-primary/40 bg-brand-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-primary">Enterprise</span></div>
          <p className="mt-1 text-sm text-text-secondary">Conectá sistemas externos mediante webhooks, API y conectores.</p>
          <div className="mt-4 divide-y divide-border-subtle">{modules.map((module) => <ModulePreview key={module.title} {...module} />)}</div>
        </div>
        <aside className="border-t border-border-subtle pt-6 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
          <p className="text-sm text-text-secondary">Tu plan actual</p>
          <p className="mt-2 text-2xl font-bold text-text-primary">Pro</p>
          <Button className="mt-5 w-full" onClick={() => setEnterpriseOpen(true)}>Conocer Enterprise <span aria-hidden="true" className="ml-1">↗</span></Button>
          <Link to="/settings/billing?plans=true" className="mt-4 block text-center text-sm font-semibold text-brand-primary underline-offset-4 hover:underline">Comparar planes</Link>
        </aside>
      </div>
      <Dialog isOpen={enterpriseOpen} onClose={() => setEnterpriseOpen(false)} title="Integraciones Enterprise" description="Conectá IdentifiKte con tus sistemas y herramientas de trabajo.">
        <div className="space-y-3 text-sm text-text-secondary"><p>Enterprise habilita webhooks salientes, claves API y conectores para centralizar tu operación.</p><p>Podés comparar los planes cuando quieras desde Plan y facturación.</p></div>
        <div className="mt-6 flex justify-end"><Button onClick={() => setEnterpriseOpen(false)}>Entendido</Button></div>
      </Dialog>
    </div>
  );
}

function IntegrationRow({ icon: Icon, title, description, status, action, onClick }) {
  return (
    <div className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6">
      <div className="flex min-w-0 items-start gap-3"><Icon size={19} className="mt-0.5 shrink-0 text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">{title}</p><p className="mt-0.5 text-sm text-text-secondary">{description}</p></div></div>
      <p className="text-sm text-text-secondary sm:justify-self-end">{status}</p>
      <Button variant="outline" size="compact" onClick={onClick} className="sm:min-w-36">{action}</Button>
    </div>
  );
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

  if (loading) return <div className="py-5 text-sm text-text-secondary">Verificando acceso a Integraciones…</div>;
  if (!allowed) return <LockedIntegrations />;

  const sections = {
    webhooks: { title: 'Webhooks salientes', description: 'Creá endpoints y administrá las entregas de eventos.', content: <OrgWebhooksSection /> },
    apiKeys: { title: 'Claves API', description: 'Creá, rotá y revocá las credenciales de tu organización.', content: <OrgApiKeysSection /> },
    connectors: { title: 'Conectores', description: 'Conectá y administrá los servicios compatibles.', content: <OrgConnectorsSection /> },
  };
  const selected = activeSection ? sections[activeSection] : null;

  return (
    <div className="w-full">
      <section className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle py-5 first:pt-0 md:py-7">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-primary"><CheckCircle2 size={18} />Enterprise activo</p>
          <p className="mt-1 text-sm text-text-secondary">Las herramientas avanzadas están habilitadas para este workspace.</p>
        </div>
        <Link to="/help/organizer-guide" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover"><BookOpen size={17} />Ver documentación</Link>
      </section>

      <section className="py-5 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Conexiones</h2>
        <div className="mt-4 divide-y divide-border-subtle">
          <IntegrationRow icon={Webhook} title="Webhooks salientes" description="Enviá eventos a sistemas externos." status={counts.webhooks === null ? '—' : `${counts.webhooks} configurado${counts.webhooks === 1 ? '' : 's'}`} action="Configurar" onClick={() => setActiveSection('webhooks')} />
          <IntegrationRow icon={KeyRound} title="Claves API" description="Acceso seguro a la API de IdentifiKte." status={counts.apiKeys === null ? '—' : <span className="inline-flex items-center gap-2 text-brand-primary"><span className="h-2.5 w-2.5 rounded-full bg-brand-primary" />{counts.apiKeys} activa{counts.apiKeys === 1 ? '' : 's'}</span>} action="Gestionar" onClick={() => setActiveSection('apiKeys')} />
          <IntegrationRow icon={Cable} title="Conectores" description="Conectá servicios compatibles." status={counts.connectors === null ? 'Explorar' : counts.connectors ? `${counts.connectors} conectado${counts.connectors === 1 ? '' : 's'}` : 'Explorar'} action="Ver conectores" onClick={() => setActiveSection('connectors')} />
        </div>
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"><LockKeyhole size={18} className="mt-0.5 shrink-0" />Mercado Pago se administra desde Plan y facturación.</div>
      </section>

      <Dialog isOpen={Boolean(selected)} onClose={() => setActiveSection(null)} title={selected?.title} description={selected?.description} size="full" className="max-w-6xl">{selected?.content}</Dialog>
    </div>
  );
}
