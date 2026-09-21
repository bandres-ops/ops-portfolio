import { Link, useParams } from 'react-router-dom';
import { FeatureGate } from './FeatureGate';
import { BarChart3, ChevronRight, Crown, LockKeyhole, ScanLine, Store, UsersRound } from 'lucide-react';
import CashlessVendorsPage from '../../pages/CashlessVendorsPage';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { Button } from '../ui/Button';

function CashlessUpgradeCard() {
  const benefits = [
    { icon: UsersRound, title: 'Cuentas por comercio', description: 'Gestioná cada punto de venta y sus accesos.' },
    { icon: ScanLine, title: 'Cobros desde Scanner', description: 'Cobrá desde la app, rápido y seguro.' },
    { icon: BarChart3, title: 'Control de movimientos', description: 'Consultá transacciones en tiempo real.' },
  ];

  return (
    <div className="w-full max-w-6xl">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-text-primary sm:text-4xl">Comercios y cobros cashless</h1>
          <p className="mt-2 text-base text-text-secondary">Centralizá los puntos de venta y los cobros dentro del evento.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-300"><Crown size={17} aria-hidden="true" />Disponible en Enterprise</span>
      </header>
      <section className="mx-auto max-w-4xl rounded-2xl border border-border bg-surface px-6 py-10 shadow-xl sm:px-12 sm:py-12">
        <div className="mx-auto max-w-xl text-center">
          <div className="relative mx-auto mb-7 flex h-20 w-20 items-center justify-center rounded-2xl border border-border bg-input-background text-text-primary">
            <Store className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
            <span className="absolute -right-2 -bottom-2 flex h-9 w-9 items-center justify-center rounded-full border-4 border-surface bg-brand-primary text-on-brand">
              <LockKeyhole className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <h2 className="text-3xl font-black tracking-tight text-text-primary">Activá comercios y cashless</h2>
          <p className="mx-auto mt-3 max-w-lg text-base leading-7 text-text-secondary">Creá cuentas para foodtrucks y puntos de venta, cobrá desde Scanner y seguí sus movimientos dentro del evento.</p>
        </div>

        <div className="mx-auto mt-8 max-w-md space-y-5">
          {benefits.map(({ icon: Icon, title, description }) => (
            <div key={title} className="flex items-start gap-4 text-left">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-input-background text-text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-semibold text-text-primary">{title}</h3>
                <p className="mt-0.5 text-sm leading-5 text-text-secondary">{description}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mx-auto mt-9 max-w-sm">
          <Link to="/settings/billing" className="block">
            <Button variant="primary" size="large" className="w-full" leftIcon={<LockKeyhole size={17} />} rightIcon={<ChevronRight size={18} />}>Ver Enterprise</Button>
          </Link>
          <Link to="/settings/billing" className="mt-4 flex items-center justify-center gap-1 text-sm font-semibold text-brand-primary hover:brightness-110">Comparar planes <ChevronRight size={16} /></Link>
        </div>
      </section>
    </div>
  );
}

export default function CashlessRoute() {
  const { eventId } = useParams();
  return (
    <FeatureGate
      eventId={eventId}
      feature={FEATURE_CODES.CASHLESS}
      title="Operación cashless"
      description="Administrá comercios, cuentas de foodtrucks y cobros cashless con Enterprise."
      icon={Store}
      lockedContent={<CashlessUpgradeCard />}
    >
      <CashlessVendorsPage />
    </FeatureGate>
  );
}
