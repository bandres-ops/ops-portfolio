import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Clock } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

// Constantes de tiempo
const INACTIVITY_TIMEOUT = 19 * 60 * 1000; // 19 minutos antes de mostrar modal
const MODAL_COUNTDOWN = 60; // 60 segundos de cuenta regresiva

export function SessionTimeout() {
  const { user, logout } = useAuth();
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
      {/* Backdrop super oscuro para máximo contraste */}
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />
      
      {/* Modal Card, estilo oscuro de seguridad */}
      <div className="relative bg-[#0F0F0F] border border-green-900/30 rounded-2xl p-8 w-full max-w-md shadow-[0_0_50px_rgba(0,0,0,0.8)] text-center font-sans overflow-hidden">
        
        {/* Glow effect sutil arriba */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-1 bg-green-500/20 blur-md rounded-full" />
        
        <div className="flex flex-col items-center">
          <div className="w-12 h-12 bg-green-500/10 rounded-full flex items-center justify-center mb-4">
            <Clock className="text-green-500 w-6 h-6" />
          </div>
          
          <h2 className="text-white font-bold text-xl tracking-wide uppercase mb-1">Sesión por expirar</h2>
          <p className="text-green-500 text-xs font-semibold tracking-[0.2em] mb-8">Detección de inactividad</p>

          <div className="flex items-center justify-center space-x-2 text-white font-mono text-5xl mb-8">
            <span className="text-gray-500 text-3xl">⏱</span>
            <span>{formatTime(timeLeft)}</span>
          </div>

          <p className="text-gray-400 text-sm mb-2">Parece que has estado inactivo por un tiempo.</p>
          <p className="text-white font-medium mb-8">¿Deseas mantener tu sesión abierta?</p>

          <div className="flex items-center justify-center gap-4 w-full">
            <button 
              onClick={handleLogout}
              className="flex-1 py-3 px-4 rounded-xl border border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800/50 transition-all text-sm font-semibold tracking-wide uppercase"
            >
              Salir Ahora
            </button>
            <button 
              onClick={handleContinue}
              className="flex-1 py-3 px-4 rounded-xl bg-green-600 hover:bg-green-500 text-white transition-all text-sm font-bold tracking-wide shadow-[0_0_20px_rgba(22,163,74,0.3)] hover:shadow-[0_0_30px_rgba(22,163,74,0.5)]"
            >
              Seguir Aquí
            </button>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-gray-800/50">
          <p className="text-gray-600 text-[10px] uppercase tracking-widest font-semibold flex justify-center items-center gap-1">
            Protocolo de Seguridad <BrandLogo />
          </p>
        </div>
      </div>
    </div>
  );
}
