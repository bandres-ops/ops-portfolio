import { useState, useEffect } from 'react';
import { CreditCard, Receipt, ReceiptText } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { getMyPayments } from '../services/attendeeService';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Card } from '../components/ui/Card';

export default function Payments() {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    let mounted = true;
    const fetchPayments = async () => {
      try {
        const data = await getMyPayments();
        if (mounted) setPayments(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchPayments();
    return () => { mounted = false; };
  }, []);

  return (
    <MobileShell>
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-text-primary">Pagos</h1>
      </header>

      <section className="mb-8">
        <h3 className="text-xl font-bold text-text-primary mb-4">Métodos de Pago</h3>
        <Card className="flex items-center gap-4 p-5">
          <div className="bg-surface-overlay p-3 rounded-xl text-brand-primary">
            <CreditCard size={24} />
          </div>
          <div>
            <h4 className="text-lg font-bold text-text-primary">MercadoPago</h4>
            <p className="text-text-secondary text-sm">Conectado (Pago Web)</p>
          </div>
        </Card>
      </section>

      <section>
        <h3 className="text-xl font-bold text-text-primary mb-4">Transacciones</h3>
        <div className="flex flex-col gap-3">
          {loading ? (
            <div className="flex flex-col gap-4">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : payments.length === 0 ? (
            <EmptyState 
              icon={ReceiptText} 
              title="Sin transacciones" 
              message="No has realizado ningún pago todavía." 
            />
          ) : (
            payments.map((p, i) => (
              <Card key={i} className="flex items-center justify-between p-4">
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-surface-overlay rounded-lg text-text-secondary">
                    <Receipt size={20} />
                  </div>
                  <div>
                    <h4 className="text-base font-semibold text-text-primary">Ticket Evento {p.eventId}</h4>
                    <p className="text-text-secondary text-xs mt-0.5">{new Date(p.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <strong className="text-lg font-mono font-black text-[#22c55e] animate-pulse">${p.amount}</strong>
              </Card>
            ))
          )}
        </div>
      </section>
    </MobileShell>
  );
}

