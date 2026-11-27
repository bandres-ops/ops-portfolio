import { RefreshCw } from 'lucide-react';
import { WifiOff } from 'lucide-react';
import { ShieldAlert } from 'lucide-react';
import { MapPin } from 'lucide-react';
import { Flashlight } from 'lucide-react';
import { FlashlightOff } from 'lucide-react';
import { SwitchCamera } from 'lucide-react';
import { LogOut } from 'lucide-react';
export default function ScannerToolbar({
  offlineScannerStatus,
  prepareOfflineScanner,
  navigator,
  offlineSyncing,
  setIncidentDialogOpen,
  gpsEntitlementStatus,
  gpsAllowed,
  locationStatus,
  startGPS,
  torchSupported,
  toggleTorch,
  torchEnabled,
  toggleCamera,
  logout,
}) {
  return (
    <div className="absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-4 pointer-events-auto bg-gradient-to-b from-[#121416]/90 to-transparent">
      <div className="flex items-center bg-[#1A1E1F]/80 backdrop-blur-md py-2 px-4 rounded-full border border-[#30383A]">
        <img src="/identifikte-logo-blanco.svg" alt="IDENTIFIKTE" className="h-4 w-auto object-contain" />
      </div>

      <div className="flex items-center gap-2">
        {offlineScannerStatus?.supported && (
          <button
            onClick={() => void prepareOfflineScanner()}
            className={`flex h-10 items-center gap-2 rounded-full border px-3 text-xs font-bold backdrop-blur-md transition-all ${
              navigator.onLine
                ? 'border-[#22B982]/30 bg-[#22B982]/15 text-[#22B982]'
                : 'border-[#F0A51B]/40 bg-[#F0A51B]/15 text-[#F0A51B]'
            }`}
            aria-label="Comprobar conexión del escáner"
            title={
              navigator.onLine
                ? 'Los carnets y las entregas de kits requieren verificación con el servidor.'
                : 'Conectá el dispositivo para validar carnets o entregar kits.'
            }
          >
            {offlineSyncing ? <RefreshCw size={15} className="animate-spin" /> : <WifiOff size={15} />}
            <span className="hidden sm:inline">
              {navigator.onLine ? 'Verificación en línea' : 'Conexión requerida'}
            </span>
          </button>
        )}
        <button
          onClick={() => setIncidentDialogOpen(true)}
          className="flex items-center gap-2 rounded-full border border-[#EF5B5B]/50 bg-[#EF5B5B]/15 px-3 py-2 text-sm font-bold text-[#FF7979] backdrop-blur-md transition-all hover:bg-[#EF5B5B]/25"
          aria-label="Reportar incidente"
          title="Reportar incidente"
        >
          <ShieldAlert size={17} />
          <span className="hidden sm:inline">Incidente</span>
        </button>
        {gpsEntitlementStatus === 'ready' && gpsAllowed && (
          <button
            onClick={() => {
              if (locationStatus !== 'success' && locationStatus !== 'loading') {
                startGPS();
              }
            }}
            className={`flex items-center justify-center w-10 h-10 rounded-full backdrop-blur-md transition-all border ${
              locationStatus === 'success'
                ? 'bg-[#22B982]/20 text-[#22B982] border-[#22B982]/30'
                : locationStatus === 'error'
                ? 'bg-[#EF5B5B]/20 text-[#EF5B5B] border-[#EF5B5B]/30'
                : locationStatus === 'loading'
                ? 'bg-[#F0A51B]/20 text-[#F0A51B] border-[#F0A51B]/30'
                : 'bg-[#1A1E1F]/80 text-[#F5F7F6]/60 border-[#30383A]'
            }`}
            aria-label={`Estado GPS: ${
              locationStatus === 'success'
                ? 'activo'
                : locationStatus === 'offline'
                ? 'sin conexion'
                : locationStatus
            }`}
            title={`GPS: ${
              locationStatus === 'success'
                ? 'activo'
                : locationStatus === 'offline'
                ? 'sin conexion, guardando para reintento'
                : locationStatus
            }`}
          >
            <MapPin size={18} className={locationStatus === 'loading' ? 'animate-pulse' : ''} />
          </button>
        )}

        {torchSupported && (
          <button
            onClick={toggleTorch}
            className={`w-10 h-10 flex items-center justify-center rounded-full backdrop-blur-md transition-all border ${
              torchEnabled
                ? 'bg-[#22B982]/20 text-[#22B982] border-[#22B982]/30'
                : 'bg-[#1A1E1F]/80 text-[#F5F7F6]/90 border-[#30383A]'
            }`}
            aria-label="Linterna"
          >
            {torchEnabled ? <Flashlight size={18} /> : <FlashlightOff size={18} />}
          </button>
        )}

        <button
          onClick={toggleCamera}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[#1A1E1F]/80 border border-[#30383A] backdrop-blur-md text-[#F5F7F6]/90 transition-all"
          aria-label="Cambiar Cámara"
        >
          <SwitchCamera size={18} />
        </button>

        <button
          onClick={() => logout()}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-[#1A1E1F]/80 border border-[#30383A] backdrop-blur-md text-[#F5F7F6]/90 transition-all"
          aria-label="Cerrar sesión"
        >
          <LogOut size={18} />
        </button>
      </div>
    </div>
  );
}
