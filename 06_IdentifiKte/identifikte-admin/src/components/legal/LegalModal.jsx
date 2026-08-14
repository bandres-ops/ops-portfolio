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
    <div className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm px-2 pb-2 pt-16 sm:px-4 sm:pb-4 sm:pt-20">
      <div className="bg-background border border-border rounded-2xl w-full max-w-4xl h-full max-h-[calc(100vh-5rem)] sm:max-h-[calc(100vh-6rem)] flex flex-col shadow-2xl relative overflow-hidden">
        
        {/* Header con Pestañas y Botón Cerrar */}
        <div className="flex items-center justify-between border-b border-border px-3 sm:px-4 pt-3 sm:pt-4 bg-background shrink-0">
          <div className="flex gap-4 overflow-x-auto custom-scrollbar no-scrollbar flex-1">
            <button
              onClick={() => setActiveTab('terms')}
              className={`pb-3 px-1 text-sm sm:text-base font-semibold transition-colors border-b-2 whitespace-nowrap ${
                activeTab === 'terms' 
                  ? 'border-brand-primary text-brand-primary' 
                  : 'border-transparent text-text-secondary hover:text-[#F4F6F5]'
              }`}
            >
              Términos y Condiciones
            </button>
            <button
              onClick={() => setActiveTab('privacy')}
              className={`pb-3 px-1 text-sm sm:text-base font-semibold transition-colors border-b-2 whitespace-nowrap ${
                activeTab === 'privacy' 
                  ? 'border-brand-primary text-brand-primary' 
                  : 'border-transparent text-text-secondary hover:text-[#F4F6F5]'
              }`}
            >
              Política de Privacidad
            </button>
          </div>
          
          <button 
            onClick={onClose}
            className="p-2 text-text-secondary hover:text-[#F4F6F5] hover:bg-white/5 rounded-lg transition-colors mb-2 shrink-0 ml-2"
            aria-label="Cerrar"
          >
            <X size={24} />
          </button>
        </div>

        {/* Contenido scrolleable */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
          {activeTab === 'terms' ? <TermsContent /> : <PrivacyContent />}
        </div>

        {/* Footer con acciones */}
        <div className="p-3 sm:p-4 border-t border-border bg-background flex justify-end shrink-0 gap-3">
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
