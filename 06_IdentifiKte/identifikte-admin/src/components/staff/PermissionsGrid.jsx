import { ShieldAlert } from 'lucide-react';
import { PERMISSION_METADATA } from './staffConstants';

/**
 * Grid de checkboxes para permisos granulares.
 * Reutilizable en AddStaffModal y EditStaffModal.
 */
export default function PermissionsGrid({ permissions, onChange, disabled = false }) {
  const groups = [...new Set(PERMISSION_METADATA.map((p) => p.group))];

  return (
    <div className="perm-section">
      <div className="checkbox-info-banner">
        <ShieldAlert size={15} />
        <span>
          Los permisos se pre-seleccionan según el rol elegido. Podés personalizarlos libremente.
        </span>
      </div>

      {groups.map((group) => (
        <div key={group} className="perm-group">
          <span className="perm-group-label">{group}</span>
          <div className="permissions-grid">
            {PERMISSION_METADATA.filter((p) => p.group === group).map((perm) => (
              <label
                key={perm.key}
                className={`permission-checkbox-group ${disabled ? 'is-disabled' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(permissions[perm.key])}
                  onChange={() => onChange(perm.key)}
                  disabled={disabled}
                />
                <div className="permission-label-wrapper">
                  <span className="permission-title">{perm.label}</span>
                  <span className="permission-desc">{perm.desc}</span>
                </div>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
