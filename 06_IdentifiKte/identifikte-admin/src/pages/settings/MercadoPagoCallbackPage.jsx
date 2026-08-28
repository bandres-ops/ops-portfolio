import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Loader2 } from 'lucide-react';

export default function MercadoPagoCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [status, setStatus] = useState('Vinculando cuenta de Mercado Pago...');

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (!code) {
      toast.error('No se recibió código de autorización');
      navigate('/settings/integrations?tab=payments', { replace: true });
      return;
    }

    const connectAccount = async () => {
      try {
        await api.post('/api/organization/billing/mercadopago/callback', { code, state });
        toast.success('Mercado Pago vinculado exitosamente');
      } catch (err) {
        console.error('Error linking MP account', err);
        toast.error(err.response?.data?.error?.message || 'Hubo un error al vincular la cuenta');
      } finally {
        navigate('/settings/integrations?tab=payments', { replace: true });
      }
    };

    void connectAccount();
  }, [searchParams, navigate, toast]);

  return (
    <div className="flex flex-col items-center justify-center p-12 bg-background border border-border rounded-xl">
      <Loader2 className="w-12 h-12 text-brand-primary animate-spin mb-4" />
      <h2 className="text-xl font-black">{status}</h2>
      <p className="text-text-secondary mt-2 text-sm">Por favor espera un momento, serás redirigido en breve.</p>
    </div>
  );
}
