import { CameraOff } from 'lucide-react';
import { Button } from '../ui/Button';
import { Loader } from '../ui/Loader';
export default function ScannerCameraSurface({ videoRef, cameraStatus, startCamera, processingRef }) {
  return (
    <div className="absolute inset-0 z-0 bg-black">
      <video
        ref={videoRef}
        className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
        playsInline
        muted
        autoPlay
      />
      {cameraStatus !== 'active' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center bg-[#121416] z-20">
          <div className="w-20 h-20 rounded-full bg-[#EF5B5B]/10 flex items-center justify-center mb-2">
            <CameraOff size={40} className="text-[#EF5B5B] opacity-90" />
          </div>
          <h3 className="text-xl font-bold tracking-wider text-[#F5F7F6]">Cámara inactiva</h3>
          <p className="text-sm text-[#A7AFAC] max-w-xs mb-4">
            No se detectaron permisos de cámara o hubo un error al iniciar.
          </p>
          <Button onClick={() => startCamera()} variant="primary" className="min-h-[56px] w-full text-lg">
            Reintentar
          </Button>
        </div>
      )}

      {/* Scanner Guide Overlay */}
      <div className="absolute inset-0 pointer-events-none z-10 flex flex-col items-center justify-center pb-[10dvh]">
        <div className="relative w-[260px] h-[260px] md:w-[320px] md:h-[320px] rounded-3xl shadow-[0_0_0_9999px_rgba(18,20,22,0.85)] border-2 border-[#22B982]/20">
          {/* Corner brackets */}
          <div className="absolute top-[-2px] left-[-2px] w-12 h-12 border-t-4 border-l-4 border-[#22B982] rounded-tl-3xl" />
          <div className="absolute top-[-2px] right-[-2px] w-12 h-12 border-t-4 border-r-4 border-[#22B982] rounded-tr-3xl" />
          <div className="absolute bottom-[-2px] left-[-2px] w-12 h-12 border-b-4 border-l-4 border-[#22B982] rounded-bl-3xl" />
          <div className="absolute bottom-[-2px] right-[-2px] w-12 h-12 border-b-4 border-r-4 border-[#22B982] rounded-br-3xl" />

          {/* Laser / Loading */}
          {processingRef.current ? (
            <div className="absolute inset-0 flex items-center justify-center bg-[#22B982]/10 rounded-3xl">
              <Loader size={40} className="text-[#22B982]" decorative />
            </div>
          ) : (
            <div className="absolute top-0 left-4 right-4 h-0.5 bg-[#22B982]/80 shadow-[0_0_8px_#22B982] animate-[scan_2.5s_ease-in-out_infinite]" />
          )}
        </div>
        <div className="mt-8 flex flex-col items-center">
          {processingRef.current ? (
            <span className="text-sm font-semibold text-[#F5F7F6] tracking-wide px-4 py-2 bg-[#1A1E1F] rounded-full border border-[#30383A] animate-pulse">
              Procesando código...
            </span>
          ) : (
            <span className="text-sm font-semibold text-[#F5F7F6] tracking-wide px-4 py-2 bg-[#1A1E1F] rounded-full border border-[#30383A]">
              Escaneando...
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
