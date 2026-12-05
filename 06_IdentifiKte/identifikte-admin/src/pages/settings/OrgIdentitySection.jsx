import CardSettingsForm from '../../features/cards/CardSettingsForm';
import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Lock, Mail, Palette, Save, Upload } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { validateFile } from '../../utils/fileValidation';
import { getErrorMessage } from '../../utils/errorHandler';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';

export default function OrgIdentityPage() {
  const toast = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [error, setError] = useState(null);
  const [branding, setBranding] = useState({ logo_url: '', brand_color: '#000000', social_links: {} });
  const [emailSettings, setEmailSettings] = useState({ from_email: '', domain_verification: { status: 'DISABLED' } });

  const organizationName = user?.organization?.name || 'Tu organización';
  const email = emailSettings.from_email || 'Sin remitente configurado';
  const isVerified = emailSettings.domain_verification?.status === 'VERIFIED';

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [brandingResponse, emailResponse] = await Promise.all([
        api.get('/api/organization/branding'),
        api.get('/api/organization/email/settings').catch(() => ({ data: { data: null } })),
      ]);
      const savedBranding = brandingResponse.data?.data?.branding || {};
      setBranding({
        ...savedBranding,
        logo_url: savedBranding.logo_url || '',
        brand_color: savedBranding.brand_color || '#000000',
        social_links: savedBranding.social_links || {},
      });
      if (emailResponse.data?.data) setEmailSettings(emailResponse.data.data);
    } catch (requestError) {
      console.error(requestError);
      setError('No pudimos cargar la configuración de marca.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadData(); }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.put('/api/organization/branding', { branding });
      toast.success('Identidad visual actualizada');
      setIdentityOpen(false);
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'No pudimos guardar los cambios'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validation = validateFile(file, { maxSizeMB: 2, allowedMimeTypes: ['image/*'] });
    if (!validation.isValid) {
      toast.error(validation.error);
      return;
    }
    try {
      setSaving(true);
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post('/api/organization/branding/upload-logo', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setBranding((current) => ({ ...current, logo_url: response.data.data.logo_url }));
      toast.success('Logotipo actualizado');
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'No pudimos subir el logotipo'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEmail = async () => {
    try {
      setSaving(true);
      await api.put('/api/organization/email/settings', emailSettings);
      toast.success('Correo de la organización actualizado');
      setEmailOpen(false);
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, 'No pudimos guardar el correo'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="space-y-5"><Skeleton className="h-8 w-60" /><Skeleton className="h-[430px] w-full rounded-2xl" /></div>;

  return (
    <div className="w-full" data-tour="step-1">
      <PageErrorBanner message={error} onRetry={loadData} />
      <section className="border-b border-border-subtle py-5 first:pt-0 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Identidad visual</h2>
        <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-5">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-3" style={{ borderColor: branding.brand_color }}>
              {branding.logo_url ? <img src={branding.logo_url} alt={`Logotipo de ${organizationName}`} className="h-full w-full object-contain" /> : <Palette className="text-text-muted" size={26} />}
            </div>
            <div className="min-w-0">
              <p className="text-base font-semibold text-text-primary">{organizationName}</p>
              <p className="mt-1 text-sm text-text-secondary">Logo y color principal compartidos en todos tus eventos.</p>
            </div>
          </div>
          <Button variant="primary" onClick={() => setIdentityOpen(true)}>Editar identidad</Button>
        </div>
      </section>

      <section className="border-b border-border-subtle py-5 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Correo de la organización</h2>
        <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3"><p className="break-all text-base font-semibold text-text-primary">{email}</p>{isVerified && <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-primary/35 bg-brand-primary/10 px-2 py-1 text-xs font-semibold text-brand-primary"><CheckCircle2 size={14} />Verificado</span>}</div>
            <p className="mt-2 text-sm text-text-secondary">Se usa como remitente y correo de respuesta predeterminado.</p>
          </div>
          <Button variant="primary" onClick={() => setEmailOpen(true)}>Editar correo</Button>
        </div>
      </section>

      <section className="py-5 md:py-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3"><Globe size={19} className="mt-0.5 shrink-0 text-text-secondary" /><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold text-text-primary">Dominio personalizado</h2><span className="rounded-md border border-text-secondary/40 bg-surface px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-text-secondary">Enterprise</span></div><p className="mt-1 text-sm text-text-secondary">Usá tu propio dominio en enlaces y correos.</p></div></div>
          <Button variant="outline" onClick={() => setEnterpriseOpen(true)}>Ver opciones</Button>
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"><Lock size={16} className="mt-0.5 shrink-0" /><span>Los cambios se aplican a los eventos nuevos y a las comunicaciones futuras.</span></div>

      <div className="mt-8 border-t border-border-subtle pt-7"><CardSettingsForm onSaved={settings => setBranding(current => ({ ...current, card_settings: settings }))} /></div>
      <Dialog isOpen={identityOpen} onClose={() => !saving && setIdentityOpen(false)} title="Editar identidad visual" description="Actualizá el logo y el color que se comparten en todos tus eventos." size="wide">
        <div className="grid gap-5 sm:grid-cols-[140px_minmax(0,1fr)]">
          <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-4">{branding.logo_url ? <img src={branding.logo_url} alt="Vista previa del logotipo" className="h-full w-full object-contain" /> : <Palette className="text-text-muted" size={30} />}</div>
          <div className="space-y-4"><label className="block text-xs font-bold uppercase tracking-wide text-text-muted">URL del logotipo<input type="url" className="mt-2 w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary" value={branding.logo_url} onChange={(event) => setBranding((current) => ({ ...current, logo_url: event.target.value }))} placeholder="https://tudominio.com/logo.png" /></label><label className="block text-xs font-bold uppercase tracking-wide text-text-muted">Color principal<div className="mt-2 flex gap-3"><input type="color" aria-label="Color principal" value={branding.brand_color} onChange={(event) => setBranding((current) => ({ ...current, brand_color: event.target.value }))} className="h-11 w-14 rounded-lg border border-border bg-input-background p-1" /><input value={branding.brand_color} onChange={(event) => setBranding((current) => ({ ...current, brand_color: event.target.value }))} className="min-w-0 flex-1 rounded-xl border border-border bg-input-background px-3 text-sm text-text-primary" /></div></label><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"><Upload size={16} />Subir imagen<input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} disabled={saving} /></label></div>
        </div>
        <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => setIdentityOpen(false)} disabled={saving}>Cancelar</Button><Button onClick={handleSave} disabled={saving} leftIcon={<Save size={16} />}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button></div>
      </Dialog>

      <Dialog isOpen={emailOpen} onClose={() => !saving && setEmailOpen(false)} title="Correo de la organización" description="Definí el remitente que usarán las comunicaciones de tus eventos." size="wide">
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-text-primary">Nombre remitente<input className="mt-2 w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary" value={emailSettings.from_name || ''} onChange={(event) => setEmailSettings((current) => ({ ...current, from_name: event.target.value }))} placeholder={organizationName} /></label><label className="text-sm font-semibold text-text-primary">Correo remitente<input type="email" className="mt-2 w-full rounded-xl border border-border bg-input-background px-3 py-2.5 text-sm text-text-primary" value={emailSettings.from_email || ''} onChange={(event) => setEmailSettings((current) => ({ ...current, from_email: event.target.value }))} placeholder="eventos@tuorganizacion.com" /></label></div>
        <p className="mt-5 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-sm text-text-secondary"><Mail className="mr-2 inline text-brand-primary" size={17} />Si el dominio requiere verificación, te indicaremos los registros necesarios al guardar.</p>
        <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" onClick={() => setEmailOpen(false)} disabled={saving}>Cancelar</Button><Button onClick={handleSaveEmail} disabled={saving}>{saving ? 'Guardando…' : 'Guardar correo'}</Button></div>
      </Dialog>

      <Dialog isOpen={enterpriseOpen} onClose={() => setEnterpriseOpen(false)} title="Dominio personalizado" description="Usá tu dominio en enlaces públicos y correos para ofrecer una experiencia completamente propia." size="wide">
        <p className="rounded-xl border border-border-subtle bg-surface px-4 py-4 text-sm leading-6 text-text-secondary">Incluye dominio de eventos, remitente verificado y controles de DNS. Esta función está disponible en Enterprise.</p>
        <div className="mt-6 flex justify-end"><Button onClick={() => setEnterpriseOpen(false)}>Entendido</Button></div>
      </Dialog>
    </div>
  );
}
