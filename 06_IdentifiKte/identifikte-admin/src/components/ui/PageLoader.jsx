import React from 'react';
// Logo import removed, using public path

export const PageLoader = ({ text = "Cargando..." }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] h-full w-full p-8 bg-surface-base">
      <div className="relative flex items-center justify-center w-20 h-20 mb-6">
        {/* Anillo exterior animado */}
        <div className="absolute inset-0 rounded-full border-t-2 border-brand-green animate-spin opacity-80" style={{ animationDuration: '1.5s' }}></div>
        <div className="absolute inset-2 rounded-full border-b-2 border-l-2 border-brand-green/40 animate-spin opacity-60" style={{ animationDuration: '2s', animationDirection: 'reverse' }}></div>
        
        {/* Logo pulsando en el centro (Recortado para mostrar solo el símbolo) */}
        <div className="w-12 h-12 overflow-hidden flex items-center justify-start animate-pulse z-10 drop-shadow-lg mix-blend-screen">
          <img 
            src="/logo-identifikte.png" 
            alt="IdentifiKte Loading" 
            className="h-12 w-auto max-w-none object-cover object-left" 
          />
        </div>
      </div>
      <p className="text-xs font-bold text-text-secondary tracking-widest uppercase animate-pulse">{text}</p>
    </div>
  );
};
