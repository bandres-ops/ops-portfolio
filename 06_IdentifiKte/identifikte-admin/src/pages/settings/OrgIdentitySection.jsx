import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { validateFile } from '../../utils/fileValidation';
import { getErrorMessage } from '../../utils/errorHandler';
import { Globe, Mail, Palette, Save, Upload } from 'lucide-react';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';

export default function OrgIdentityPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(null);
  
  const [branding, setBranding] = useState({
    logo_url: '',
    brand_color: '#000000',
    social_links: {}
  });

  const loadBranding = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/api/organization/branding');
      if (res.data.data) {
        setBranding({
          logo_url: res.data.data.branding?.logo_url || '',
          brand_color: res.data.data.branding?.brand_color || '#000000',
          social_links: res.data.data.branding?.social_links || {}
        });
      }
    } catch (err) {
      console.error(err);
      setError('Error cargando configuración visual.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBranding();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.put('/api/organization/branding', { branding });
      toast.success('Identidad visual actualizada');
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos guardar los cambios'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const { isValid, error } = validateFile(file, { maxSizeMB: 2, allowedMimeTypes: ['image/*'] });
    if (!isValid) {
      toast.error(error);
      return;
    }

    try {
      setSaving(true);
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/api/organization/branding/upload-logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setBranding({ ...branding, logo_url: res.data.data.logo_url });
      toast.success('Logotipo subido exitosamente');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Error al subir el logotipo'));
    } finally {
      setSaving(false);
    }
  };


  if (loading) return <div className="p-8 space-y-6"><Skeleton className="h-8 w-48" /><div className="space-y-4"><Skeleton className="h-32 w-full" /><Skeleton className="h-12 w-full" /></div></div>;

  return (
    <div className="space-y-5" data-tour="step-1">
      <PageErrorBanner message={error} onRetry={loadBranding} />
      <section className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-4 p-5 md:p-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-background" style={{ borderColor: branding.brand_color }}>
            {branding.logo_url ? <img src={branding.logo_url} alt="Logotipo de la organización" className="h-full w-full object-cover" /> : <Palette className="text-text-muted" />}
          </div>
          <div className="min-w-0 flex-1"><h3 className="font-bold text-text-primary">Identidad visual</h3><p className="mt-1 text-sm text-text-secondary">Logo y color principal compartidos en todos tus eventos.</p><span className="mt-3 block h-5 w-5 rounded-md" style={{ backgroundColor: branding.brand_color }} aria-label="Color principal" /></div>
          <Button variant="outline" onClick={() => setEditing((current) => !current)}>{editing ? 'Cerrar edición' : 'Editar identidad'}</Button>
        </div>
        {editing && <div className="space-y-4 border-t border-border-subtle p-5 md:p-6"><label className="block text-xs font-bold uppercase tracking-wide text-text-muted">URL del logotipo<input type="text" className="mt-2 w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-text-primary outline-none focus:border-brand-primary" placeholder="https://tudominio.com/logo.png" value={branding.logo_url} onChange={e => setBranding({ ...branding, logo_url: e.target.value })} /></label><div className="flex flex-wrap items-center justify-between gap-3"><label className="cursor-pointer"><span className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-input-background px-3 text-sm font-semibold text-text-primary"><Upload size={15} />Subir imagen</span><input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} disabled={saving} /></label><Button variant="primary" onClick={handleSave} disabled={saving} leftIcon={<Save size={16} />}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button></div></div>}
      </section>
      <section className="overflow-hidden rounded-2xl border border-border bg-surface"><div className="flex flex-wrap items-center gap-4 p-5 md:p-6"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary"><Mail size={19} /></span><div className="min-w-0 flex-1"><h3 className="font-bold text-text-primary">Correo de la organización</h3><p className="mt-1 text-sm text-text-secondary">Configurá el remitente y las verificaciones de tus comunicaciones.</p></div><Link to="/settings/domain"><Button variant="outline" size="compact">Gestionar correo</Button></Link></div></section>
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-border bg-background/30 p-5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-input-background text-text-secondary"><Globe size={19} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-text-primary">Dominio personalizado</h3><span className="rounded-md border border-brand-primary/35 bg-brand-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-primary">Enterprise</span></div><p className="mt-1 text-sm text-text-secondary">Usá tu propio dominio en enlaces y correos.</p></div><Link to="/settings/domain"><Button variant="outline" size="compact">Ver opciones</Button></Link></section>
    </div>
  );
}
