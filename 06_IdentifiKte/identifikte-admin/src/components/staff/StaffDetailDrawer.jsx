import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import { Shield, Clock, Settings, UserCircle, Map, CreditCard, XCircle, CheckCircle2 } from 'lucide-react';
import { ROLE_LABELS, STATUS_LABELS, PERMISSION_METADATA } from './staffConstants';

// Icon mapping for categories
const CATEGORY_ICONS = {
  'Inscripciones': UserCircle,
  'Evento': Clock,
  'Staff': Shield,
  'Comercios': CreditCard,
  'Mapa operativo': Map,
  'Reportes': Settings,
  'Configuración': Settings,
};

export default function StaffDetailDrawer({ staff, onClose }) {
  if (!staff) return null;

  const roleData = ROLE_LABELS[staff.role] || { label: staff.role };
  const statusData = STATUS_LABELS[staff.status] || { label: staff.status };
  
  const activePermissions = Object.entries(staff.permissions || {})
    .filter(([, v]) => v)
    .map(([key]) => PERMISSION_METADATA.find(p => p.key === key) || { key, label: key, desc: '', group: 'Otros' });

  const categories = [...new Set(activePermissions.map(p => p.group))];

  return (
    <Dialog 
      isOpen={!!staff} 
      onClose={onClose} 
      title="Detalles del Miembro"
      size="drawer"
      className="md:max-w-md w-full"
    >
      <div className="flex flex-col h-full bg-background border-l border-border relative">
        <div className="p-6 border-b border-border bg-surface">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-14 h-14 rounded-full bg-brand-primary/20 text-brand-primary flex items-center justify-center text-xl font-bold uppercase shrink-0 border border-brand-primary/30">
              {staff.full_name ? staff.full_name.charAt(0) : '?'}
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-primary">{staff.full_name}</h2>
              <p className="text-sm text-text-secondary">{staff.email}</p>
            </div>
          </div>
          
          <div className="flex gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-surface-elevated border border-border text-text-primary">
              Rol: {roleData.label}
            </span>
            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${
              staff.status === 'active' ? 'bg-semantic-success/10 text-success border-success/20' :
              staff.status === 'pending' ? 'bg-warning/10 text-warning border-warning/20' :
              'bg-danger/10 text-danger border-danger/20'
            }`}>
              {statusData.label}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <section>
            <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider mb-4 flex items-center gap-2">
              <Shield size={16} className="text-brand-primary" />
              Nivel de Acceso ({activePermissions.length} permisos)
            </h3>
            
            {activePermissions.length === 0 ? (
              <div className="text-sm text-text-muted bg-surface rounded-lg p-4 border border-border text-center">
                Este miembro no tiene ningún permiso asignado.
              </div>
            ) : (
              <div className="space-y-4">
                {categories.map(cat => {
                  const perms = activePermissions.filter(p => p.group === cat);
                  const Icon = CATEGORY_ICONS[cat] || Shield;
                  return (
                    <div key={cat} className="bg-surface rounded-xl border border-border overflow-hidden">
                      <div className="bg-surface-elevated px-4 py-2 border-b border-border flex items-center gap-2">
                        <Icon size={14} className="text-text-muted" />
                        <h4 className="font-semibold text-text-primary text-sm">{cat}</h4>
                      </div>
                      <div className="divide-y divide-border">
                        {perms.map(p => (
                          <div key={p.key} className="px-4 py-3 flex gap-3">
                            <CheckCircle2 size={16} className="text-brand-primary shrink-0 mt-0.5" />
                            <div>
                              <p className="text-sm font-medium text-text-primary">{p.label}</p>
                              {p.desc && <p className="text-xs text-text-secondary mt-0.5">{p.desc}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </Dialog>
  );
}
