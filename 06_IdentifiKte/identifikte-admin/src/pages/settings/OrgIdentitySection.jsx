import { useState, useEffect } from 'react';

import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { validateFile } from '../../utils/fileValidation';
import { getErrorMessage } from '../../utils/errorHandler';
import { Upload, Palette, Save } from 'lucide-react';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';

export default function OrgIdentityPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
    <div className="space-y-6" data-tour="step-1">
      <PageErrorBanner message={error} onRetry={loadBranding} />
      
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Palette className="text-brand-green" size={20} /> Marca del Workspace
        </h3>

        <div className="space-y-8">
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-3">Logotipo Global</label>
            <div className="flex items-center gap-6">
              <div 
                className="w-24 h-24 rounded-full bg-surface-overlay border-2 border-dashed border-border-strong flex items-center justify-center overflow-hidden"
                style={{ borderColor: branding.brand_color }}
              >
                {branding.logo_url ? (
                  <img src={branding.logo_url} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <Palette className="text-text-tertiary" />
                )}
              </div>
              <div className="flex-1 space-y-3">
                <input 
                  type="text" 
                  className="w-full bg-surface-input border border-border-strong rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-green transition-all"
                  placeholder="https://tudominio.com/logo.png"
                  value={branding.logo_url}
                  onChange={e => setBranding({...branding, logo_url: e.target.value})}
                />
                <div className="flex items-center gap-4">
                  <span className="text-xs text-text-tertiary font-bold uppercase">O también puedes:</span>
                  <label className="cursor-pointer">
                    <span className="flex items-center gap-2 px-3 py-1.5 bg-surface-input border border-border-strong hover:bg-surface-elevated rounded-lg text-sm font-bold transition-colors">
                      <Upload size={14} /> Subir Imagen
                    </span>
                    <input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} disabled={saving} />
                  </label>
                </div>
                <p className="text-xs text-text-tertiary">Este logotipo se mostrará en todos tus eventos.</p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-3">Color Primario</label>
            <div className="flex items-center gap-4">
              <input 
                type="color" 
                className="w-12 h-12 rounded cursor-pointer border-0 p-0"
                value={branding.brand_color}
                onChange={e => setBranding({...branding, brand_color: e.target.value})}
              />
              <input 
                type="text" 
                className="w-32 bg-surface-input border border-border-strong rounded-lg px-3 py-2 text-sm uppercase font-mono focus:outline-none focus:ring-1 focus:ring-brand-green transition-all"
                value={branding.brand_color}
                onChange={e => setBranding({...branding, brand_color: e.target.value})}
              />
            </div>
          </div>
        </div>

        {/* Brand Preview */}
        <div className="mt-8 p-6 rounded-xl border border-border-default flex flex-col md:flex-row items-center justify-between gap-6 bg-surface-overlay overflow-hidden relative">
          <div className="absolute left-0 top-0 bottom-0 w-2" style={{ backgroundColor: branding.brand_color || '#00E887' }} />
          <div className="pl-4 flex items-center gap-4">
            {branding.logo_url && (
              <img src={branding.logo_url} alt="Logo Preview" className="h-10 w-auto rounded object-contain bg-surface-base p-1 border border-border-subtle" />
            )}
            <div>
              <p className="text-lg font-bold text-text-primary mb-0.5">Vista previa de la marca</p>
              <p className="text-sm text-text-secondary">Los componentes principales usarán este color.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <button className="flex-1 md:flex-none px-6 py-2 rounded-lg font-bold text-white transition-opacity hover:opacity-90 shadow-sm" style={{ backgroundColor: branding.brand_color || '#00E887' }}>
              Acción Principal
            </button>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-border-default flex justify-end">
          <Button variant="primary" onClick={handleSave} disabled={saving} className="gap-2">
            <Save size={16} />
            {saving ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
        </div>
      </div>
    </div>
  );
}
