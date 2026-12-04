import { useState, useMemo, useEffect } from 'react';
import { AlertCircle, CheckCircle2, Search, Shield, Info, ChevronDown, ChevronRight, ChevronUp, Crown, UserRoundCheck, ScanLine, Eye, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { DEFAULT_ROLE_PERMISSIONS, ROLE_OPTIONS, PERMISSION_METADATA } from './staffConstants';
import ResetPasswordModal from './ResetPasswordModal';

function validate({ fullName, email }, isEdit) {
  const errs = {};
  if (!fullName.trim()) errs.fullName = 'El nombre completo es obligatorio.';
  if (!isEdit) {
    if (!email.trim()) {
      errs.email = 'El correo electrónico es obligatorio.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = 'Debe ser un correo electrónico válido.';
    }
  }
  return errs;
}

export default function StaffModal({ isOpen, onClose, onSubmit, onResetPassword, initialData = null, isEdit = false }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [fullName, setFullName] = useState(initialData?.full_name || '');
  const [email, setEmail] = useState(initialData?.email || '');
  const [role, setRole] = useState(initialData?.role || 'checker');
  const [permissions, setPermissions] = useState({ ...DEFAULT_ROLE_PERMISSIONS[initialData?.role || 'checker'], ...initialData?.permissions });
  const [status, setStatus] = useState(initialData?.status || 'active');
  
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedGroups, setExpandedGroups] = useState({});
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  useEffect(() => {
    if (initialData && isOpen) {
      setFullName(initialData.full_name || '');
      setEmail(initialData.email || '');
      setRole(initialData.role || 'checker');
      setPermissions({ ...DEFAULT_ROLE_PERMISSIONS[initialData.role || 'checker'], ...initialData.permissions });
      setStatus(initialData.status || 'active');
      setErrors({});
      setSubmitError('');
      setResetModalOpen(false);
      setPermissionsOpen(false);
    } else if (!initialData && isOpen) {
      setFullName('');
      setEmail('');
      setRole('checker');
      setPermissions(DEFAULT_ROLE_PERMISSIONS['checker']);
      setStatus('active');
      setErrors({});
      setSubmitError('');
      setResetModalOpen(false);
      setPermissionsOpen(false);
    }
  }, [initialData, isOpen]);

  const availableMetadata = useMemo(() => PERMISSION_METADATA, []);

  const groups = useMemo(() => [...new Set(availableMetadata.map((p) => p.group))], [availableMetadata]);

  // Open all accordions if there is a search term, else use state
  const isGroupExpanded = (group) => {
    if (searchTerm) return true;
    return Boolean(expandedGroups[group]);
  };

  const toggleGroup = (group) => {
    setExpandedGroups(prev => ({ ...prev, [group]: !isGroupExpanded(group) }));
  };

  const handleRoleChange = async (newRole) => {
    if (JSON.stringify(permissions) !== JSON.stringify(DEFAULT_ROLE_PERMISSIONS[role])) {
      if (!(await confirm({
        title: 'Cambiar rol',
        description: 'Cambiar el rol restablecerá los permisos personalizados. ¿Deseas continuar?',
        confirmLabel: 'Cambiar rol',
      }))) {
        return;
      }
    }
    setRole(newRole);
    setPermissions(DEFAULT_ROLE_PERMISSIONS[newRole] || {});
  };

  const handlePermissionToggle = (key) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    const errs = validate({ fullName, email }, isEdit);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const payload = isEdit 
        ? { role, permissions, status }
        : { fullName: fullName.trim(), email: email.trim().toLowerCase(), role, permissions };
        
      const response = await onSubmit(payload);
      
      toast.success(isEdit ? `Cambios en "${fullName.trim()}" guardados.` : `Staff "${fullName.trim()}" agregado correctamente.`);
      
      onClose();
    } catch (err) {
      const msg = err.response?.data?.error?.message || (isEdit ? 'No se pudo actualizar el staff.' : 'No se pudo agregar al staff. Revisá los datos.');
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordConfirm = async (customPassword) => {
    if (!initialData?.id || !onResetPassword) return;
    
    setLoading(true);
    setSubmitError('');
    try {
      await onResetPassword(initialData.id, customPassword.trim() || undefined);
      setResetModalOpen(false);
      toast.success('Se ha enviado un correo con el enlace para configurar la contraseña.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Error al restablecer la contraseña.';
      setSubmitError(msg);
      toast.error(msg);
      setResetModalOpen(false); // Close reset modal on error and show error in main modal
    } finally {
      setLoading(false);
    }
  };

  const defaultPerms = DEFAULT_ROLE_PERMISSIONS[role] || {};
  const activeCount = Object.values(permissions).filter(Boolean).length;
  const isCustom = JSON.stringify(permissions) !== JSON.stringify(defaultPerms);
  
  const activeCategories = groups.filter(g => 
    availableMetadata.filter(p => p.group === g).some(p => permissions[p.key])
  );
  const roleCards = {
    coordinator: { icon: Crown, title: 'Coordinador', description: 'Acceso completo para la operación del evento.' },
    lead: { icon: UserRoundCheck, title: 'Supervisor', description: 'Puede supervisar, resolver incidencias y ver reportes.' },
    checker: { icon: ScanLine, title: 'Controlador', description: 'Puede validar accesos y gestionar asistentes.' },
    kiosk: { icon: Eye, title: 'Solo lectura', description: 'Solo puede consultar información del evento.' },
  };
  const customPermissionCount = Object.keys({ ...defaultPerms, ...permissions })
    .filter((key) => Boolean(permissions[key]) !== Boolean(defaultPerms[key])).length;
  const groupDescriptions = {
    Evento: 'Gestión general del evento, configuración y datos principales.',
    Inscripciones: 'Gestión de inscripciones, datos de asistentes y pagos.',
    'Operación en vivo · Incidentes': 'Acreditación, control de acceso y actividad en tiempo real.',
    Staff: 'Gestión de miembros, roles y accesos del equipo.',
    Comercios: 'Acceso a la operación comercial del evento.',
  };
  const resetPermissionsToRole = () => setPermissions({ ...(DEFAULT_ROLE_PERMISSIONS[role] || {}) });

  return (
    <>
      <Dialog 
        isOpen={isOpen} 
        onClose={() => !loading && onClose()} 
        size="full"
        className="w-full md:max-w-5xl h-[100dvh] md:h-[90vh] md:max-h-[850px] flex flex-col p-0 overflow-hidden outline-none"
      >
        <div className="flex items-start justify-between p-5 md:p-6 border-b border-border bg-background shrink-0 z-10 shadow-sm">
          <div>
            <h2 className="text-xl font-bold text-text-primary">
              {isEdit ? "Editar acceso" : "Agregar miembro"}
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              {isEdit ? `${fullName} · ${roleCards[role]?.title || 'Sin rol'}` : "Invita a una persona y define qué podrá hacer dentro de este evento."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !loading && onClose()}
            className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>
        
          <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 h-full overflow-hidden">
            
            {submitError && (
              <div className="shrink-0 flex items-center gap-2 p-3 mx-5 md:mx-6 mt-4 text-sm text-danger bg-semantic-error/10 border border-semantic-error/20 rounded-md">
                <AlertCircle size={16} className="shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 md:p-6 custom-scrollbar">
              {isEdit && (
                <section className="mb-7 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface-elevated px-5 py-4">
                  <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-surface border border-border text-text-primary"><Shield size={20} aria-hidden="true" /></span><div><p className="font-semibold text-text-primary">{roleCards[role]?.title}</p><p className="text-xs text-text-secondary">Rol base</p></div></div>
                  <div className="hidden h-9 w-px bg-border sm:block" />
                  <div><p className="font-semibold text-text-primary">{activeCount} permisos activos</p><p className="text-xs text-text-secondary">Del rol base</p></div>
                  <div className="hidden h-9 w-px bg-border sm:block" />
                  <div className={customPermissionCount ? 'text-warning' : 'text-text-secondary'}><p className="font-semibold">{customPermissionCount} ajustes personalizados</p><p className="text-xs">Difieren del rol</p></div>
                  <Button type="button" variant="secondary" size="sm" className="ml-auto" leftIcon={<RotateCcw size={15} />} onClick={resetPermissionsToRole} disabled={!customPermissionCount || loading}>Restablecer al rol</Button>
                </section>
              )}
              <div className={`grid grid-cols-1 gap-8 ${isEdit ? '' : 'lg:grid-cols-3'}`}>
                
                {/* LEFT COLUMN: Data, Roles, Permissions */}
                <div className={isEdit ? 'space-y-8' : 'lg:col-span-2 space-y-8'}>
                  
                  {/* A. DATOS DEL MIEMBRO */}
                  <section className={isEdit ? 'hidden' : ''}>
                    <h3 className="text-sm uppercase tracking-wider font-bold text-text-muted mb-3 flex items-center gap-2">
                      1. Datos del miembro
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="staff-fullname" className="text-sm font-semibold text-text-primary">Nombre Completo</label>
                        <Input
                          id="staff-fullname"
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setErrors((c) => ({ ...c, fullName: undefined }));
                          }}
                          placeholder="Ej. María García"
                          disabled={loading}
                          error={!!errors.fullName}
                          autoFocus={!isEdit}
                        />
                        {errors.fullName && <span className="text-xs text-danger">{errors.fullName}</span>}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="staff-email" className="text-sm font-semibold text-text-primary">Correo Electrónico</label>
                        <Input
                          id="staff-email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setErrors((c) => ({ ...c, email: undefined }));
                          }}
                          placeholder="maria@ejemplo.com"
                          disabled={loading || isEdit}
                          error={!!errors.email}
                        />
                        {errors.email ? (
                          <span className="text-xs text-danger">{errors.email}</span>
                        ) : (
                          isEdit && (
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-xs text-text-muted">El correo no se puede modificar.</span>
                              <button
                                type="button"
                                onClick={() => setResetModalOpen(true)}
                                disabled={loading}
                                className="text-xs font-semibold text-warning hover:text-warning/80 transition-colors"
                              >
                                Restablecer contraseña
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </section>

                  <hr className={isEdit ? 'hidden' : 'border-border/60'} />

                  {/* B. ROL */}
                  <section className={isEdit ? 'hidden' : ''}>
                    <h3 className="text-lg font-bold text-text-primary mb-1">Rol en el evento</h3>
                    <p className="mb-5 text-sm text-text-secondary">Seleccioná el nivel de acceso que mejor se adapta a sus responsabilidades.</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {ROLE_OPTIONS.map((opt) => {
                        const isSelected = role === opt.value;
                        const card = roleCards[opt.value];
                        const RoleIcon = card.icon;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => !loading && handleRoleChange(opt.value)}
                            disabled={loading}
                            className={`relative min-h-40 rounded-xl border p-5 text-left transition-colors ${
                              isSelected 
                                ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-brand-glow'
                                : 'bg-surface border-border text-text-secondary hover:border-border-strong hover:text-text-primary'
                            }`}
                          >
                            <span className={`absolute right-4 top-4 h-4 w-4 rounded-full border-2 ${isSelected ? 'border-brand-primary bg-brand-primary shadow-[inset_0_0_0_3px_var(--color-surface)]' : 'border-text-muted'}`} aria-hidden="true" />
                            <RoleIcon size={27} className="mb-5" aria-hidden="true" />
                            <span className="block text-base font-bold">{card.title}</span>
                            <span className="mt-2 block text-sm leading-5 text-text-secondary">{card.description}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <hr className={isEdit ? 'hidden' : 'border-border/60'} />

                  {/* C. PERMISOS */}
                  <section>
                    <button
                      type="button"
                      onClick={() => setPermissionsOpen((open) => !open)}
                      aria-expanded={permissionsOpen}
                      className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface-elevated px-4 py-4 text-left transition-colors hover:bg-surface-hover"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary"><SlidersHorizontal size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-text-primary">Permisos personalizados</span>
                        <span className="mt-0.5 block text-sm text-text-secondary">Ajustá sólo lo necesario. Los cambios se aplican sobre los permisos del rol.</span>
                      </span>
                      <span className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${customPermissionCount ? 'bg-warning/10 text-warning' : 'bg-surface text-text-secondary'}`}>{customPermissionCount} ajustes</span>
                      {permissionsOpen ? <ChevronUp size={20} className="text-text-muted" /> : <ChevronDown size={20} className="text-text-muted" />}
                    </button>

                    {permissionsOpen && (
                      <div className="mt-4">
                        <div className="relative mb-4">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input 
                          type="text" 
                          placeholder="Buscar permiso..."
                          value={searchTerm}
                          onChange={e => setSearchTerm(e.target.value)}
                          className="w-full sm:w-64 pl-9 pr-3 py-1.5 text-sm bg-surface border border-border rounded-lg focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary text-text-primary placeholder:text-text-muted"
                        />
                      </div>

                    <div className="space-y-3">
                      {groups.map(group => {
                        const groupPerms = availableMetadata.filter(p => p.group === group);
                        const filteredPerms = groupPerms.filter(p => 
                          p.label.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.desc.toLowerCase().includes(searchTerm.toLowerCase())
                        );
                        
                        if (filteredPerms.length === 0) return null;
                        
                        const groupActiveCount = filteredPerms.filter(p => permissions[p.key]).length;
                        const expanded = isGroupExpanded(group);

                        return (
                          <div key={group} className="bg-surface border border-border rounded-xl overflow-hidden transition-all">
                            <button
                              type="button"
                              onClick={() => toggleGroup(group)}
                              className="w-full px-4 py-3 bg-surface-elevated flex justify-between items-center hover:bg-surface-hover transition-colors"
                            >
                              <div className="flex items-center gap-3 text-left">
                                {expanded ? <ChevronDown size={18} className="text-text-muted" /> : <ChevronRight size={18} className="text-text-muted" />}
                                <div>
                                  <h4 className="font-semibold text-text-primary text-sm">{group}</h4>
                                  <p className="mt-0.5 text-xs font-normal text-text-muted">{groupDescriptions[group] || 'Permisos de esta sección.'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                {groupActiveCount > 0 && (
                                  <span className="text-xs text-brand-primary font-bold bg-brand-primary/10 px-2 py-0.5 rounded-md">
                                    {groupActiveCount} / {filteredPerms.length}
                                  </span>
                                )}
                              </div>
                            </button>
                            
                            {expanded && (
                              <div className="divide-y divide-border border-t border-border">
                                {filteredPerms.map((perm) => {
                                  const isActive = Boolean(permissions[perm.key]);
                                  const isDefault = Boolean(defaultPerms[perm.key]);
                                  const isModified = isActive !== isDefault;

                                  return (
                                    <label
                                      key={perm.key}
                                      className={`flex items-start gap-3 p-4 transition-colors ${
                                        isModified ? 'bg-warning/5' : ''
                                      } ${
                                        loading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-surface-hover'
                                      }`}
                                    >
                                      <div className="order-2 ml-auto flex items-center pt-0.5">
                                        <input
                                          type="checkbox"
                                          className="peer sr-only"
                                          checked={isActive}
                                          onChange={() => !loading && handlePermissionToggle(perm.key)}
                                          disabled={loading}
                                        />
                                        <span className="relative h-6 w-11 rounded-full bg-surface-hover transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-text-secondary after:transition-transform peer-checked:bg-brand-primary peer-checked:after:translate-x-5 peer-checked:after:bg-background peer-focus-visible:ring-2 peer-focus-visible:ring-brand-primary" aria-hidden="true" />
                                      </div>
                                      <div className="flex flex-col gap-1 flex-1">
                                        <div className="flex items-center gap-2">
                                          <span className={`text-sm font-semibold ${isActive ? 'text-text-primary' : 'text-text-secondary'}`}>
                                            {perm.label}
                                          </span>
                                          {isModified && (
                                            <span className="text-[10px] font-bold uppercase tracking-wide bg-warning/10 text-warning px-1.5 py-0.5 rounded border border-warning/20">
                                              Modificado
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-xs text-text-muted leading-relaxed pr-4">
                                          {perm.desc}
                                        </span>
                                      </div>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      
                      {groups.every(g => availableMetadata.filter(p => p.group === g && (p.label.toLowerCase().includes(searchTerm.toLowerCase()) || p.desc.toLowerCase().includes(searchTerm.toLowerCase()))).length === 0) && (
                        <div className="text-center py-10 text-text-muted bg-surface rounded-xl border border-border border-dashed">
                          No se encontraron permisos que coincidan con la búsqueda.
                        </div>
                      )}
                    </div>
                      </div>
                    )}
                  </section>
                </div>

                {/* RIGHT COLUMN: Summary */}
                {!isEdit && <div className="lg:col-span-1 hidden md:block">
                  <div className="sticky top-0 space-y-4">
                    <div className="bg-surface-elevated border border-border rounded-xl p-5 shadow-sm">
                      <h3 className="font-bold text-text-primary text-base mb-5 flex items-center gap-2">
                        <Shield size={16} className="text-brand-primary" />
                        Acceso actual
                      </h3>
                      
                      <div className="space-y-4">
                        <div>
                          <span className="text-xs text-text-muted font-semibold">MIEMBRO</span>
                          <p className="font-semibold text-text-primary text-sm truncate mt-0.5">{fullName || 'Sin nombre'}</p>
                          <p className="text-xs text-text-secondary truncate">{email || 'Sin correo'}</p>
                        </div>
                        
                        <div className="pt-3 border-t border-border">
                          <span className="text-xs text-text-muted font-semibold">ROL</span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-semibold text-text-primary text-sm">{ROLE_OPTIONS.find(o => o.value === role)?.label}</span>
                          </div>
                        </div>
                        
                        <div className="pt-3 border-t border-border">
                          <div className="flex justify-between items-center mb-2">
                            <span className="text-xs text-text-muted font-semibold uppercase">Accesos</span>
                            <span className="text-xs font-bold text-text-primary">{activeCount} permisos</span>
                          </div>
                          <ul className="space-y-2 text-sm text-text-secondary">
                            {activeCategories.length > 0 ? activeCategories.map(cat => (
                              <li key={cat} className="flex items-center gap-2">
                                <CheckCircle2 size={14} className="text-brand-primary shrink-0" />
                                <span>{cat}</span>
                              </li>
                            )) : (
                              <li className="text-xs italic">Sin permisos</li>
                            )}
                          </ul>
                        </div>

                        {isEdit && (
                          <div className="flex items-center gap-2 border-t border-border pt-3 text-sm text-text-secondary">
                            <span className={`h-2.5 w-2.5 rounded-full ${status === 'active' ? 'bg-brand-primary' : status === 'suspended' ? 'bg-danger' : 'bg-blue-400'}`} aria-hidden="true" />
                            {status === 'active' ? 'Activo' : status === 'suspended' ? 'Suspendido' : 'Inactivo'}
                          </div>
                        )}
                        
                        {isCustom && (
                          <div className="mt-4 p-3 bg-warning/10 border border-warning/20 rounded-lg flex gap-2 items-start text-xs text-warning">
                            <Info size={14} className="shrink-0 mt-0.5" />
                            <p>
                              Has personalizado los permisos. Cambiar de rol restablecerá estos ajustes.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>}

              </div>
            </div>

            <div className="shrink-0 p-5 md:p-6 border-t border-border bg-background flex flex-col-reverse sm:flex-row justify-end gap-3 z-10">
              <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="w-full sm:w-auto">
                Cancelar
              </Button>
              <Button type="submit" variant="primary" isLoading={loading} className="w-full sm:w-auto">
                {isEdit ? 'Guardar Cambios' : 'Enviar Invitación'}
              </Button>
            </div>
          </form>
      </Dialog>
      
      <ResetPasswordModal
        isOpen={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirm={handleResetPasswordConfirm}
        staffName={initialData?.full_name || ''}
        loading={loading}
      />
    </>
  );
}
