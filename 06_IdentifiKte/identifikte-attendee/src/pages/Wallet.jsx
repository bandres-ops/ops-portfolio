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
        <div className="flex flex-col items-center">
          <div className="text-center mb-8">
            <h2 className="text-lg text-text-secondary">Tu Entrada</h2>
            <h1 className="text-3xl font-bold text-text-primary mb-2">{activeReg.Event?.name || 'Evento'}</h1>
            <div className="inline-block bg-brand-primary text-text-inverse px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              {activeReg.status}
            </div>
          </div>

          <div className="w-full max-w-sm bg-surface-elevated text-text-primary border border-border-default rounded-3xl p-6 shadow-2xl mb-8">
            <div className="mb-6 text-center">
              <h2 className="text-2xl font-black">Muestra este código</h2>
              <p className="text-text-secondary text-sm font-medium mt-1">Mantén el brillo al máximo</p>
            </div>
            
            <div className="flex justify-center mb-6 p-4 bg-white rounded-2xl">
              <QRCodeSVG value={activeReg.id} size={220} level="H" includeMargin={false} />
            </div>

            <div className="mt-6 pt-6 border-t-2 border-dashed border-border-strong text-center">
              <p className="text-lg font-bold text-text-primary">{user?.fullName || 'Asistente'}</p>
              <p className="text-sm font-mono text-text-secondary mt-1">ID: {activeReg.id.slice(0, 13).toUpperCase()}</p>
            </div>
          </div>

          <div className="flex w-full max-w-sm gap-4">
            <button className="flex-1 p-4 bg-surface-overlay hover:bg-surface-sunken transition-colors rounded-2xl flex items-center justify-center gap-2 text-base font-semibold" aria-label="Compartir entrada">
              <Share2 size={20} /> Compartir
            </button>
            <button className="flex-1 p-4 bg-surface-overlay hover:bg-surface-sunken transition-colors rounded-2xl flex items-center justify-center gap-2 text-base font-semibold" aria-label="Guardar entrada">
              <Download size={20} /> Guardar
            </button>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
