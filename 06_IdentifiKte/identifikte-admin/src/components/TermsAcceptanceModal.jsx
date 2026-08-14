import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Shield, FileText, Check } from 'lucide-react';
import { Button } from './ui/Button';
import LegalModal from './legal/LegalModal';

export function TermsAcceptanceModal() {
  const { user } = useAuth();
  const toast = useToast();
  const location = useLocation();
  
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [legalModal, setLegalModal] = useState({ isOpen: false, tab: 'terms' });

  // If user doesn't exist, already accepted, or is currently viewing the legal pages, don't block
  if (!user || user.termsAccepted || location.pathname.startsWith('/legal/')) return null;

  const handleAccept = async () => {
    if (!acceptedTerms || !acceptedPrivacy) {
      toast.error('Debes aceptar los Términos y la Política de Privacidad para continuar.');
      return;
    }

    try {
      setSaving(true);
      await api.post('/api/auth/accept-terms', {
        termsVersion: '1.0',
        privacyVersion: '1.0'
      });
      toast.success('Documentos legales aceptados exitosamente');
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (err) {
      console.error(err);
      toast.error('Ocurrió un error al guardar tu aceptación. Por favor, intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm px-4 pb-4 pt-20">
      <div className="bg-background border border-border rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl relative max-h-full flex flex-col">
        <div className="p-8 space-y-6 overflow-y-auto custom-scrollbar">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 bg-[#00E887]/10 rounded-full flex items-center justify-center">
              <Shield className="text-brand-primary" size={32} />
            </div>
            <h2 className="text-2xl font-bold text-text-primary">Actualización de Políticas</h2>
            <p className="text-text-secondary text-sm leading-relaxed">
              Hemos actualizado nuestros Términos y Condiciones y Política de Privacidad para brindarte mayor transparencia y cumplir con la normativa vigente. Necesitamos que los revises y aceptes para continuar usando tu workspace.
            </p>
          </div>

          <div className="bg-surface border border-border rounded-xl p-6 space-y-4">
            <label className="flex items-start gap-4 cursor-pointer group">
              <div className="mt-0.5">
                <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${acceptedTerms ? 'bg-[#00E887] border-brand-primary' : 'border-[#4b5563] group-hover:border-[#00E887]'}`}>
                  {acceptedTerms && <Check size={14} className="text-[#151719]" />}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={acceptedTerms} 
                  onChange={(e) => setAcceptedTerms(e.target.checked)} 
                />
              </div>
              <div className="flex-1">
                <p className="text-sm text-text-primary font-medium">Acepto los Términos y Condiciones</p>
                <button 
                  type="button"
                  onClick={(e) => { e.preventDefault(); setLegalModal({ isOpen: true, tab: 'terms' }); }}
                  className="text-xs text-brand-primary hover:underline flex items-center gap-1 mt-1"
                >
                  <FileText size={12} /> Leer Términos y Condiciones
                </button>
              </div>
            </label>

            <div className="h-px bg-border-strong/50 w-full" />

            <label className="flex items-start gap-4 cursor-pointer group">
              <div className="mt-0.5">
                <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${acceptedPrivacy ? 'bg-[#00E887] border-brand-primary' : 'border-[#4b5563] group-hover:border-[#00E887]'}`}>
                  {acceptedPrivacy && <Check size={14} className="text-[#151719]" />}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={acceptedPrivacy} 
                  onChange={(e) => setAcceptedPrivacy(e.target.checked)} 
                />
              </div>
              <div className="flex-1">
                <p className="text-sm text-text-primary font-medium">Acepto la Política de Privacidad</p>
                <button 
                  type="button"
                  onClick={(e) => { e.preventDefault(); setLegalModal({ isOpen: true, tab: 'privacy' }); }}
                  className="text-xs text-brand-primary hover:underline flex items-center gap-1 mt-1"
                >
                  <FileText size={12} /> Leer Política de Privacidad
                </button>
              </div>
            </label>
          </div>

          <div className="pt-2">
            <Button 
              variant="primary" 
              className="w-full py-3" 
              onClick={handleAccept}
              disabled={!acceptedTerms || !acceptedPrivacy || saving}
            >
              {saving ? 'Guardando...' : 'Aceptar y Continuar'}
            </Button>
          </div>
        </div>
      </div>

      <LegalModal 
        isOpen={legalModal.isOpen} 
        onClose={() => setLegalModal({ ...legalModal, isOpen: false })} 
        defaultTab={legalModal.tab}
        showAcceptButton={true}
        onAccept={() => {
          if (legalModal.tab === 'terms') setAcceptedTerms(true);
          if (legalModal.tab === 'privacy') setAcceptedPrivacy(true);
        }}
      />
    </div>
  );
}
