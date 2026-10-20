import { Sidebar } from '../components/layout/Sidebar';
import OrganizationPaymentsCenter from './settings/OrganizationPaymentsCenter';

export default function OrganizationFinancePage() {
  return <div className="flex h-screen overflow-hidden bg-background"><Sidebar className="z-10" /><main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8"><div className="mx-auto max-w-7xl"><header className="mb-6"><p className="text-sm font-semibold text-brand-primary">Finanzas</p><h1 className="mt-1 text-3xl font-bold text-text-primary">Cobros y liquidaciones</h1><p className="mt-2 max-w-2xl text-sm text-text-secondary">Consultá tus operaciones, los cargos confirmados y los casos de soporte. Los importes estimados y la disponibilidad del dinero se identifican por separado.</p></header><OrganizationPaymentsCenter /></div></main></div>;
}
