import { useState, useEffect } from 'react';
import { CreditCard, Receipt, ReceiptText } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { getMyPayments } from '../services/attendeeService';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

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
      <header style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '28px' }}>Pagos</h1>
      </header>

      <section style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Métodos de Pago</h3>
        <div className="glass-card" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ background: 'var(--surface)', padding: '12px', borderRadius: '12px' }}>
            <CreditCard size={24} color="var(--primary)" />
          </div>
          <div>
            <h4 style={{ fontSize: '18px' }}>MercadoPago</h4>
            <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>Conectado (Web Checkout)</p>
          </div>
        </div>
      </section>

      <section>
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Transacciones</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {loading ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : payments.length === 0 ? (
            <EmptyState 
              icon={ReceiptText} 
              title="Sin transacciones" 
              message="No has realizado ningún pago todavía." 
            />
          ) : (
            payments.map((p, i) => (
              <div key={i} className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <Receipt size={20} color="var(--text-soft)" />
                  <div>
                    <h4 style={{ fontSize: '16px' }}>Ticket Evento {p.eventId}</h4>
                    <p style={{ color: 'var(--text-soft)', fontSize: '12px' }}>{new Date(p.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <strong style={{ fontSize: '16px' }}>${p.amount}</strong>
              </div>
            ))
          )}
        </div>
      </section>
    </MobileShell>
  );
}
