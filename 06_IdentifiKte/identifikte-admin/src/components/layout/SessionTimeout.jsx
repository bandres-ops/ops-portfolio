import { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Clock3, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

// Constantes de tiempo
const INACTIVITY_TIMEOUT = 19 * 60 * 1000; // 19 minutos antes de mostrar modal
const MODAL_COUNTDOWN = 60; // 60 segundos de cuenta regresiva

export function SessionTimeout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [showModal, setShowModal] = useState(false);
  const [timeLeft, setTimeLeft] = useState(MODAL_COUNTDOWN);
  const lastActivityRef = useRef(Date.now());
  const intervalRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const channelRef = useRef(null);
  const modalRef = useRef(null);
  const continueButtonRef = useRef(null);

  // Inicializar BroadcastChannel para sincronizar entre pestañas
  useEffect(() => {
    if (!user) return;
    
    channelRef.current = new BroadcastChannel('identifikte_session');
    
    channelRef.current.onmessage = (event) => {
      if (event.data.type === 'ACTIVITY') {
        // Otra pestaña reportó actividad, reseteamos el reloj
        lastActivityRef.current = Date.now();
        if (showModal) {
          setShowModal(false);
          setTimeLeft(MODAL_COUNTDOWN);
        }
      }
    };

    return () => {
      channelRef.current?.close();
    };
  }, [user, showModal]);

  // Manejar actividad local
  const updateActivity = useCallback(() => {
    if (showModal) return; // Si el modal está abierto, solo los botones pueden salvar la sesión
    
    const now = Date.now();
    // Throttle para no enviar mensajes al channel por cada pixel que se mueve el mouse
    if (now - lastActivityRef.current > 1000) {
      lastActivityRef.current = now;
      channelRef.current?.postMessage({ type: 'ACTIVITY' });
    }
  }, [showModal]);

  // Escuchar eventos de usuario
  useEffect(() => {
    if (!user) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    
    events.forEach(event => {
      window.addEventListener(event, updateActivity, { passive: true });
    });

    return () => {
      events.forEach(event => {
        window.removeEventListener(event, updateActivity);
      });
    };
  }, [user, updateActivity]);

  // Chequeo principal de inactividad
  useEffect(() => {
    if (!user || showModal) return;

    intervalRef.current = setInterval(() => {
      const now = Date.now();
      if (now - lastActivityRef.current >= INACTIVITY_TIMEOUT) {
        setShowModal(true);
      }
    }, 10000); // Chequear cada 10 segundos

    return () => clearInterval(intervalRef.current);
  }, [user, showModal]);

  // Cuenta regresiva del modal
  useEffect(() => {
    if (!showModal) return;

    setTimeLeft(MODAL_COUNTDOWN);

    countdownIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(countdownIntervalRef.current);
          logout(); // El tiempo se acabó, cerrar sesión
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdownIntervalRef.current);
  }, [showModal, logout]);

  const handleContinue = () => {
    setShowModal(false);
    setTimeLeft(MODAL_COUNTDOWN);
    lastActivityRef.current = Date.now();
    channelRef.current?.postMessage({ type: 'ACTIVITY' });
    toast.success('Sesión renovada', { duration: 2000 });
  };

  const handleLogout = () => {
    logout();
  };

  // Mantener la interacción dentro del aviso mientras la sesión está por vencer.
  useEffect(() => {
    if (!showModal) return;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => continueButtonRef.current?.focus(), 0);
    const handleKeyDown = (event) => {
      if (event.key !== 'Tab' || !modalRef.current) return;

      const focusable = Array.from(modalRef.current.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ));
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !modalRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modalRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [showModal]);

  if (!user || !showModal) return null;

  // Formatear tiempo mm:ss
  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const progress = Math.max(0, Math.min(100, (timeLeft / MODAL_COUNTDOWN) * 100));
  const urgent = timeLeft <= 10;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-[rgba(3,9,8,0.82)] backdrop-blur-[2px]" aria-hidden="true" />
      
      <div 
        ref={modalRef}
        role="dialog" 
        aria-modal="true"
        aria-labelledby="session-timeout-title"
        aria-describedby="session-timeout-description"
        tabIndex={-1}
        className="relative w-full max-w-[600px] overflow-hidden rounded-xl border border-border-strong bg-surface px-6 pb-7 pt-8 shadow-2xl outline-none sm:px-10 sm:pb-9 sm:pt-9"
      >
        <button
          type="button"
          onClick={handleContinue}
          aria-label="Cerrar y seguir trabajando"
          className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:right-5 sm:top-5"
        >
          <X size={22} aria-hidden="true" />
        </button>

        <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-brand-primary/10 bg-brand-primary/10 text-brand-primary">
          <Clock3 className="h-10 w-10" strokeWidth={1.8} aria-hidden="true" />
          <span className="absolute bottom-[15px] right-[13px] flex h-6 w-6 items-center justify-center rounded-full bg-brand-primary text-text-on-brand ring-2 ring-surface">
            <ShieldCheck size={14} strokeWidth={2.5} aria-hidden="true" />
          </span>
        </div>
        
        <h2 id="session-timeout-title" className="text-center text-2xl font-bold tracking-tight text-text-primary">
          Tu sesión vence pronto
        </h2>
        
        <p id="session-timeout-description" className="mt-2 text-center text-base leading-6 text-text-secondary">
          Por seguridad, vamos a cerrar la sesión por inactividad.
        </p>

        <div className="mt-8">
          <div className="mb-2.5 flex items-center justify-between gap-4 text-sm sm:text-base">
            <span className="font-medium text-text-secondary">Tiempo restante</span>
            <span className={`font-semibold tabular-nums ${urgent ? 'text-danger' : 'text-text-primary'}`} aria-label={`${timeLeft} segundos restantes`}>
              {formatTime(timeLeft)}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Tiempo restante de la sesión"
            aria-valuemin={0}
            aria-valuemax={MODAL_COUNTDOWN}
            aria-valuenow={timeLeft}
            className="h-3 overflow-hidden rounded-full bg-input-background ring-1 ring-border-subtle"
          >
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-500 ease-linear ${urgent ? 'bg-danger' : 'bg-brand-primary'}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2.5 text-sm text-text-secondary">
          <LockKeyhole size={18} className="shrink-0 text-text-primary" aria-hidden="true" />
          <p>Guardamos tus cambios antes de cerrar sesión.</p>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <button 
            type="button"
            onClick={handleLogout}
            className="flex min-h-12 items-center justify-center rounded-lg border border-border-strong bg-transparent px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            Cerrar sesión ahora
          </button>
          <button 
            ref={continueButtonRef}
            type="button"
            onClick={handleContinue}
            className="flex min-h-12 items-center justify-center rounded-lg border border-brand-primary bg-brand-primary px-5 text-sm font-bold text-text-on-brand transition-[filter,box-shadow] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Seguir trabajando
          </button>
        </div>
      </div>
    </div>
  );
}
