import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/ui/Loader';

const removeOAuthParamsFromAddressBar = () => {
  const url = new URL(window.location.href);
  ['code', 'state', 'error', 'error_description'].forEach((key) => url.searchParams.delete(key));
  window.history.replaceState(window.history.state, '', url.toString());
};

const getCallbackErrorMessage = (error) => {
  const code = error.response?.data?.error?.code;
  if (code === 'MP_OAUTH_STATE_INVALID') return 'No pudimos validar la autorización. Volvé a iniciar la conexión con Mercado Pago.';
  if (code === 'MP_OAUTH_ERROR') return 'Mercado Pago no pudo completar la autorización. Podés intentarlo nuevamente.';
  if (code === 'MP_OAUTH_RESPONSE_INVALID') return 'Mercado Pago respondió sin los datos necesarios. Volvé a iniciar la conexión.';
  if (code === 'MP_OAUTH_CREDENTIAL_SAVE_FAILED') return 'La cuenta fue autorizada, pero IdentifiKte no pudo guardar la conexión. Contactá a soporte.';
  if (code === 'OAUTH_STATE_STORE_UNAVAILABLE' || error.response?.status === 503) return 'No pudimos validar la conexión en este momento. Intentá nuevamente en unos minutos.';
  if (code === 'MP_OAUTH_ALREADY_PROCESSED') return 'Esta autorización ya fue procesada. Iniciá una nueva conexión si tu cuenta sigue desconectada.';
  return error.response?.data?.error?.message || 'No pudimos vincular la cuenta de Mercado Pago.';
};

export default function MercadoPagoCallbackPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const startedForRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const authorizationError = params.get('error');
    // React StrictMode replays effects in development. The first pass already
    // removed OAuth parameters from history, so don't mistake the replay for
    // a malformed provider callback.
    if (!code && !state && !authorizationError && startedForRef.current !== null) return;
    const callbackKey = `${state || ''}:${code || ''}:${authorizationError || ''}`;
    if (startedForRef.current === callbackKey) return;
    startedForRef.current = callbackKey;

    // Remove credentials from browser history immediately, after taking a
    // private in-memory copy for the authenticated server callback.
    removeOAuthParamsFromAddressBar();

    if (authorizationError) {
      toast.error('No se completó la autorización de Mercado Pago. Podés intentarlo nuevamente.');
      navigate('/settings/billing', { replace: true });
      return;
    }
    if (!code || !state) {
      toast.error('No se recibieron los datos necesarios para validar la autorización. Iniciá la conexión nuevamente.');
      navigate('/settings/billing', { replace: true });
      return;
    }

    const connectAccount = async () => {
      try {
        const response = await api.post('/api/organization/billing/mercadopago/callback', { code, state });
        if (response.data?.data?.status === 'processing') {
          toast.info('La autorización ya se está procesando. Revisá el estado de Mercado Pago en unos segundos.');
        } else {
          toast.success('Mercado Pago vinculado exitosamente');
        }
      } catch (error) {
        // Never log Axios request config here: it contains the OAuth code/state.
        toast.error(getCallbackErrorMessage(error));
      } finally {
        navigate('/settings/billing', { replace: true });
      }
    };

    void connectAccount();
  }, [navigate, toast]);

  return (
    <div className="flex flex-col items-center justify-center p-12 bg-background border border-border rounded-xl">
      <LoadingState message="Vinculando cuenta de Mercado Pago..." detail="Estamos validando la autorización y guardando la conexión de tu organización." />
    </div>
  );
}
