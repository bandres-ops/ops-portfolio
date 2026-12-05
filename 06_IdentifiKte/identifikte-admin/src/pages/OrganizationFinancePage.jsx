import { Sidebar } from '../components/layout/Sidebar';
import OrganizationPaymentsCenter from './settings/OrganizationPaymentsCenter';

export default function OrganizationFinancePage() {
  return <div className="flex h-screen overflow-hidden bg-background"><Sidebar className="z-10" /><main className="min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:p-6 sm:pt-6 md:p-8"><div className="mx-auto max-w-7xl"><header className="mb-8 border-b border-border-subtle pb-6"><h1 className="text-[1.625rem] font-extrabold tracking-tight text-text-primary sm:text-3xl">Pagos online</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Consultá los pagos de tus entradas, los descuentos aplicados y cuándo estará disponible tu dinero.</p></header><OrganizationPaymentsCenter /></div></main></div>;
}
