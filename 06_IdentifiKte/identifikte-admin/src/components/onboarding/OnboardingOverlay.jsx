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
    description: 'Elige el plan ideal (Standard, Pro o Enterprise) según tus necesidades.',
    route: () => '/settings/billing',
    actionText: 'Elegir plan'
  },
  {
    step: 3,
    title: 'Conectar Mercado Pago',
    description: 'Conecta Mercado Pago para recibir los pagos de tus inscripciones de forma directa.',
    route: () => '/settings/integrations?tab=payments',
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
    title: 'Configurar inscripción',
    description: (user) => user?.eventId 
      ? 'Agrega campos personalizados para solicitar solo la información necesaria a los asistentes.' 
      : '⚠️ Debes crear un evento primero para poder configurar su formulario de registro.',
    route: (user) => user?.eventId ? `/event/${user.eventId}/public-page?tab=registration` : '/dashboard?action=create-event',
    actionText: (user) => user?.eventId ? 'Configurar formulario' : 'Crear un evento'
  },
  {
    step: 6,
    title: 'Agregar Staff',
    description: (user) => user?.eventId 
      ? 'Invita a tu equipo (Staff) para ayudarte con el control de accesos y la gestión operativa.' 
      : '⚠️ Debes crear un evento primero para poder asignarle staff.',
    route: (user) => user?.eventId ? `/event/${user.eventId}/staff` : '/dashboard?action=create-event',
    actionText: (user) => user?.eventId ? 'Invitar Staff' : 'Crear un evento'
  },
  {
    step: 7,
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
  
  const [targetRect, setTargetRect] = useState(null);
  const [popoverStyle, setPopoverStyle] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);

  const currentStepData = useMemo(() => STEPS.find(s => s.step === currentStep), [currentStep]);

  useEffect(() => {
    if (!isActive) return;
    
    const updatePosition = () => {
      // Check for modal
      setIsModalOpen(!!document.querySelector('[role="dialog"]'));
      const el = document.querySelector(`[data-tour="step-${currentStep}"]`);
      if (el) {
        const rect = el.getBoundingClientRect();
        // Solo actualizar si las medidas son válidas y están visibles
        if (rect.width > 0 && rect.height > 0) {
          setTargetRect({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            bottom: rect.bottom,
            right: rect.right
          });
          return;
        }
      }
      setTargetRect(null);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    
    const observer = new MutationObserver(updatePosition);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      observer.disconnect();
    };
  }, [isActive, currentStep]);

  useEffect(() => {
    if (!targetRect) {
      setPopoverStyle({
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        position: 'fixed'
      });
      return;
    }

    const PADDING = 16;
    const POPOVER_WIDTH = 380;
    const POPOVER_HEIGHT = 260; // aprox

    const spaceBelow = window.innerHeight - targetRect.bottom;
    const spaceRight = window.innerWidth - targetRect.right;
    const spaceLeft = targetRect.left;

    let style = { position: 'fixed', transform: 'none' };

    if (window.innerWidth < 768) {
       style = { bottom: '16px', left: '16px', right: '16px', position: 'fixed' };
    } else if (spaceRight > POPOVER_WIDTH + PADDING) {
      // Posición preferida: A la derecha
      style.top = Math.max(PADDING, targetRect.top);
      // Evitar que se caiga de la pantalla por abajo
      if (style.top + POPOVER_HEIGHT > window.innerHeight - PADDING) {
        style.top = window.innerHeight - POPOVER_HEIGHT - PADDING;
      }
      style.left = targetRect.right + PADDING;
    } else if (spaceLeft > POPOVER_WIDTH + PADDING) {
      // A la izquierda
      style.top = Math.max(PADDING, targetRect.top);
      if (style.top + POPOVER_HEIGHT > window.innerHeight - PADDING) {
        style.top = window.innerHeight - POPOVER_HEIGHT - PADDING;
      }
      style.left = targetRect.left - POPOVER_WIDTH - PADDING;
    } else if (spaceBelow > POPOVER_HEIGHT + PADDING) {
      // Abajo
      style.top = targetRect.bottom + PADDING;
      let left = targetRect.left + (targetRect.width / 2) - (POPOVER_WIDTH / 2);
      if (left < PADDING) left = PADDING;
      if (left + POPOVER_WIDTH > window.innerWidth - PADDING) {
        left = window.innerWidth - POPOVER_WIDTH - PADDING;
      }
      style.left = left;
    } else {
      // Fallback a centrado si no hay espacio real en ningún lado (ej: elemento gigante)
      style.top = '50%';
      style.left = '50%';
      style.transform = 'translate(-50%, -50%)';
    }
    
    setPopoverStyle(style);
  }, [targetRect]);

  const [actionLoading, setActionLoading] = useState(false);

  if (!isActive || !currentStepData || !user?.termsAccepted) return null;
  if (isModalOpen) return null; // Suspend onboarding visually if a modal is active

  const progress = (currentStep / STEPS.length) * 100;
  const isCompleted = completedSteps.includes(currentStep);

  const handleAction = async () => {
    if (currentStep === 7) {
      setIsCelebrating(true);
      setTimeout(() => {
        nextStep(); // this will complete and dismiss
        setIsCelebrating(false);
      }, 3000);
      return;
    }

    if (isCompleted && currentStep < STEPS.length) {
      const nextStepData = STEPS.find(s => s.step === currentStep + 1);
      nextStep();
      if (nextStepData && nextStepData.route) {
        const path = nextStepData.route(user);
        if (path) navigate(path);
      }
      return;
    }

    if (currentStep === 3) {
      try {
        setActionLoading(true);
        // Using dynamic import of api inside the component or relying on global/context api.
        // Wait, we need to import api at the top. Let's assume it's imported or we can just fetch.
        // Actually, I must ensure `api` is imported. Let's check imports.
        // We will just navigate to the route if api is not available, but let's try to add api import.
        const api = (await import('../../services/api')).default;
        const res = await api.get('/api/organization/billing/mercadopago/auth-url');
        if (res.data?.authUrl) {
          window.location.href = res.data.authUrl;
          return;
        }
      } catch (err) {
        console.error('Failed to get MP URL directly', err);
      } finally {
        setActionLoading(false);
      }
    }

    if (currentStep === 5 && window.location.pathname.includes('/public-page') && new URLSearchParams(window.location.search).get('tab') === 'registration') {
      window.dispatchEvent(new CustomEvent('save-form-schema'));
      return;
    }

    if (currentStep === 6 && window.location.pathname.includes('/staff')) {
      window.dispatchEvent(new CustomEvent('open-add-staff'));
      return;
    }

    if (currentStepData.route) {
      const path = currentStepData.route(user);
      if (path && window.location.pathname !== path && window.location.pathname + window.location.search !== path) {
        navigate(path);
      }
    }
  };

  const handleNextStep = () => {
    if (currentStep === STEPS.length) {
      handleAction();
      return;
    }
    const nextStepData = STEPS.find(s => s.step === currentStep + 1);
    nextStep();
    if (nextStepData && nextStepData.route) {
      const path = nextStepData.route(user);
      if (path) navigate(path);
    }
  };

  const handlePrevStep = () => {
    const prevStepData = STEPS.find(s => s.step === currentStep - 1);
    prevStep();
    if (prevStepData && prevStepData.route) {
      const path = prevStepData.route(user);
      if (path) navigate(path);
    }
  };

  return (
    <>
      {/* Target Highlight Overlay */}
      <div 
        className="fixed inset-0 z-onboarding-overlay pointer-events-none transition-all duration-300"
        style={{
          background: targetRect ? 'transparent' : 'rgba(0,0,0,0.3)',
        }}
      >
        {targetRect && (
          <div 
            className="absolute rounded-xl pointer-events-none transition-all duration-300"
            style={{
              top: targetRect.top - 8,
              left: targetRect.left - 8,
              width: targetRect.width + 16,
              height: targetRect.height + 16,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.4)',
            }}
          />
        )}
      </div>

      {/* Popover Panel */}
      <div 
        className="z-onboarding-tooltip-modal animate-in fade-in zoom-in-95 duration-300 w-[calc(100vw-2rem)] md:w-[380px]"
        style={{ ...popoverStyle, transition: 'top 0.3s, left 0.3s, transform 0.3s' }}
      >
        <div className="bg-background rounded-2xl shadow-2xl border border-white/10 overflow-hidden relative flex flex-col">
          
          {isCelebrating && (
            <div className="absolute inset-0 bg-background z-10 flex flex-col items-center justify-center animate-in fade-in zoom-in duration-300">
              <PartyPopper className="w-16 h-16 text-brand-primary mb-4 animate-bounce" />
              <h3 className="text-xl font-bold text-text-primary mb-2">¡Felicitaciones!</h3>
              <p className="text-text-secondary text-center px-4">Has completado la configuración inicial. ¡Éxitos con tu evento!</p>
            </div>
          )}

          {/* Progress bar */}
          <div className="h-1.5 w-full bg-white/5">
            <div 
              className="h-full bg-brand-primary transition-all duration-300" 
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-brand-primary animate-pulse"></div>
                <span className="text-xs font-bold text-brand-primary uppercase tracking-wider">
                  CONFIGURACIÓN GUIADA • {currentStep}/{STEPS.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button 
                  onClick={pauseOnboarding}
                  className="p-1.5 text-text-secondary hover:text-[#F4F6F5] hover:bg-white/10 rounded-lg transition-colors"
                  title="Pausar y ocultar guía (puedes retomarla luego)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <h3 className="text-lg font-bold text-text-primary mb-2 flex items-center gap-2 tracking-tight">
              {currentStepData.title}
              {isCompleted && <CheckCircle className="w-5 h-5 text-brand-primary" />}
            </h3>
            
            <p className="text-sm text-text-secondary mb-5 leading-relaxed">
              {typeof currentStepData.description === 'function' ? currentStepData.description(user) : currentStepData.description}
            </p>

            <div className="flex flex-col gap-3 mb-4">
              <button
                onClick={handleAction}
                disabled={actionLoading}
                className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-colors shadow-sm ${
                  isCompleted && currentStep < STEPS.length 
                    ? 'bg-transparent border-2 border-brand-primary text-brand-primary hover:bg-brand-primary/10' 
                    : 'bg-brand-primary hover:bg-brand-hover text-text-on-brand disabled:opacity-70'
                }`}
              >
                {actionLoading 
                  ? 'Cargando...' 
                  : (isCompleted && currentStep < STEPS.length ? '¡Listo! Ir al siguiente paso' : (typeof currentStepData.actionText === 'function' ? currentStepData.actionText(user) : currentStepData.actionText))
                }
              </button>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <button
                onClick={handlePrevStep}
                disabled={currentStep === 1}
                className="flex items-center gap-1 text-sm font-semibold text-text-secondary hover:text-[#F4F6F5] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
              
              <button
                onClick={handleNextStep}
                className="flex items-center gap-1 text-sm font-semibold text-text-primary hover:text-brand-primary transition-colors"
              >
                {currentStep === STEPS.length ? 'Finalizar' : 'Saltar paso'}
                {currentStep < STEPS.length && <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
