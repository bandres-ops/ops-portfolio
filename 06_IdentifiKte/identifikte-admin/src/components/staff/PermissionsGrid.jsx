import { ShieldAlert } from 'lucide-react';
import { PERMISSION_METADATA } from './staffConstants';
import { useAuth } from '../../context/AuthContext';

export default function PermissionsGrid({ permissions, onChange, disabled = false }) {
  const { user } = useAuth();
  
  // Filter out cashless.access if not enterprise and not superadmin
  const isEnterprise = user?.orgPlanName?.toLowerCase() === 'enterprise';
  const isSuperadmin = user?.accessScope === 'superadmin';
  const availableMetadata = PERMISSION_METADATA.filter(p => {
    if (p.key === 'cashless.access' && !isEnterprise && !isSuperadmin) return false;
    return true;
  });

  const groups = [...new Set(availableMetadata.map((p) => p.group))];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 p-3 text-sm text-brand-primary bg-brand-primary/10 border border-brand-primary/20 rounded-lg">
        <ShieldAlert size={16} className="shrink-0 mt-0.5" />
        <span>
          Los permisos se pre-seleccionan según el rol elegido. Podés personalizarlos libremente.
        </span>
      </div>

      {groups.map((group) => (
        <div key={group} className="space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary px-1">
            {group}
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 p-3 bg-surface-base border border-border-subtle rounded-lg">
            {availableMetadata.filter((p) => p.group === group).map((perm) => (
              <label
                key={perm.key}
                className={`flex items-start gap-3 p-2 rounded-md transition-colors ${
                  disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-surface-overlay'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-1 w-4 h-4 text-brand-primary border-border-default rounded focus:ring-brand-primary focus:ring-offset-surface-base"
                  checked={Boolean(permissions[perm.key])}
                  onChange={() => onChange(perm.key)}
                  disabled={disabled}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-text-primary leading-tight">
                    {perm.label}
                  </span>
                  <span className="text-xs text-text-secondary leading-snug">
                    {perm.desc}
                  </span>
                </div>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
