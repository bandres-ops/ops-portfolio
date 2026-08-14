import React from 'react';
import { useOnboarding } from '../../context/OnboardingContext';
import { BrandLogo } from '../ui/BrandLogo';

export default function OnboardingWelcomeModal() {
  const { showWelcome, startOnboarding, dismissWelcome } = useOnboarding();

  if (!showWelcome) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-[#151719] border border-white/10 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="p-8 text-center">
          <div className="flex justify-center mb-6">
            <BrandLogo className="text-3xl" />
          </div>
          <h2 className="text-2xl font-black text-[#F4F6F5] tracking-tight mb-2">
            ¡Bienvenido a Identifikte!
          </h2>
          <p className="text-[#929A9D] mb-8 leading-relaxed">
            Te guiaremos paso a paso para configurar la identidad de tu organización y lanzar tu primer evento con éxito. ¿Comenzamos?
          </p>
          
          <div className="space-y-3">
            <button
              onClick={() => startOnboarding()}
              className="w-full py-3 px-4 bg-[#00E887] hover:bg-[#00c572] text-[#0B0D0E] rounded-lg font-bold transition-colors"
            >
              Comenzar guía
            </button>
            <button
              onClick={() => dismissWelcome(false)}
              className="w-full py-3 px-4 bg-white/[0.04] hover:bg-white/[0.08] text-[#F4F6F5] rounded-lg font-medium transition-colors"
            >
              Ahora no
            </button>
            <button
              onClick={() => dismissWelcome(true)}
              className="w-full py-2 text-sm text-[#929A9D] hover:text-white transition-colors"
            >
              No volver a mostrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
