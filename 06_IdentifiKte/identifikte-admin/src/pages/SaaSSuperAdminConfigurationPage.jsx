import { useState, useEffect } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import PageErrorBanner from '../components/PageErrorBanner';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Skeleton } from '../components/ui/Skeleton';

export default function SaaSSuperAdminConfigurationPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    global_billing: { enabled: false, mercadopago_token: '', marketplace_fee: 0 },
    global_email: { enabled: false, provider: 'smtp', credentials: { host: '', port: '', user: '', pass: '' }, from_email: '' }
  });

  const loadSettings = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/api/superadmin/settings');
      const data = res.data.data;
      
      setForm({
        global_billing: {
          enabled: data.global_billing?.enabled || false,
          mercadopago_token: data.global_billing?.mercadopago_token || '',
          marketplace_fee: data.global_billing?.marketplace_fee || 0
        },
        global_email: {
          enabled: data.global_email?.enabled || false,
          provider: data.global_email?.provider || 'smtp',
          credentials: {
            host: data.global_email?.credentials?.host || '',
            port: data.global_email?.credentials?.port || '',
            user: data.global_email?.credentials?.user || '',
            pass: data.global_email?.credentials?.pass || ''
          },
          from_email: data.global_email?.from_email || ''
        }
      });
    } catch (err) {
      console.error(err);
      setError('Error al cargar la configuración global');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      await api.put('/api/superadmin/settings', form);
      toast.success('Configuración guardada exitosamente');
    } catch (err) {
      console.error(err);
      toast.error('Error al guardar la configuración');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen bg-surface-overlay overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center">
          <div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-20 w-full" /></div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-surface-overlay overflow-hidden">
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto space-y-8">
          {error && <PageErrorBanner title="Error" message={error} />}

          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Configuración Global</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Administra las credenciales maestras y la configuración base del SaaS.</p>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            
            <Card className="p-6 space-y-6">
              <div>
                <h2 className="text-xl font-bold text-text-primary">Facturación SaaS (Mercado Pago)</h2>
                <p className="text-sm text-text-secondary mt-1">Configura las credenciales maestras para el cobro del Marketplace Fee y suscripciones.</p>
              </div>

              <div className="flex items-center gap-3">
                <input 
                  type="checkbox"
                  id="billing-enabled"
                  checked={form.global_billing.enabled}
                  onChange={(e) => setForm(f => ({ ...f, global_billing: { ...f.global_billing, enabled: e.target.checked } }))}
                  className="w-4 h-4 rounded text-brand-primary border-surface-border bg-surface-white"
                />
                <label htmlFor="billing-enabled" className="text-sm font-medium text-text-primary">Habilitar Facturación Global</label>
              </div>

              {form.global_billing.enabled && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-text-primary">Mercado Pago Access Token</label>
                    <Input 
                      type="password"
                      placeholder="APP_USR-..."
                      value={form.global_billing.mercadopago_token}
                      onChange={(e) => setForm(f => ({ ...f, global_billing: { ...f.global_billing, mercadopago_token: e.target.value } }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-text-primary">Marketplace Fee (%) por defecto</label>
                    <Input 
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      placeholder="Ej. 5"
                      value={form.global_billing.marketplace_fee}
                      onChange={(e) => setForm(f => ({ ...f, global_billing: { ...f.global_billing, marketplace_fee: Number(e.target.value) } }))}
                    />
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-6 space-y-6">
              <div>
                <h2 className="text-xl font-bold text-text-primary">Servidor de Correos Global (SMTP)</h2>
                <p className="text-sm text-text-secondary mt-1">Configura el servidor de salida predeterminado para toda la plataforma.</p>
              </div>

              <div className="flex items-center gap-3">
                <input 
                  type="checkbox"
                  id="email-enabled"
                  checked={form.global_email.enabled}
                  onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, enabled: e.target.checked } }))}
                  className="w-4 h-4 rounded text-brand-primary border-surface-border bg-surface-white"
                />
                <label htmlFor="email-enabled" className="text-sm font-medium text-text-primary">Habilitar SMTP Global</label>
              </div>

              {form.global_email.enabled && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-text-primary">Servidor SMTP (Host)</label>
                      <Input 
                        placeholder="Ej. smtp.mailgun.org"
                        value={form.global_email.credentials.host}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, host: e.target.value } } }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-text-primary">Puerto</label>
                      <Input 
                        type="number"
                        placeholder="587 o 465"
                        value={form.global_email.credentials.port}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, port: e.target.value } } }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-text-primary">Usuario SMTP</label>
                      <Input 
                        placeholder="Usuario"
                        value={form.global_email.credentials.user}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, user: e.target.value } } }))}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-text-primary">Contraseña SMTP</label>
                      <Input 
                        type="password"
                        placeholder="********"
                        value={form.global_email.credentials.pass}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, pass: e.target.value } } }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <label className="text-sm font-medium text-text-primary">Email de Origen (Remitente)</label>
                    <Input 
                      placeholder="IdentifiKte <hola@identifikte.com>"
                      value={form.global_email.from_email}
                      onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, from_email: e.target.value } }))}
                    />
                  </div>
                </>
              )}
            </Card>

            <div className="flex justify-end pt-4">
              <Button type="submit" variant="primary" isLoading={saving}>
                Guardar Configuración
              </Button>
            </div>
          </form>

        </div>
      </main>
    </div>
  );
}

