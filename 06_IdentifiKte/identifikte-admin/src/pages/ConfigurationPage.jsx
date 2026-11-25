import EventConfigurationView from '../components/settings/event/EventConfigurationView.jsx';
import { useEventConfiguration } from '../hooks/eventConfiguration/useEventConfiguration.js';

import { BillingPage } from '../components/settings/event/BillingPage.jsx';

import { CommunicationPage } from '../components/settings/event/CommunicationPage.jsx';
import { IntegrationsPage } from '../components/settings/event/IntegrationsPage.jsx';

import { Sidebar } from '../components/layout/Sidebar';

import { PageLoader } from '../components/ui/PageLoader';

export default function ConfigurationPage() {
  const {
    eventId,
    navigate,
    toast,
    tab,
    setTab,
    event,
    settings,
    setSettings,
    ticketTypes,
    setTicketTypes,
    pricing,
    loading,
    saving,
    scannerSettingsOpen,
    setScannerSettingsOpen,
    scannerFacingMode,
    setScannerFacingMode,
    integrationStatus,
    integrationsAllowed,
    retryIntegrations,
    save,
    saveScannerSettings,
    updatePayment,
    saveTicketTypes,
    cancelTicketChanges,
  } = useEventConfiguration({});
  if (loading)
    return (
      <div className="flex h-screen bg-background">
        <Sidebar eventId={eventId} />
        <main className="flex flex-1 items-center justify-center">
          <PageLoader text="Cargando configuración..." />
        </main>
      </div>
    );
  if (tab === 'billing')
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
  if (tab === 'communication')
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
  if (tab === 'integrations')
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
    <EventConfigurationView
      eventId={eventId}
      tab={tab}
      setTab={setTab}
      toast={toast}
      event={event}
      setScannerFacingMode={setScannerFacingMode}
      setScannerSettingsOpen={setScannerSettingsOpen}
      navigate={navigate}
      loading={loading}
      ticketTypes={ticketTypes}
      setTicketTypes={setTicketTypes}
      settings={settings}
      setSettings={setSettings}
      pricing={pricing}
      cancelTicketChanges={cancelTicketChanges}
      saving={saving}
      saveTicketTypes={saveTicketTypes}
      updatePayment={updatePayment}
      save={save}
      integrationStatus={integrationStatus}
      integrationsAllowed={integrationsAllowed}
      retryIntegrations={retryIntegrations}
      scannerSettingsOpen={scannerSettingsOpen}
      scannerFacingMode={scannerFacingMode}
      saveScannerSettings={saveScannerSettings}
    />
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
