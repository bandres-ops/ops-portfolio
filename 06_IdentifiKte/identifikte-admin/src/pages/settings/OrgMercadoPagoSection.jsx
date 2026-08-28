import React, { useEffect, useState } from 'react';
import { Link } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';

export default function OrgMercadoPagoSection() {
  const toast = useToast();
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
    if (!window.confirm('¿Seguro que deseas desconectar tu cuenta de Mercado Pago? No podrás vender entradas pagas hasta volver a conectarla.')) return;
    try {
      setActionLoading(true);
      await api.delete('/api/organization/billing/mercadopago/disconnect');
      toast.success('Mercado Pago desconectado');
      await loadStatus();
    } catch (err) {
      toast.error('Error al desconectar Mercado Pago');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="py-8 text-center text-sm text-text-muted">Cargando estado de Mercado Pago...</div>;

  return (
    <section id="mercadopago" className="space-y-5 border-y border-border-subtle py-7" data-tour="step-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-primary">Pagos</p>
        <h3 className="mt-1 flex items-center gap-2 text-lg font-bold text-text-primary">
          <Link className="text-brand-primary" size={20} /> Mercado Pago
        </h3>
        <p className="mt-1 text-sm text-text-secondary">Vinculá tu cuenta de Mercado Pago para recibir los pagos de las entradas de tus eventos.</p>
      </div>
      {error && <div className="rounded-lg border border-semantic-error/30 bg-semantic-error/10 px-4 py-3 text-sm text-danger">{error}</div>}
      <div className="flex flex-col items-start justify-between gap-4 bg-surface/40 py-5 md:flex-row md:items-center">
        <div>
          <h4 className="mb-1 text-xl font-bold text-text-primary">Pasarela de pagos</h4>
          <p className="text-sm text-text-secondary">Las ventas se acreditan directamente en la cuenta vinculada de tu organización.</p>
          <p className="mt-3 text-sm text-text-primary">Estado: <span className={`font-bold uppercase ${mpConnected ? 'text-success' : 'text-text-muted'}`}>{mpConnected ? 'Conectado' : 'Desconectado'}</span></p>
        </div>
        {mpConnected ? (
          <Button variant="outline" onClick={handleDisconnect} disabled={actionLoading}>Desconectar cuenta</Button>
        ) : (
          <Button variant="primary" onClick={handleConnect} disabled={actionLoading}>Vincular Mercado Pago</Button>
        )}
      </div>
    </section>
  );
}
