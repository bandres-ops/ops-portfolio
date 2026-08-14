import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Clock } from 'lucide-react';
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

  if (!user || !showModal) return null;

  // Formatear tiempo mm:ss
  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[rgba(5,10,9,0.64)] backdrop-blur-[4px]" />
      
      <div 
        role="dialog" 
        aria-modal="true"
        className="relative bg-surface border border-border rounded-[20px] p-7 md:p-9 w-[calc(100%-32px)] max-w-[440px] shadow-2xl font-sans"
      >
        <div className="w-12 h-12 bg-[#063C2D] rounded-full flex items-center justify-center mx-auto mb-5">
          <Clock className="text-brand-primary w-6 h-6" />
        </div>
        
        <h2 className="text-text-primary font-bold text-xl text-center mb-2">
          Tu sesión está por expirar
        </h2>
        
        <p className="text-text-secondary text-sm text-center mb-6">
          Detectamos que no hubo actividad durante un tiempo.
        </p>

        <div className="flex justify-center mb-6">
          <div className={`font-mono text-5xl font-semibold transition-colors duration-300 ${timeLeft <= 10 ? 'text-danger' : timeLeft <= 20 ? 'text-warning' : 'text-text-primary'}`}>
            {formatTime(timeLeft)}
          </div>
        </div>

        <p className="text-text-primary font-medium text-center mb-8">
          ¿Querés mantener tu sesión abierta?
        </p>

        <div className="flex flex-col-reverse md:flex-row gap-3 md:gap-4 w-full">
          <button 
            onClick={handleLogout}
            className="flex-1 h-[44px] rounded-[10px] bg-transparent hover:bg-[#25292B] border border-[#3A4043] text-[#C8D0D2] transition-colors text-sm font-semibold flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#00E887]"
          >
            Cerrar sesión
          </button>
          <button 
            onClick={handleContinue}
            autoFocus
            className="flex-1 h-[44px] rounded-[10px] bg-[#00E887] hover:bg-[#00D079] text-text-on-brand transition-colors text-sm font-semibold flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#1D2022] focus:ring-[#00E887]"
          >
            Continuar trabajando
          </button>
        </div>
      </div>
    </div>
  );
}
