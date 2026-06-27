import { Share2, Download, QrCode } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import { EmptyState } from '../components/ui/EmptyState';

export default function Wallet() {
  const { user } = useAuth();
  
  const activeReg = user?.Registrations?.[0]; // Get the first active ticket

  return (
    <MobileShell>
      {!activeReg ? (
        <EmptyState 
          icon={QrCode}
          title="Sin Entradas Activas"
          message="No tienes ningún código QR para mostrar en este momento. Compra o solicita una entrada para ver tu código de acceso."
        />
      ) : (
        <>
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <h2 style={{ fontSize: '18px', color: 'var(--text-soft)' }}>Tu Entrada</h2>
            <h1 style={{ fontSize: '28px', color: 'var(--text)', marginBottom: '8px' }}>{activeReg.Event?.name || 'Evento'}</h1>
            <div style={{ display: 'inline-block', background: 'var(--primary)', color: 'white', padding: '4px 12px', borderRadius: '16px', fontSize: '12px', fontWeight: 700 }}>
              {activeReg.status.toUpperCase()}
            </div>
          </div>

          <div className="qr-card" style={{ marginBottom: '32px', boxShadow: '0 20px 40px rgba(255,255,255,0.1)' }}>
            <div style={{ marginBottom: '24px' }}>
              <h2 style={{ fontSize: '24px', fontWeight: 800 }}>Muestra este código</h2>
              <p style={{ color: '#666', fontSize: '14px' }}>Mantén el brillo al máximo</p>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
              <QRCodeSVG value={activeReg.id} size={220} level="H" includeMargin={true} />
            </div>

            <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '2px dashed #ccc' }}>
              <p style={{ fontSize: '16px', fontWeight: 600, color: '#333' }}>{user?.fullName || 'Asistente'}</p>
              <p style={{ fontSize: '14px', color: '#666' }}>ID: {activeReg.id.slice(0, 13).toUpperCase()}</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <button style={{ flex: 1, padding: '16px', background: 'var(--surface-glass-dark)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '16px', fontWeight: 600 }}>
              <Share2 size={20} /> Compartir
            </button>
            <button style={{ flex: 1, padding: '16px', background: 'var(--surface-glass-dark)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '16px', fontWeight: 600 }}>
              <Download size={20} /> Guardar
            </button>
          </div>
        </>
      )}
    </MobileShell>
  );
}
