import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Sidebar } from '../layout/Sidebar';
import { Button } from '../ui/Button';
import { PageLoader } from '../ui/PageLoader';
import PageErrorBanner from '../PageErrorBanner';
import { useFeatureEntitlement } from '../../hooks/useFeatureEntitlement';

function GateShell({ eventId, children }) {
  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">{children}</main>
    </div>
  );
}

export function FeatureGate({ eventId, feature, title, description, icon: Icon = Lock, children }) {
  const { status, allowed, retry } = useFeatureEntitlement(eventId, feature);

  if (status === 'loading') {
    return <GateShell eventId={eventId}><div className="min-h-full flex items-center justify-center"><PageLoader text="Verificando acceso..." /></div></GateShell>;
  }

  if (status === 'error') {
    return <GateShell eventId={eventId}><div className="pt-2"><PageErrorBanner message="No pudimos verificar el acceso a esta función." onRetry={retry} /></div></GateShell>;
  }

  if (allowed) return children;

  return (
    <GateShell eventId={eventId}>
      <div className="min-h-full flex items-center justify-center py-10">
        <section className="w-full max-w-lg rounded-2xl border border-border bg-surface p-8 md:p-10 text-center shadow-xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-brand-primary/10">
            <Icon className="h-8 w-8 text-brand-primary" aria-hidden="true" />
          </div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Función premium</p>
          <h1 className="text-2xl font-black tracking-tight text-text-primary">{title}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-text-secondary">{description}</p>
          <Link to="/settings/billing" className="mt-7 block"><Button variant="primary" className="w-full">Mejorar plan</Button></Link>
        </section>
      </div>
    </GateShell>
  );
}
