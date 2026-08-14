import React, { useMemo } from 'react';
import { useOnboarding } from '../../context/OnboardingContext';
import { useNavigate } from 'react-router-dom';
import { X, ChevronRight, ChevronLeft, CheckCircle, Info } from 'lucide-react';

const STEPS = [
  {
    step: 1,
    title: 'Identidad Visual',
    description: 'Personaliza el logo, los colores y la identidad de tu organización.',
    route: '/settings/branding',
    actionText: 'Configurar ahora'
  },
  {
    step: 2,
    title: 'Seleccionar Plan',
    description: 'Elige el plan ideal (Starter, Pro, Business o Enterprise) según tus necesidades.',
    route: '/settings/billing',
    actionText: 'Elegir plan'
  },
  {
    step: 3,
    title: 'Conectar Mercado Pago',
    description: 'Conecta Mercado Pago para recibir los pagos de tus inscripciones de forma directa.',
    route: '/settings/billing',
    actionText: 'Conectar'
  },
  {
    step: 4,
    title: 'Crear Primer Evento',
    description: 'Completa la información básica como nombre, fecha y ubicación.',
    route: '/events/new',
    actionText: 'Crear evento'
  },
  {
    step: 5,
    title: 'Configurar Entradas',
    description: 'Crea tickets, define precios y configura los cupos disponibles.',
    route: '/events', // We send to events list if they don't have one active, otherwise they'd be inside an event.
    actionText: 'Ir a Eventos'
  },
  {
    step: 6,
    title: 'Configurar Formulario',
    description: 'Agrega campos personalizados para solicitar solo la información necesaria a los asistentes.',
    route: '/events',
    actionText: 'Ver Eventos'
  },
  {
    step: 7,
    title: 'Agregar Staff',
    description: 'Invita a tu equipo (Staff) para ayudarte con el control de accesos y la gestión operativa.',
    route: '/settings/team', // Assuming team settings is here, adjust if needed
    actionText: 'Invitar Staff'
  },
  {
    step: 8,
    title: '¡Todo listo para publicar!',
    description: 'Revisa que todo esté correcto antes de compartir el enlace público de tu evento.',
    route: '/',
    actionText: 'Finalizar guía'
  }
];

export default function OnboardingOverlay() {
  const { isActive, currentStep, completedSteps, nextStep, prevStep, pauseOnboarding, dismissOnboarding } = useOnboarding();
  const navigate = useNavigate();

  const currentStepData = useMemo(() => STEPS.find(s => s.step === currentStep), [currentStep]);

  if (!isActive || !currentStepData) return null;

  const progress = (currentStep / STEPS.length) * 100;
  const isCompleted = completedSteps.includes(currentStep);

  const handleAction = () => {
    if (currentStepData.route) {
      navigate(currentStepData.route);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 md:bottom-8 md:right-8 z-50 animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 w-[calc(100vw-2rem)] md:w-96 overflow-hidden">
        {/* Progress bar */}
        <div className="h-1.5 w-full bg-gray-100 dark:bg-gray-700">
          <div 
            className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300" 
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              Paso {currentStep} de {STEPS.length}
            </span>
            <div className="flex items-center gap-1">
              <button 
                onClick={pauseOnboarding}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                title="Pausar guía (puedes retomarla luego)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
            {currentStepData.title}
            {isCompleted && <CheckCircle className="w-5 h-5 text-green-500" />}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
            {currentStepData.description}
          </p>

          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={handleAction}
              className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {currentStepData.actionText}
            </button>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={prevStep}
              disabled={currentStep === 1}
              className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              Anterior
            </button>
            
            <button
              onClick={nextStep}
              className="flex items-center gap-1 text-sm font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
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
