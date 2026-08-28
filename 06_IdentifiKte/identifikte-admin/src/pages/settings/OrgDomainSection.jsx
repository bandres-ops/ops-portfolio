import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { getErrorMessage } from '../../utils/errorHandler';
import { Mail, Globe, CheckCircle, Save, Lock } from 'lucide-react';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';
import UpgradeCard from '../../components/entitlements/UpgradeCard';
import { useOrganizationFeatureEntitlement } from '../../hooks/useOrganizationFeatureEntitlement';
import { FEATURE_CODES } from '../../services/featureEntitlementService';

export default function OrgDomainPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const { status: entitlementStatus, allowed: brandingAllowed, retry: retryEntitlement } = useOrganizationFeatureEntitlement(FEATURE_CODES.CUSTOM_EMAIL_SENDER);
  const { status: whiteLabelStatus, allowed: whiteLabelAllowed, retry: retryWhiteLabel } = useOrganizationFeatureEntitlement(FEATURE_CODES.WHITE_LABEL);
  
  const [domain, setDomain] = useState('');
  const [domainVerification, setDomainVerification] = useState({ status: 'DISABLED', challenge: null });
  const [emailVerification, setEmailVerification] = useState({ status: 'DISABLED', records: [] });
  const [emailSettings, setEmailSettings] = useState({
    provider: 'resend',
    from_name: '',
    from_email: '',
    credentials: {}
  });

  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [showPassInput, setShowPassInput] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [brandingRes, emailRes] = await Promise.all([
        api.get('/api/organization/branding'),
        api.get('/api/organization/email/settings').catch(() => ({ data: { data: null } }))
      ]);
      
      setDomain(brandingRes.data.data?.custom_domain || '');
      setDomainVerification(brandingRes.data.data?.custom_domain_verification || { status: 'DISABLED', challenge: null });
      
      if (emailRes.data.data) {
        setEmailSettings({ ...emailRes.data.data, provider: 'resend' });
        setEmailVerification(emailRes.data.data.domain_verification || { status: 'DISABLED', records: [] });
        setShowApiKeyInput(!emailRes.data.data.credentials?.has_api_key);
        setShowPassInput(!emailRes.data.data.credentials?.has_pass);
      }
      
    } catch (err) {
      console.error(err);
      setError('Error cargando configuración de dominio y correos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSaveDomain = async () => {
    if (domain && domain.trim() !== '') {
      const fqdnRegex = /^(?!:\/\/)(?:[a-zA-Z0-9-]{1,63}\.)+[a-zA-Z]{2,63}$/;
      if (!fqdnRegex.test(domain.trim())) {
        toast.error('El dominio no es válido. Asegúrate de usar un formato correcto sin espacios ni http:// (ej. tickets.empresa.com)');
        return;
      }
    }
    
    try {
      setSaving(true);
      const response = await api.put('/api/organization/branding', { custom_domain: domain });
      setDomainVerification(response.data.data?.custom_domain_verification || { status: domain ? 'PENDING' : 'DISABLED', challenge: null });
      toast.success(domain ? 'Dominio guardado. Falta verificar el DNS.' : 'Dominio desactivado');
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos guardar el dominio'));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyDomain = async () => {
    try {
      setSaving(true);
      const response = await api.post('/api/organization/domain/verify');
      setDomainVerification(response.data.data || { status: 'ACTIVE', challenge: null });
      toast.success('Dominio verificado y activado');
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos verificar el dominio todavía'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEmail = async () => {
    try {
      setSaving(true);
      await api.put('/api/organization/email/settings', emailSettings);
      toast.success('Configuración de correo actualizada');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al guardar credenciales de correo'));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmailDomain = async () => {
    try {
      setSaving(true);
      const response = await api.post('/api/organization/email/verify-domain');
      setEmailVerification(response.data.data || { status: 'PENDING', records: [] });
      toast.success(response.data.data?.status === 'VERIFIED' ? 'Dominio verificado y activado' : 'Verificación iniciada. Configurá los registros DNS indicados.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos verificar el dominio de email todavía'));
    } finally {
      setSaving(false);
    }
  };

  if (loading || entitlementStatus === 'loading' || whiteLabelStatus === 'loading') return <div className="p-8 space-y-6"><Skeleton className="h-8 w-48" /><div className="space-y-4"><Skeleton className="h-32 w-full" /><Skeleton className="h-12 w-full" /></div></div>;
  if (entitlementStatus === 'error') return <PageErrorBanner message="No pudimos verificar los permisos comerciales de esta función." onRetry={retryEntitlement} />;
  if (whiteLabelStatus === 'error') return <PageErrorBanner message="No pudimos verificar el acceso a White Label." onRetry={retryWhiteLabel} />;

  const emailLocked = !brandingAllowed;
  const domainLocked = !whiteLabelAllowed;
  const fullyLocked = emailLocked && domainLocked;

  return (
    <div className="space-y-6 relative">
      <PageErrorBanner message={error} onRetry={loadData} />

      {fullyLocked && (
        <section className="relative min-h-[360px] overflow-hidden border-y border-border-subtle" aria-labelledby="locked-domain-preview-title">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none p-6 opacity-35 blur-[2px]">
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl bg-surface p-6"><p className="text-xs font-bold uppercase tracking-wider text-text-muted">Remitente personalizado</p><p className="mt-3 text-lg font-semibold text-text-primary">correo@tudominio.com</p><p className="mt-2 text-sm text-text-secondary">Estado: No configurado</p></div>
              <div className="rounded-xl bg-surface p-6"><p className="text-xs font-bold uppercase tracking-wider text-text-muted">Dominio personalizado</p><p className="mt-3 text-lg font-semibold text-text-primary">eventos.tudominio.com</p><p className="mt-2 text-sm text-text-secondary">Estado: No configurado</p></div>
            </div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-background/75 p-5">
            <div className="max-w-md text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-primary/10 text-brand-primary"><Lock size={23} /></div>
              <h3 id="locked-domain-preview-title" className="mt-3 text-xl font-bold text-text-primary">Dominios y correos personalizados</h3>
              <p className="mt-2 text-sm text-text-secondary">Usá tu propio dominio y remitente verificado para comunicar tus eventos con tu identidad.</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-brand-primary">Disponible en Enterprise</p>
              <Link to="/settings/billing" className="mt-5 inline-block"><Button variant="primary">Conocer Enterprise</Button></Link>
            </div>
          </div>
        </section>
      )}
      
      {/* Custom Domain Section */}
      <div className={`space-y-4 ${fullyLocked ? 'hidden' : ''}`}>
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Globe className="text-brand-primary" size={20} /> Dominio Personalizado
        </h3>
        {domainLocked && <UpgradeCard compact icon={Globe} title="Dominio personalizado" description="Usá tu propio dominio para publicar y comunicar tus eventos. Disponible en Enterprise." />}
        
        <div className={`bg-surface border border-border p-6 rounded-xl space-y-4 ${domainLocked ? 'hidden' : ''}`}>
          <p className="text-sm text-text-secondary">
            Configurá el dominio público de tu organización (ej. <strong>eventos.tuempresa.com</strong>). Requiere White Label Enterprise y verificación DNS.
          </p>
          
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-2">Dominio Web</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                className="flex-1 bg-surface-white border border-border rounded-lg px-3 py-2 text-sm"
                placeholder="eventos.midominio.com"
                value={domain}
                onChange={e => setDomain(e.target.value)}
              />
              <Button variant="primary" onClick={handleSaveDomain} disabled={saving}>Guardar</Button>
            </div>
          </div>

          <div className="mt-4 p-4 bg-background rounded-lg border border-border flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
            <div>
              <p className="text-sm font-bold text-text-primary mb-1">Instrucciones DNS</p>
              <p className="text-xs text-text-secondary">Creá un registro CNAME en tu proveedor de dominio:</p>
            </div>
            <div className="bg-input-background border border-border px-4 py-2 rounded flex items-center gap-3 w-full sm:w-auto">
              <code className="text-sm font-mono text-brand-primary">{domainVerification.challenge?.recordValue || 'Guardá el dominio y generá el desafío TXT'}</code>
              <button 
                className="text-text-muted hover:text-text-primary" 
                onClick={() => { navigator.clipboard.writeText(domainVerification.challenge?.recordValue || ''); toast.success('Copiado'); }}
                title="Copiar"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className={`bg-surface border border-border p-4 rounded-xl text-sm text-text-secondary ${fullyLocked ? 'hidden' : ''}`}>
        <div className="flex items-center justify-between gap-3">
          <span>Estado del dominio: <strong className="text-text-primary">{domainVerification.status}</strong></span>
          {domainVerification.challenge && domainVerification.status !== 'ACTIVE' && !domainLocked && (
            <Button variant="secondary" onClick={handleVerifyDomain} disabled={saving}>Verificar dominio</Button>
          )}
        </div>
        {domainVerification.challenge && (
          <div className="mt-3 space-y-1 text-xs">
            <div>Registro TXT: <code className="font-mono text-brand-primary">{domainVerification.challenge.recordName}</code></div>
            <div>Valor: <code className="font-mono text-brand-primary break-all">{domainVerification.challenge.recordValue}</code></div>
          </div>
        )}
      </div>

      {/* Email Sender Settings Section */}
      {emailLocked && !fullyLocked && <section className="border-y border-border-subtle py-6" aria-labelledby="locked-sender-title"><div className="flex items-start gap-3"><div className="mt-0.5 text-brand-primary"><Lock size={19} /></div><div><h3 id="locked-sender-title" className="font-semibold text-text-primary">Remitente personalizado</h3><p className="mt-1 text-sm text-text-secondary">Configurá un remitente verificado para comunicar tus eventos.</p><p className="mt-2 text-xs font-bold uppercase tracking-wider text-brand-primary">Disponible en Enterprise</p></div></div><div className="mt-4"><UpgradeCard compact title="Conocer Enterprise" description="Accedé a correos personalizados para tu organización." /></div></section>}
      <div className={`space-y-4 ${emailLocked ? 'hidden' : ''}`}>
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Mail className="text-brand-primary" size={20} /> Correos Salientes (Remitente)
        </h3>

        <div className="space-y-6 bg-surface border border-border p-6 rounded-xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-2">Nombre Remitente</label>
              <input 
                type="text" 
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                placeholder="IDENTIFIKTE Tickets"
                value={emailSettings.from_name}
                onChange={e => setEmailSettings({...emailSettings, from_name: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-2">Email Remitente</label>
              <input 
                type="email" 
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
                placeholder="no-reply@midominio.com"
                value={emailSettings.from_email}
                onChange={e => setEmailSettings({...emailSettings, from_email: e.target.value})}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border-subtle">
            <label className="block text-xs font-bold text-text-secondary uppercase mb-3">Proveedor de Correo (SMTP / Resend)</label>
            <select 
              className="w-full mb-4 bg-background border border-border rounded-lg px-3 py-2 text-sm"
              value={emailSettings.provider}
              onChange={e => setEmailSettings({...emailSettings, provider: e.target.value})}
            >
              <option value="resend">Resend (servidor)</option>
            </select>

            {false && emailSettings.provider === 'smtp' && (
              <div className="grid grid-cols-2 gap-4 bg-surface p-4 rounded-xl border border-border">
                <div className="col-span-2 md:col-span-1">
                  <label className="block text-xs text-text-secondary mb-1">Servidor SMTP (Host)</label>
                  <input type="text" className="w-full p-2 rounded border border-border text-sm"
                    value={emailSettings.credentials?.host || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), host: e.target.value}})}
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-secondary mb-1">Puerto</label>
                  <input type="number" className="w-full p-2 rounded border border-border text-sm"
                    value={emailSettings.credentials?.port || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), port: e.target.value}})}
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-secondary mb-1">Usuario</label>
                  <input type="text" className="w-full p-2 rounded border border-border text-sm"
                    value={emailSettings.credentials?.user || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), user: e.target.value}})}
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-secondary mb-1">Contraseña</label>
                  {!showPassInput && emailSettings.credentials?.has_pass ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-surface-white border border-border rounded-lg px-3 py-2 text-sm text-text-secondary flex items-center gap-2">
                        <CheckCircle size={14} className="text-status-success" />
                        <span>Configurada (••••••••)</span>
                      </div>
                      <Button variant="outline" onClick={() => setShowPassInput(true)}>
                        Cambiar
                      </Button>
                    </div>
                  ) : (
                    <input type="password" placeholder="••••••••" className="w-full p-2 rounded border border-border text-sm"
                      value={emailSettings.credentials?.pass || ''}
                      onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}
                    />
                  )}
                </div>
              </div>
            )}

            {emailSettings.provider === 'resend' && (
              <div className="bg-background p-4 rounded-xl border border-border mt-4 text-sm text-text-secondary">
                Resend se administra de forma segura en el servidor. La API key nunca se configura ni se expone en esta organización.
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-border flex justify-end">
            <Button variant="primary" onClick={handleSaveEmail} disabled={saving} className="gap-2">
              <Save size={16} />
              Guardar Correos
            </Button>
          </div>
        </div>
      </div>

      <div className={`bg-surface border border-border p-4 rounded-xl text-sm text-text-secondary ${emailLocked ? 'hidden' : ''}`}>
        <div className="flex items-center justify-between gap-3">
          <span>Verificación del dominio de envío: <strong className="text-text-primary">{emailVerification.status}</strong></span>
          {emailSettings.from_email && emailVerification.status !== 'VERIFIED' && (
            <Button variant="secondary" onClick={handleVerifyEmailDomain} disabled={saving}>Verificar dominio</Button>
          )}
        </div>
        <div className="mt-3 space-y-1 text-xs">
          {emailVerification.records?.length > 0 ? emailVerification.records.map((record) => (
            <div key={`${record.type}-${record.name}-${record.value}`}>{record.type}: <code className="font-mono text-brand-primary break-all">{record.name} → {record.value}</code></div>
          )) : <span>Guardá un remitente Resend y solicitá la verificación para obtener los registros DNS.</span>}
        </div>
      </div>
    </div>
  );
}




