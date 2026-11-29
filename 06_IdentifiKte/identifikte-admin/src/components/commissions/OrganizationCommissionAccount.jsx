import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import CommissionAccount from './CommissionAccount';
export default function OrganizationCommissionAccount() {
  const [open, setOpen] = useState(false);
  return <section className="border-t border-border-subtle py-5">
    <h2 className="font-semibold">Comisiones de ventas</h2><p className="mt-1 text-sm text-text-secondary">Consultá el saldo y los pagos de tu organización a IdentifiKte. Esta cuenta se muestra por separado de la suscripción.</p>
    <button className="mt-3 rounded border border-border px-4 py-2 text-sm" onClick={() => setOpen(true)}>Ver cuenta de comisiones</button>
    <Dialog isOpen={open} onClose={() => setOpen(false)} title="Cuenta de comisiones" size="wide"><CommissionAccount organizationId="own" /></Dialog>
  </section>;
}
