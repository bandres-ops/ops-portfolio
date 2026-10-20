import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/ui/Loader';

export default function MercadoPagoCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const authorizationError = searchParams.get('error');

    if (authorizationError) {
      toast.error('No se completó la autorización de Mercado Pago. Podés intentarlo nuevamente.');
      navigate('/settings/billing', { replace: true });
      return;
    }
    if (!code) {
      toast.error('No se recibió código de autorización');
      navigate('/settings/billing', { replace: true });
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
        navigate('/settings/billing', { replace: true });
      }
    };

    void connectAccount();
  }, [searchParams, navigate, toast]);

  return (
    <div className="flex flex-col items-center justify-center p-12 bg-background border border-border rounded-xl">
      <LoadingState message="Vinculando cuenta de Mercado Pago..." detail="Te redirigiremos automáticamente cuando la cuenta esté lista." />
    </div>
  );
}
