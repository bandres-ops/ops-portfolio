import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, ArrowRightLeft, Ticket, CalendarDays, MapPin } from 'lucide-react';
import api from '../services/api';

/**
 * Public page — handles ticket transfer acceptance.
 * Route: /transfer/accept?token=...
 */
export default function TransferAccept() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [step, setStep] = useState('loading'); // loading | preview | accepting | success | error
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setStep('error');
      setError('El enlace de transferencia no es válido.');
      return;
    }
    fetchPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const fetchPreview = async () => {
    try {
      const { data } = await api.get(`/api/public/transfers/preview?token=${encodeURIComponent(token)}`);
      if (data.data.status !== 'pending') {
        setStep('error');
        setError(
          data.data.status === 'accepted'
            ? 'Esta transferencia ya fue aceptada.'
            : 'Esta transferencia ya no está disponible.'
        );
        return;
      }
      setInfo(data.data);
      setStep('preview');
    } catch (err) {
      setStep('error');
      setError(err?.response?.data?.message || 'El enlace es inválido o ha expirado.');
    }
  };

  const handleAccept = async () => {
    setStep('accepting');
    try {
      await api.post('/api/public/transfers/accept', { token });
      setStep('success');
    } catch (err) {
      setStep('error');
      setError(err?.response?.data?.message || 'Ocurrió un error al aceptar la entrada.');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Fecha a confirmar';
    return new Intl.DateTimeFormat('es-AR', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    }).format(new Date(dateStr));
  };

  const formatLocation = (loc) => {
    if (!loc) return null;
    if (typeof loc === 'string') return loc;
    return loc.name || loc.address || null;
  };

  return (
    <div className="min-h-screen bg-surface-sunken flex items-center justify-center p-4">
      <div className="w-full max-w-sm">

        {/* Logo / Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-surface-base border border-border-default/40 rounded-2xl px-4 py-2">
            <ArrowRightLeft size={18} className="text-brand-primary" />
            <span className="font-black text-sm">Transferencia de Entrada</span>
          </div>
        </div>

        {step === 'loading' && (
          <div className="bg-surface-base rounded-3xl p-8 border border-border-default/40 shadow-lg text-center">
            <Loader2 size={40} className="animate-spin text-brand-primary mx-auto mb-4" />
            <p className="text-text-secondary font-medium">Verificando enlace...</p>
          </div>
        )}

        {step === 'preview' && info && (
          <div className="bg-surface-base rounded-3xl p-6 border border-border-default/40 shadow-lg">
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-full bg-brand-primary/15 flex items-center justify-center mx-auto mb-3">
                <Ticket size={28} className="text-brand-primary" />
              </div>
              <h1 className="text-xl font-black leading-tight">¡Te enviaron una entrada!</h1>
              <p className="text-text-secondary text-sm mt-1">
                <strong className="text-text-primary">{info.from_email}</strong> quiere cederte su lugar.
              </p>
            </div>

            <div className="bg-surface-overlay/60 rounded-2xl p-4 mb-6 border border-border-default/20 space-y-3">
              <p className="font-black text-text-primary text-lg leading-tight">{info.event_name || 'Evento'}</p>
              {info.event_date && (
                <div className="flex items-center gap-2 text-text-secondary">
                  <CalendarDays size={14} className="text-brand-primary shrink-0" />
                  <span className="text-sm">{formatDate(info.event_date)}</span>
                </div>
              )}
              {formatLocation(info.event_location) && (
                <div className="flex items-center gap-2 text-text-secondary">
                  <MapPin size={14} className="text-brand-primary shrink-0" />
                  <span className="text-sm">{formatLocation(info.event_location)}</span>
                </div>
              )}
            </div>

            <div className="bg-brand-primary/10 border border-brand-primary/20 rounded-xl p-3 mb-5">
              <p className="text-xs text-text-secondary font-medium text-center">
                Esta entrada será registrada en la cuenta de <strong>{info.to_email}</strong>
              </p>
            </div>

            <button
              onClick={handleAccept}
              className="w-full bg-brand-primary text-[#0a0a0a] py-4 rounded-xl font-black text-base hover:bg-brand-secondary transition-colors flex items-center justify-center gap-2 mb-3"
            >
              <CheckCircle2 size={20} />
              Aceptar Entrada
            </button>
            <p className="text-xs text-text-tertiary text-center">
              Al aceptar, recibirás el código QR de acceso en tu cuenta de Mis Entradas.
            </p>
          </div>
        )}

        {step === 'accepting' && (
          <div className="bg-surface-base rounded-3xl p-8 border border-border-default/40 shadow-lg text-center">
            <Loader2 size={40} className="animate-spin text-brand-primary mx-auto mb-4" />
            <p className="font-bold">Procesando transferencia...</p>
            <p className="text-text-secondary text-sm mt-1">Un momento por favor.</p>
          </div>
        )}

        {step === 'success' && (
          <div className="bg-surface-base rounded-3xl p-8 border border-border-default/40 shadow-lg text-center">
            <div className="w-16 h-16 rounded-full bg-semantic-success/20 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={36} className="text-semantic-success" />
            </div>
            <h2 className="text-xl font-black mb-2">¡Entrada aceptada!</h2>
            <p className="text-text-secondary text-sm mb-6">
              Tu entrada ya está en <strong>Mis Entradas</strong>. Ingresa con tu correo <strong>{info.to_email}</strong> para ver tu código QR de acceso.
            </p>
            <button
              onClick={() => navigate('/wallet')}
              className="w-full bg-brand-primary text-[#0a0a0a] py-3.5 rounded-xl font-black text-sm hover:bg-brand-secondary transition-colors"
            >
              Ver Mis Entradas
            </button>
          </div>
        )}

        {step === 'error' && (
          <div className="bg-surface-base rounded-3xl p-8 border border-border-default/40 shadow-lg text-center">
            <div className="w-16 h-16 rounded-full bg-semantic-error/20 flex items-center justify-center mx-auto mb-4">
              <XCircle size={36} className="text-semantic-error" />
            </div>
            <h2 className="text-xl font-black mb-2">Enlace no válido</h2>
            <p className="text-text-secondary text-sm mb-6">{error}</p>
            <button
              onClick={() => navigate('/')}
              className="w-full bg-surface-elevated border border-border-default/40 py-3.5 rounded-xl font-bold text-sm hover:bg-surface-overlay transition-colors"
            >
              Ir al inicio
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
