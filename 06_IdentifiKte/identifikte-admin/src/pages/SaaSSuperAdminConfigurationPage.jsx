import { useState, useEffect } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import PageErrorBanner from '../components/PageErrorBanner';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Skeleton } from '../components/ui/Skeleton';
import { CreditCard, Mail, Settings } from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import EmergencyControlsSection from '../components/settings/EmergencyControlsSection';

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
      <div className="flex h-screen bg-surface overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8 flex items-center justify-center">
          <div className="space-y-4 w-full max-w-4xl"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <div className="max-w-4xl mx-auto">
          {error && <PageErrorBanner title="Error" message={error} />}

          <div className="mb-10">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Configuración Global</h1>
            <p className="text-text-secondary mt-1 font-medium">Administra las credenciales maestras y parámetros core de <span className="text-text-primary">IdentifiKTe</span>.</p>
          </div>

          <form onSubmit={handleSave} className="space-y-8">
            
            {/* Facturación */}
            <div className="bg-surface shadow-sm border border-border rounded-xl overflow-hidden">
              <div className="p-6 border-b border-border-subtle bg-surface flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-text-primary">Facturación SaaS (Mercado Pago)</h2>
                  <p className="text-sm text-text-secondary mt-1">Credenciales para procesar cobros, marketplace fee y split payments.</p>
                </div>
              </div>
              
              <div className="p-6 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="relative flex items-start">
                    <div className="flex items-center h-5">
                      <input 
                        type="checkbox"
                        id="billing-enabled"
                        checked={form.global_billing.enabled}
                        onChange={(e) => setForm(f => ({ ...f, global_billing: { ...f.global_billing, enabled: e.target.checked } }))}
                        className="w-4 h-4 rounded text-brand-primary border-border bg-surface-elevated focus:ring-brand-primary focus:ring-offset-surface-base"
                      />
                    </div>
                    <div className="ml-3 text-sm">
                      <label htmlFor="billing-enabled" className="font-medium text-text-primary">Habilitar Facturación Global</label>
                      <p className="text-text-muted">Activa el motor de pagos para toda la plataforma.</p>
                    </div>
                  </div>
                </div>

                {form.global_billing.enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border-subtle">
                    <div className="space-y-2">
                      <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Mercado Pago Access Token</label>
                      <Input 
                        type="password"
                        placeholder="APP_USR-..."
                        value={form.global_billing.mercadopago_token}
                        onChange={(e) => setForm(f => ({ ...f, global_billing: { ...f.global_billing, mercadopago_token: e.target.value } }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Marketplace Fee (%)</label>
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
              </div>
            </div>

            {/* Email */}
            <div className="bg-surface shadow-sm border border-border rounded-xl overflow-hidden">
              <div className="p-6 border-b border-border-subtle bg-surface flex items-start gap-4">
                <div className="w-10 h-10 rounded-lg bg-[#9B5CFF]/10 text-[#9B5CFF] flex items-center justify-center shrink-0">
                  <Mail size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-text-primary">Servidor de Correos (SMTP)</h2>
                  <p className="text-sm text-text-secondary mt-1">Servidor transaccional base para enviar tickets, recuperaciones y notificaciones.</p>
                </div>
              </div>
              
              <div className="p-6 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="relative flex items-start">
                    <div className="flex items-center h-5">
                      <input 
                        type="checkbox"
                        id="email-enabled"
                        checked={form.global_email.enabled}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, enabled: e.target.checked } }))}
                        className="w-4 h-4 rounded text-brand-primary border-border bg-surface-elevated focus:ring-brand-primary focus:ring-offset-surface-base"
                      />
                    </div>
                    <div className="ml-3 text-sm">
                      <label htmlFor="email-enabled" className="font-medium text-text-primary">Habilitar SMTP Global</label>
                      <p className="text-text-muted">Si se desactiva, no se enviarán correos desde el sistema central.</p>
                    </div>
                  </div>
                </div>

                {form.global_email.enabled && (
                  <div className="pt-4 border-t border-border-subtle">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                      <div className="space-y-2">
                        <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Host (Servidor)</label>
                        <Input 
                          placeholder="Ej. smtp.mailgun.org"
                          value={form.global_email.credentials.host}
                          onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, host: e.target.value } } }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Puerto</label>
                        <Input 
                          type="number"
                          placeholder="587 o 465"
                          value={form.global_email.credentials.port}
                          onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, port: e.target.value } } }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Usuario SMTP</label>
                        <Input 
                          placeholder="Usuario"
                          value={form.global_email.credentials.user}
                          onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, user: e.target.value } } }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Contraseña SMTP</label>
                        <Input 
                          type="password"
                          placeholder="********"
                          value={form.global_email.credentials.pass}
                          onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, credentials: { ...f.global_email.credentials, pass: e.target.value } } }))}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[13px] font-bold text-text-secondary uppercase tracking-wider">Email de Origen (From)</label>
                      <Input 
                        placeholder="IDENTIFIKTE <hola@identifikte.com>"
                        value={form.global_email.from_email}
                        onChange={(e) => setForm(f => ({ ...f, global_email: { ...f.global_email, from_email: e.target.value } }))}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-4 pb-10">
              <Button type="submit" variant="primary" isLoading={saving} leftIcon={<Settings size={18} />}>
                Guardar Configuración
              </Button>
            </div>
          </form>

          <EmergencyControlsSection
            scope="global"
            title="Controles de emergencia · Global"
            description="Pausá acciones concretas de la plataforma. Estos controles no eliminan datos ni detienen el API."
          />

        </div>
      </main>
    </div>
  );
}
