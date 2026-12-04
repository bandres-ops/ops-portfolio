import { useEffect, useState } from 'react';
import { Link, ExternalLink, Info } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import api from '../../services/api';

export default function OrgMercadoPagoSection() {
  const toast = useToast();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mpConnected, setMpConnected] = useState(false);

  const loadStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await api.get('/api/organization/billing/mercadopago/status');
      setMpConnected(Boolean(response.data?.data?.isConnected));
    } catch (err) {
      console.error('Mercado Pago status error', err);
      setError('No pudimos cargar el estado de Mercado Pago.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleConnect = async () => {
    try {
      setActionLoading(true);
      const response = await api.get('/api/organization/billing/mercadopago/auth-url');
      if (response.data?.data?.url) window.location.href = response.data.data.url;
    } catch (err) {
      const code = err.response?.data?.error?.code;
      const message = err.response?.data?.error?.message;
      toast.error(code === 'MERCADOPAGO_OAUTH_NOT_CONFIGURED'
        ? 'Mercado Pago todavía no está configurado en el servidor.'
        : message || 'No pudimos iniciar la conexión con Mercado Pago.');
      setActionLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (!(await confirm({
      title: 'Desconectar Mercado Pago',
      description: '¿Seguro que deseas desconectar tu cuenta de Mercado Pago? No podrás vender entradas pagas hasta volver a conectarla.',
      confirmLabel: 'Desconectar',
      confirmVariant: 'destructive',
    }))) return;
    try {
      setActionLoading(true);
      await api.delete('/api/organization/billing/mercadopago/disconnect');
      toast.success('Mercado Pago desconectado');
      await loadStatus();
    } catch {
      toast.error('Error al desconectar Mercado Pago');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="py-8 text-center text-sm text-text-muted">Cargando estado de Mercado Pago...</div>;

  return (
    <section id="mercadopago" className="space-y-5" data-tour="step-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
          <Link size={20} aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-xl font-bold text-text-primary">Mercado Pago</h3>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">Vinculá tu cuenta para recibir y administrar los pagos de las entradas de tus eventos.</p>
        </div>
      </div>
      {error && <div className="rounded-lg border border-semantic-error/30 bg-semantic-error/10 px-4 py-3 text-sm text-danger">{error}</div>}
      <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-border bg-gradient-to-br from-brand-primary/[0.08] via-surface to-surface p-5 shadow-sm md:flex-row md:items-center md:p-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-text-muted">Cuenta de cobros</p>
          <p className="mt-2 text-sm text-text-secondary">Las ventas se acreditan directamente en la cuenta vinculada de tu organización.</p>
          <div className="mt-4 flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${mpConnected ? 'bg-success' : 'bg-text-muted'}`} />
            <span className="text-text-muted">Estado</span>
            <span className={`font-bold uppercase ${mpConnected ? 'text-success' : 'text-text-muted'}`}>{mpConnected ? 'Conectado' : 'Desconectado'}</span>
          </div>
        </div>
        {mpConnected ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleConnect} disabled={actionLoading}>Reconectar cuenta</Button>
            <Button variant="outline" onClick={handleDisconnect} disabled={actionLoading}>Desconectar cuenta</Button>
          </div>
        ) : (
          <Button variant="primary" onClick={handleConnect} disabled={actionLoading}>Conectar mi cuenta de Mercado Pago</Button>
        )}
      </div>
      <div className="rounded-xl border border-border-subtle bg-surface p-4 md:p-5">
        <div className="flex items-start gap-3">
          <Info size={18} className="mt-0.5 shrink-0 text-brand-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h4 className="font-semibold text-text-primary">Disponibilidad del dinero</h4>
            <p className="mt-1 text-sm leading-6 text-text-secondary">Mercado Pago no ofrece en la API de Preferencias de Checkout Pro una opción para cambiar el plazo de acreditación de la cuenta. El plazo depende de las condiciones del vendedor y del pago. Podés revisar las opciones desde tu cuenta; IdentifiKte no marcará una simulación como configuración aplicada.</p>
            <a href="https://www.mercadopago.com.ar/" target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary hover:underline">
              Abrir tu cuenta de Mercado Pago <ExternalLink size={15} aria-hidden="true" />
            </a>
            <p className="mt-2 text-xs text-text-muted">Se abre Mercado Pago; revisá allí la sección de disponibilidad de tu dinero. La fecha prevista de cada operación solo se muestra cuando Mercado Pago la informa.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
