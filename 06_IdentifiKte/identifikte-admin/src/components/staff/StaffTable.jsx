import React, { memo, useState } from 'react';
import { Shield, MoreHorizontal, Edit2, Eye, ShieldOff, ShieldCheck, Mail, Users, Search, Trash2, Crown, ScanLine, UserRoundCheck, Eye as EyeIcon } from 'lucide-react';
import { ROLE_LABELS, STATUS_LABELS } from './staffConstants';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { DropdownMenu, DropdownItem } from '../../components/ui/DropdownMenu';
import StaffDetailDrawer from './StaffDetailDrawer';

const ROLE_STYLES = {
  coordinator: { icon: Crown, className: 'border-brand-primary/30 bg-brand-primary/10 text-brand-primary' },
  lead: { icon: UserRoundCheck, className: 'border-blue-400/30 bg-blue-500/10 text-blue-300' },
  checker: { icon: ScanLine, className: 'border-violet-400/30 bg-violet-500/10 text-violet-300' },
  kiosk: { icon: EyeIcon, className: 'border-border bg-surface-elevated text-text-secondary' },
};

const getRelativeActivity = (value) => {
  if (!value) return 'Sin actividad';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin actividad';
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'Recién';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Ayer' : `Hace ${days} días`;
};

export default function StaffTable({
  staffList,
  loading,
  hasActiveFilters,
  onClearFilters,
  onAddStaff,
  onEdit,
  onDeactivate,
  onReactivate,
  onPermanentDelete,
  canUpdateStaff = false,
  canDeleteStaff = false,
}) {
  const [selectedStaff, setSelectedStaff] = useState(null);

  if (loading) {
    return (
      <div className="animate-pulse flex flex-col gap-4 p-4">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-16 bg-surface-elevated rounded-lg"></div>
        ))}
      </div>
    );
  }

  if (staffList.length === 0) {
    if (hasActiveFilters) {
      return (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center text-text-muted mb-4">
            <Search size={32} />
          </div>
          <h3 className="text-lg font-bold text-text-primary mb-2">No encontramos resultados</h3>
          <p className="text-sm text-text-secondary mb-6 max-w-sm">
            No hay miembros del staff que coincidan con los filtros aplicados.
          </p>
          <Button variant="secondary" onClick={onClearFilters}>Limpiar Filtros</Button>
        </div>
      );
    }
    
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <EmptyState 
          icon={Users} 
          title="El equipo está vacío" 
          message="Invita a otras personas para que te ayuden a gestionar el evento, escanear entradas o revisar las estadísticas." 
        />
        {onAddStaff && (
          <Button variant="primary" onClick={onAddStaff} className="mt-6">
            Agregar Staff
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto min-h-[400px]">
        {/* Desktop Table */}
        <table className="w-full text-sm text-left hidden md:table">
          <thead className="text-xs text-text-muted uppercase tracking-wider bg-surface-elevated border-b border-border">
            <tr>
              <th className="px-6 py-4 font-semibold">Miembro</th>
              <th className="px-6 py-4 font-semibold">Rol</th>
              <th className="px-6 py-4 font-semibold">Acceso</th>
              <th className="px-6 py-4 font-semibold">Última actividad</th>
              <th className="px-6 py-4 font-semibold text-right w-24">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle bg-background">
            {staffList.map((staff) => (
              <StaffRowDesktop
                key={staff.id}
                staff={staff}
                onOpenDetails={() => setSelectedStaff(staff)}
                onEdit={onEdit}
                onDeactivate={onDeactivate}
                onReactivate={onReactivate}
                onPermanentDelete={onPermanentDelete}
                canUpdateStaff={canUpdateStaff}
                canDeleteStaff={canDeleteStaff}
              />
            ))}
          </tbody>
        </table>

        {/* Mobile Cards */}
        <div className="md:hidden flex flex-col divide-y divide-border bg-background">
          {staffList.map((staff) => (
            <StaffRowMobile
              key={staff.id}
              staff={staff}
              onOpenDetails={() => setSelectedStaff(staff)}
              onEdit={onEdit}
              onDeactivate={onDeactivate}
              onReactivate={onReactivate}
              onPermanentDelete={onPermanentDelete}
              canUpdateStaff={canUpdateStaff}
              canDeleteStaff={canDeleteStaff}
            />
          ))}
        </div>
      </div>

      <StaffDetailDrawer staff={selectedStaff} onClose={() => setSelectedStaff(null)} />
    </>
  );
}

const StaffRowDesktop = memo(function StaffRowDesktop({ 
  staff, onOpenDetails, onEdit, onDeactivate, onReactivate, onPermanentDelete, canUpdateStaff, canDeleteStaff 
}) {
  const roleData = ROLE_LABELS[staff.role] || { label: staff.role };
  const statusData = STATUS_LABELS[staff.status] || { label: staff.status };
  const roleStyle = ROLE_STYLES[staff.role] || ROLE_STYLES.kiosk;
  const RoleIcon = roleStyle.icon;
  const isActive = staff.status === 'active';
  const isPending = staff.status === 'pending';

  return (
    <tr className="hover:bg-surface-overlay transition-colors group">
      {/* Miembro */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-text-muted font-bold uppercase shrink-0">
            {staff.full_name ? staff.full_name.charAt(0) : '?'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-text-primary text-base">{staff.full_name}</span>
            </div>
            <span className="text-xs text-text-secondary block mt-0.5">{staff.email}</span>
          </div>
        </div>
      </td>

      {/* Rol */}
      <td className="px-6 py-4">
        <span className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${roleStyle.className}`}>
          <RoleIcon size={16} aria-hidden="true" />{roleData.label}
        </span>
      </td>

      {/* Acceso */}
      <td className="px-6 py-4">
        <span className={`inline-flex items-center gap-2 text-sm font-medium ${
          isActive ? 'text-text-primary' : isPending ? 'text-warning' : 'text-danger'
        }`}>
          <span className={`h-2.5 w-2.5 rounded-full ${isActive ? 'bg-brand-primary' : isPending ? 'bg-blue-400' : 'bg-danger'}`} aria-hidden="true" />
          {statusData.label}
        </span>
      </td>

      {/* Última actividad */}
      <td className="px-6 py-4">
        <button type="button" onClick={onOpenDetails} className="text-left text-sm text-text-secondary hover:text-text-primary hover:underline">
          {getRelativeActivity(staff.last_activity_at || staff.updated_at || staff.created_at)}
        </button>
      </td>

      {/* Acciones */}
      <td className="px-6 py-4 text-right">
        <ActionMenu 
          staff={staff}
          onOpenDetails={onOpenDetails}
          onEdit={onEdit}
          onDeactivate={onDeactivate}
          onReactivate={onReactivate}
          onPermanentDelete={onPermanentDelete}
          canUpdateStaff={canUpdateStaff}
          canDeleteStaff={canDeleteStaff}
          isActive={isActive}
        />
      </td>
    </tr>
  );
});

const StaffRowMobile = memo(function StaffRowMobile({
  staff, onOpenDetails, onEdit, onDeactivate, onReactivate, onPermanentDelete, canUpdateStaff, canDeleteStaff
}) {
  const roleData = ROLE_LABELS[staff.role] || { label: staff.role };
  const statusData = STATUS_LABELS[staff.status] || { label: staff.status };
  const isActive = staff.status === 'active';
  const isPending = staff.status === 'pending';

  const activePermissionsCount = Object.values(staff.permissions || {}).filter(Boolean).length;

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-text-muted font-bold uppercase shrink-0">
            {staff.full_name ? staff.full_name.charAt(0) : '?'}
          </div>
          <div>
            <span className="font-semibold text-text-primary text-base block">{staff.full_name}</span>
            <span className="text-xs text-text-secondary block">{staff.email}</span>
          </div>
        </div>
        <ActionMenu 
          staff={staff}
          onOpenDetails={onOpenDetails}
          onEdit={onEdit}
          onDeactivate={onDeactivate}
          onReactivate={onReactivate}
          onPermanentDelete={onPermanentDelete}
          canUpdateStaff={canUpdateStaff}
          canDeleteStaff={canDeleteStaff}
          isActive={isActive}
        />
      </div>
      
      <div className="flex items-center gap-2 mt-2">
        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-surface border border-border text-text-primary">
          {roleData.label}
        </span>
        <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${
          isActive ? 'bg-semantic-success/10 text-success border-success/20' :
          isPending ? 'bg-warning/10 text-warning border-warning/20' :
          'bg-danger/10 text-danger border-danger/20'
        }`}>
          {statusData.label}
        </span>
        <button 
          onClick={onOpenDetails}
          className="ml-auto text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-1"
        >
          <Shield size={12} />
          {activePermissionsCount} permisos
        </button>
      </div>
    </div>
  );
});

function ActionMenu({ staff, onOpenDetails, onEdit, onDeactivate, onReactivate, onPermanentDelete, canUpdateStaff, canDeleteStaff, isActive }) {
  const showActions = canUpdateStaff || canDeleteStaff;
  
  if (!showActions) {
    return (
      <Button variant="ghost" size="sm" onClick={onOpenDetails}>Ver detalles</Button>
    );
  }

  return (
    <DropdownMenu
      trigger={
        <Button variant="ghost" size="sm" className="px-2" aria-label={`Abrir acciones de ${staff.full_name || staff.name || 'integrante del equipo'}`}>
          <MoreHorizontal size={18} className="text-text-muted group-hover:text-text-primary" />
        </Button>
      }
      align="right"
    >
      <DropdownItem icon={<Eye size={14} />} onClick={onOpenDetails}>
        Ver detalles
      </DropdownItem>
      
      {canUpdateStaff && onEdit && (
        <DropdownItem icon={<Edit2 size={14} />} onClick={() => onEdit(staff)}>
          Editar staff
        </DropdownItem>
      )}
      
      {canUpdateStaff && staff.status === 'pending' && (
        <DropdownItem icon={<Mail size={14} />} onClick={() => {/* Future: Re-send invite */}}>
          Reenviar invitación
        </DropdownItem>
      )}

      {canDeleteStaff && isActive && onDeactivate && (
        <div className="pt-1 mt-1 border-t border-border">
          <DropdownItem 
            icon={<ShieldOff size={14} />} 
            onClick={() => onDeactivate(staff)}
            className="text-danger hover:bg-danger/10 focus:bg-danger/10"
          >
            Desactivar acceso
          </DropdownItem>
        </div>
      )}

      {canUpdateStaff && !isActive && staff.status !== 'pending' && onReactivate && (
        <div className="pt-1 mt-1 border-t border-border">
          <DropdownItem 
            icon={<ShieldCheck size={14} />} 
            onClick={() => onReactivate(staff)}
            className="text-success hover:bg-success/10 focus:bg-success/10"
          >
            Reactivar acceso
          </DropdownItem>
        </div>
      )}

      {canDeleteStaff && onPermanentDelete && (
        <div className="pt-1 mt-1 border-t border-border">
          <DropdownItem 
            icon={<Trash2 size={14} />} 
            onClick={() => onPermanentDelete(staff)}
            className="text-danger hover:bg-danger/10 focus:bg-danger/10"
          >
            Eliminar miembro
          </DropdownItem>
        </div>
      )}
    </DropdownMenu>
  );
}
