import { ReceiptText } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { EmptyState } from '../components/ui/EmptyState';

export default function Payments() {
  return (
    <MobileShell>
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-text-primary">Pagos</h1>
      </header>

      <section>
        <h3 className="text-xl font-bold text-text-primary mb-4">Transacciones</h3>
        <EmptyState
          icon={ReceiptText}
          title="Historial de pagos no disponible"
          message="Todavía no hay un servicio de pagos del participante vinculado a tus registros propios. Puedes consultar el estado de pago desde Mis eventos."
        />
      </section>
    </MobileShell>
  );
}

