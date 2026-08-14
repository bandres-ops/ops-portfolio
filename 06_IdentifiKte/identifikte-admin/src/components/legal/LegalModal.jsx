import React, { useState, useEffect } from 'react';
import TermsContent from './TermsContent';
import PrivacyContent from './PrivacyContent';
import { X } from 'lucide-react';
import { Button } from '../ui/Button';

export default function LegalModal({ isOpen, onClose, defaultTab = 'terms', onAccept, showAcceptButton = false }) {
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-[#151719] border border-border-strong rounded-2xl w-full max-w-4xl h-[95vh] sm:h-[90vh] flex flex-col shadow-2xl relative overflow-hidden">
        
        {/* Header con Pestañas y Botón Cerrar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border-strong px-2 sm:px-4 pt-2 sm:pt-4 bg-[#151719] shrink-0 gap-2 sm:gap-0">
          <div className="flex gap-2 sm:gap-4 overflow-x-auto custom-scrollbar no-scrollbar w-full sm:w-auto pr-8 sm:pr-0">
            <button
              onClick={() => setActiveTab('terms')}
              className={`pb-3 px-2 text-sm sm:text-base font-semibold transition-colors border-b-2 whitespace-nowrap ${
                activeTab === 'terms' 
                  ? 'border-[#00E887] text-[#00E887]' 
                  : 'border-transparent text-[#929A9D] hover:text-[#F4F6F5]'
              }`}
            >
              Términos y Condiciones
            </button>
            <button
              onClick={() => setActiveTab('privacy')}
              className={`pb-3 px-2 text-sm sm:text-base font-semibold transition-colors border-b-2 whitespace-nowrap ${
                activeTab === 'privacy' 
                  ? 'border-[#00E887] text-[#00E887]' 
                  : 'border-transparent text-[#929A9D] hover:text-[#F4F6F5]'
              }`}
            >
              Política de Privacidad
            </button>
          </div>
          
          <button 
            onClick={onClose}
            className="absolute sm:relative top-2 right-2 sm:top-auto sm:right-auto p-2 text-[#929A9D] hover:text-[#F4F6F5] hover:bg-white/5 rounded-lg transition-colors sm:mb-3"
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Contenido scrolleable */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#151719]">
          {activeTab === 'terms' ? <TermsContent /> : <PrivacyContent />}
        </div>

        {/* Footer con acciones */}
        <div className="p-3 sm:p-4 border-t border-border-strong bg-[#151719] flex justify-end shrink-0 gap-3">
          {showAcceptButton ? (
            <>
              <Button variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
                Cerrar
              </Button>
              <Button variant="primary" onClick={() => { onAccept?.(); onClose(); }} className="flex-1 sm:flex-none">
                Aceptar y Continuar
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={onClose} className="w-full sm:w-auto">
              Entendido
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
