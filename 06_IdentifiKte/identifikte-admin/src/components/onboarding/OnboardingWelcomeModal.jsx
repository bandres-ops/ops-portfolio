import React from 'react';
import { useOnboarding } from '../../context/OnboardingContext';
import { useNavigate } from 'react-router-dom';

export default function OnboardingWelcomeModal() {
  const { showWelcome, startOnboarding, dismissWelcome } = useOnboarding();
  const navigate = useNavigate();

  if (!showWelcome) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-background border border-white/10 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="p-8 text-center">
          <div className="flex justify-center mb-6">
            <img src="/identifikte-isotipo.svg" alt="Identifikte Logo" className="w-16 h-16 object-contain" />
          </div>
          <h2 className="text-2xl font-black text-text-primary tracking-tight mb-2">
            ¡Bienvenido a Identifikte!
          </h2>
          <p className="text-text-secondary mb-8 leading-relaxed">
            Te guiaremos paso a paso para configurar la identidad de tu organización y lanzar tu primer evento con éxito. ¿Comenzamos?
          </p>
          
          <div className="space-y-3">
            <button
              onClick={() => {
                startOnboarding();
                navigate('/settings/identity');
              }}
              className="w-full py-3 px-4 bg-[#00E887] hover:bg-[#00c572] text-text-on-brand rounded-lg font-bold transition-colors"
            >
              Comenzar guía
            </button>
            <button
              onClick={() => dismissWelcome(false)}
              className="w-full py-3 px-4 bg-white/[0.04] hover:bg-white/[0.08] text-text-primary rounded-lg font-medium transition-colors"
            >
              Ahora no
            </button>
            <button
              onClick={() => dismissWelcome(true)}
              className="w-full py-2 text-sm text-text-secondary hover:text-white transition-colors"
            >
              No volver a mostrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
