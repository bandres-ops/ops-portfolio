import { CreditCard, Receipt } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';

export default function Payments() {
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
            <p style={{ color: 'var(--text-soft)', fontSize: '14px' }}>Conectado</p>
          </div>
        </div>
      </section>

      <section>
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Transacciones</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <Receipt size={20} color="var(--text-soft)" />
                <div>
                  <h4 style={{ fontSize: '16px' }}>Ticket Evento {i}</h4>
                  <p style={{ color: 'var(--text-soft)', fontSize: '12px' }}>10 Nov 2026</p>
                </div>
              </div>
              <strong style={{ fontSize: '16px' }}>$15,000</strong>
            </div>
          ))}
        </div>
      </section>
    </MobileShell>
  );
}
