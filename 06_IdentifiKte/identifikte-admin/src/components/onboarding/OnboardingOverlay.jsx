import React, { useMemo, useState, useEffect } from 'react';
import { useOnboarding } from '../../context/OnboardingContext';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { X, ChevronRight, ChevronLeft, CheckCircle, PartyPopper } from 'lucide-react';

const STEPS = [
  {
    step: 1,
    title: 'Identidad Visual',
    description: 'Personaliza el logo, los colores y la identidad de tu organización.',
    route: () => '/settings/identity',
    actionText: 'Configurar ahora'
  },
  {
    step: 2,
    title: 'Seleccionar Plan',
    description: 'Elige el plan ideal (Starter, Pro, Business o Enterprise) según tus necesidades.',
    route: () => '/settings/billing',
    actionText: 'Elegir plan'
  },
  {
    step: 3,
    title: 'Conectar Mercado Pago',
    description: 'Conecta Mercado Pago para recibir los pagos de tus inscripciones de forma directa.',
    route: () => '/settings/billing#mercadopago',
    actionText: 'Conectar'
  },
  {
    step: 4,
    title: 'Crear Primer Evento',
    description: 'Completa la información básica como nombre, fecha y ubicación.',
    route: () => '/dashboard?action=create-event',
    actionText: 'Crear evento'
  },
  {
    step: 5,
    title: 'Configurar Entradas',
    description: 'Crea tickets, define precios y configura los cupos disponibles.',
    route: (user) => user?.eventId ? `/event/${user.eventId}/settings` : '/dashboard',
    actionText: 'Ir al evento'
  },
  {
    step: 6,
    title: 'Configurar Formulario',
    description: 'Agrega campos personalizados para solicitar solo la información necesaria a los asistentes.',
    route: (user) => user?.eventId ? `/event/${user.eventId}/forms` : '/dashboard',
    actionText: 'Configurar formulario'
  },
  {
    step: 7,
    title: 'Agregar Staff',
    description: 'Invita a tu equipo (Staff) para ayudarte con el control de accesos y la gestión operativa.',
    route: (user) => user?.eventId ? `/event/${user.eventId}/staff` : '/dashboard',
    actionText: 'Invitar Staff'
  },
  {
    step: 8,
    title: '¡Todo listo para publicar!',
    description: 'Revisa que todo esté correcto antes de compartir el enlace público de tu evento.',
    route: () => null,
    actionText: 'Finalizar'
  }
];

export default function OnboardingOverlay() {
  const { isActive, currentStep, completedSteps, nextStep, prevStep, pauseOnboarding } = useOnboarding();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isCelebrating, setIsCelebrating] = useState(false);

  const currentStepData = useMemo(() => STEPS.find(s => s.step === currentStep), [currentStep]);

  if (!isActive || !currentStepData) return null;

  const progress = (currentStep / STEPS.length) * 100;
  const isCompleted = completedSteps.includes(currentStep);

  const handleAction = () => {
    if (currentStep === 8) {
      setIsCelebrating(true);
      setTimeout(() => {
        nextStep(); // this will complete and dismiss
        setIsCelebrating(false);
      }, 3000);
      return;
    }

    if (currentStepData.route) {
      const path = currentStepData.route(user);
      if (path) navigate(path);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 md:bottom-8 md:right-8 z-[100] animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div className="bg-white dark:bg-[#151719] rounded-2xl shadow-2xl border border-gray-100 dark:border-white/10 w-[calc(100vw-2rem)] md:w-96 overflow-hidden relative">
        
        {isCelebrating && (
          <div className="absolute inset-0 bg-[#151719] z-10 flex flex-col items-center justify-center animate-in fade-in zoom-in duration-300">
            <PartyPopper className="w-16 h-16 text-[#00E887] mb-4 animate-bounce" />
            <h3 className="text-xl font-bold text-white mb-2">¡Felicitaciones!</h3>
            <p className="text-[#929A9D] text-center px-4">Has completado la configuración inicial. ¡Éxitos con tu evento!</p>
          </div>
        )}

        {/* Progress bar */}
        <div className="h-1.5 w-full bg-gray-100 dark:bg-white/10">
          <div 
            className="h-full bg-blue-600 dark:bg-[#00E887] transition-all duration-300" 
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-blue-600 dark:text-[#00E887] uppercase tracking-wider">
              Paso {currentStep} de {STEPS.length}
            </span>
            <div className="flex items-center gap-1">
              <button 
                onClick={pauseOnboarding}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors"
                title="Pausar guía (puedes retomarla luego)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <h3 className="text-lg font-bold text-gray-900 dark:text-[#F4F6F5] mb-2 flex items-center gap-2">
            {currentStepData.title}
            {isCompleted && <CheckCircle className="w-5 h-5 text-[#00E887]" />}
          </h3>
          <p className="text-sm text-gray-600 dark:text-[#929A9D] mb-5">
            {currentStepData.description}
          </p>

          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={handleAction}
              className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-[#00E887] dark:hover:bg-[#00c572] dark:text-[#0B0D0E] text-white rounded-lg text-sm font-bold transition-colors"
            >
              {currentStepData.actionText}
            </button>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-white/10">
            <button
              onClick={prevStep}
              disabled={currentStep === 1}
              className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-[#929A9D] dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Anterior
            </button>
            
            <button
              onClick={nextStep}
              className="flex items-center gap-1 text-sm font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-[#00E887] transition-colors"
            >
              {currentStep === STEPS.length ? 'Finalizar' : 'Siguiente'}
              {currentStep < STEPS.length && <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
