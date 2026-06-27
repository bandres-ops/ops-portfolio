import { Moon, Battery, Wifi, ShieldAlert } from 'lucide-react';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user } = useAuth();

  return (
    <MobileShell eventId={user?.eventId} eventName="Configuración">
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '24px', marginBottom: '16px' }}>Dispositivo</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Moon size={24} color="var(--primary)" />
              <span style={{ fontSize: '18px', fontWeight: 500 }}>Forzar Modo Oscuro</span>
            </div>
            <input type="checkbox" defaultChecked style={{ width: '28px', height: '28px' }} />
          </div>
          <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Battery size={24} color="var(--primary)" />
              <span style={{ fontSize: '18px', fontWeight: 500 }}>Ahorro de Batería</span>
            </div>
            <input type="checkbox" style={{ width: '28px', height: '28px' }} />
          </div>
        </div>
      </section>

      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '24px', marginBottom: '16px' }}>Conectividad</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Wifi size={24} color="var(--success)" />
              <span style={{ fontSize: '18px', fontWeight: 500 }}>Sincronización Offline</span>
            </div>
            <input type="checkbox" defaultChecked style={{ width: '28px', height: '28px' }} />
          </div>
        </div>
      </section>
      
      <section>
        <h2 style={{ fontSize: '24px', marginBottom: '16px', color: 'var(--danger)' }}>Peligro</h2>
        <div className="glass-card" style={{ border: '1px solid rgba(239, 68, 68, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', color: 'var(--danger)' }}>
            <ShieldAlert size={24} />
            <span style={{ fontSize: '18px', fontWeight: 600 }}>Borrar Caché Local</span>
          </div>
          <p style={{ color: 'var(--text-soft)', marginBottom: '16px', fontSize: '14px' }}>Esto eliminará las entradas cacheadas y requerirá conexión a internet para el próximo escaneo.</p>
          <button style={{ width: '100%', padding: '16px', background: 'var(--danger)', color: 'white', borderRadius: '12px', fontWeight: 600, fontSize: '16px' }}>Borrar Datos</button>
        </div>
      </section>
    </MobileShell>
  );
}
