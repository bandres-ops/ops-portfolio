import { useCallback, useEffect, useRef, useState, memo } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { Plus, Search, Pencil, Power, Loader2, AlertCircle, Users } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { Loader } from '../components/ui/Loader';
import { useDebounce } from '../hooks/useDebounce';

// ── Helpers ────────────────────────────────────────────────────────────────────

const EMPTY_FORM = { fullName: '', email: '', password: '' };

function validate(form, isEdit) {
  const errors = {};
  if (!form.fullName.trim()) errors.fullName = 'El nombre es obligatorio.';
  if (!form.email.trim()) errors.email = 'El email es obligatorio.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Email inválido.';
  if (!isEdit && !form.password.trim()) errors.password = 'La contraseña es obligatoria.';
  if (form.password && form.password.length < 8) errors.password = 'Mínimo 8 caracteres.';
  return errors;
}

// ── Admin Form Modal ───────────────────────────────────────────────────────────

function AdminModal({ mode, admin, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(
    mode === 'edit'
      ? { fullName: admin.name, email: admin.email, password: '' }
      : EMPTY_FORM
  );
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const isEdit = mode === 'edit';

  const handleChange = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined }));
    setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = validate(form, isEdit);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    setSubmitError('');
    try {
      const payload = { fullName: form.fullName.trim(), email: form.email.trim() };
      if (form.password) payload.password = form.password;
      if (!isEdit) {
        payload.password = form.password;
        await api.post('/api/superadmin/admins', payload);
        toast.success(`Administrador "${form.fullName.trim()}" creado. Se envió un email de bienvenida.`);
      } else {
        await api.patch(`/api/superadmin/admins/${admin.id}`, payload);
        toast.success(`Administrador actualizado correctamente.`);
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Error al guardar el administrador.';
      setSubmitError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title={isEdit ? 'Editar administrador' : 'Crear administrador'}
      description={isEdit ? 'Modificá los datos del administrador.' : 'Completá los datos para crear un nuevo administrador.'}
    >
      {submitError && (
        <div className="flex items-center gap-2 p-3 mb-4 text-sm text-semantic-error bg-semantic-error/10 rounded-md border border-semantic-error/20">
          <AlertCircle size={16} />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4 mt-4">
        <div className="space-y-1.5">
          <label htmlFor="admin-fullname" className="text-sm font-medium text-text-primary">Nombre completo</label>
          <Input
            id="admin-fullname"
            value={form.fullName}
            onChange={handleChange('fullName')}
            placeholder="Nombre y apellido"
            disabled={loading}
            error={!!errors.fullName}
          />
          {errors.fullName && <span className="text-xs text-semantic-error">{errors.fullName}</span>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-email" className="text-sm font-medium text-text-primary">Email</label>
          <Input
            id="admin-email"
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            placeholder="correo@ejemplo.com"
            disabled={loading}
            error={!!errors.email}
          />
          {errors.email && <span className="text-xs text-semantic-error">{errors.email}</span>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="text-sm font-medium text-text-primary">
            {isEdit ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña'}
          </label>
          <Input
            id="admin-password"
            type="password"
            value={form.password}
            onChange={handleChange('password')}
            placeholder={isEdit ? 'Nueva contraseña (opcional)' : 'Mínimo 8 caracteres'}
            disabled={loading}
            autoComplete="new-password"
            error={!!errors.password}
          />
          {errors.password && <span className="text-xs text-semantic-error">{errors.password}</span>}
        </div>

        <div className="pt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={loading}>
            {isEdit ? 'Guardar cambios' : 'Crear administrador'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ── Confirm Toggle Modal ───────────────────────────────────────────────────────

function ConfirmToggleModal({ admin, onClose, onConfirm, loading }) {
  const isActive = admin.status === 'active';
  
  return (
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title={isActive ? 'Desactivar administrador' : 'Activar administrador'}
    >
      <p className="text-text-secondary text-sm mt-4">
        {isActive
          ? `¿Seguro que querés desactivar a ${admin.name}? No podrá iniciar sesión hasta que lo reactives.`
          : `¿Querés reactivar a ${admin.name}? Podrá volver a iniciar sesión inmediatamente.`}
      </p>
      <div className="pt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button>
        <Button
          variant={isActive ? 'danger' : 'primary'}
          onClick={onConfirm}
          isLoading={loading}
          leftIcon={<Power size={16} />}
        >
          {isActive ? 'Desactivar' : 'Activar'}
        </Button>
      </div>
    </Dialog>
  );
}

// ── AdminRow Component ─────────────────────────────────────────────────────────

const AdminRow = memo(function AdminRow({ admin, setModal }) {
  return (
    <tr className="hover:bg-surface-elevated transition-colors group">
      <td className="px-6 py-4 font-bold text-text-primary">{admin.name}</td>
      <td className="px-6 py-4 text-[13px] text-text-secondary font-mono">{admin.email}</td>
      <td className="px-6 py-4">
        <span className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${
          admin.status === 'active' 
            ? 'bg-semantic-success/10 text-semantic-success border-semantic-success/20' 
            : 'bg-surface-elevated text-text-tertiary border-border-default'
        }`}>
          {admin.status === 'active' ? 'Activo' : 'Inactivo'}
        </span>
      </td>
      <td className="px-6 py-4 text-[13px] text-text-tertiary hidden md:table-cell">
        {new Date(admin.createdAt).toLocaleDateString('es-AR')}
      </td>
      <td className="px-6 py-4 text-right">
        <div className="flex justify-end gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            id={`btn-edit-admin-${admin.id}`}
            className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-overlay rounded transition-colors"
            title="Editar"
            onClick={() => setModal({ type: 'edit', admin })}
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            id={`btn-toggle-admin-${admin.id}`}
            className={`p-1.5 rounded transition-colors ${
              admin.status === 'active' 
                ? 'text-text-tertiary hover:text-semantic-warning hover:bg-semantic-warning/10' 
                : 'text-text-tertiary hover:text-semantic-success hover:bg-semantic-success/10'
            }`}
            title={admin.status === 'active' ? 'Desactivar' : 'Activar'}
            onClick={() => setModal({ type: 'toggle', admin })}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </td>
    </tr>
  );
});

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function AdminsPage() {
  const toast = useToast();
  const [admins, setAdmins] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [modal, setModal] = useState(null); // null | { type: 'create'|'edit'|'toggle', admin? }
  const [toggleLoading, setToggleLoading] = useState(false);
  const searchRef = useRef(null);

  const loadAdmins = useCallback(async () => {
    setPageError('');
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get('/api/superadmin/admins', { params });
      setAdmins(data.data.admins);
      setPagination(data.data.pagination);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'No se pudieron cargar los administradores.';
      setPageError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter]);

  useEffect(() => { void loadAdmins(); }, [loadAdmins]);

  // Debounce search handled by hook
  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    setPage(1);
  };

  const handleConfirmToggle = async () => {
    const admin = modal?.admin;
    if (!admin) return;
    setToggleLoading(true);
    try {
      await api.delete(`/api/superadmin/admins/${admin.id}`);
      const action = admin.status === 'active' ? 'desactivado' : 'activado';
      toast.success(`Administrador ${admin.name} ${action} correctamente.`);
      setModal(null);
      await loadAdmins();
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Error al cambiar el estado.';
      toast.error(msg);
    } finally {
      setToggleLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Administradores</h1>
            <p className="text-text-secondary mt-1">Gestión de cuentas de administradores de la plataforma</p>
          </div>
          <Button
            id="btn-create-admin"
            variant="primary"
            leftIcon={<Plus size={16} />}
            onClick={() => setModal({ type: 'create' })}
          >
            Crear administrador
          </Button>
        </div>

        <PageErrorBanner message={pageError} onRetry={loadAdmins} />

        {/* Filtros */}
        <div className="mb-6 flex flex-col md:flex-row gap-4">
          <div className="w-full md:w-96 relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-tertiary">
              <Search size={16} />
            </div>
            <input
              ref={searchRef}
              id="search-admins"
              type="text"
              className="w-full h-11 pl-10 pr-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all placeholder:text-text-tertiary text-text-primary"
              placeholder="Buscar por nombre o email..."
              value={search}
              onChange={handleSearchChange}
            />
          </div>
          <div className="w-full md:w-48">
            <select
              id="filter-admin-status"
              className="w-full h-11 px-4 bg-surface-base border border-border-subtle rounded-xl text-sm focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all text-text-primary"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="">Todos los estados</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </select>
          </div>
        </div>

        {/* Tabla */}
        <div className="flex flex-col">
          <div className="overflow-x-auto min-h-[400px] bg-surface-base border border-border-subtle rounded-xl">
            {loading ? (
              <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
                <Loader className="w-8 h-8 mb-4" />
                <p className="text-sm font-medium">Cargando administradores...</p>
              </div>
            ) : admins.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[400px] text-text-secondary text-center px-4 border-2 border-dashed border-border-subtle m-4 rounded-xl">
                <div className="w-12 h-12 rounded-full bg-surface-elevated flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-text-tertiary" />
                </div>
                <h3 className="text-lg font-bold text-text-primary mb-1">
                  {search || statusFilter ? 'No se encontraron resultados' : 'Sin administradores'}
                </h3>
                <p className="text-sm mb-4">
                  {search || statusFilter 
                    ? 'Probá cambiando los filtros o la búsqueda para encontrar lo que buscás.' 
                    : 'Todavía no hay cuentas de administrador en la plataforma.'}
                </p>
                {!(search || statusFilter) && (
                  <Button variant="secondary" onClick={() => setModal({ type: 'create' })} leftIcon={<Plus size={16} />}>
                    Crear el primero
                  </Button>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-elevated/50 text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky top-0 z-10">
                  <tr>
                    <th className="px-6 py-4 whitespace-nowrap">Nombre</th>
                    <th className="px-6 py-4 whitespace-nowrap">Email</th>
                    <th className="px-6 py-4 whitespace-nowrap">Estado</th>
                    <th className="px-6 py-4 whitespace-nowrap hidden md:table-cell">Creado</th>
                    <th className="px-6 py-4 whitespace-nowrap text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {admins.map((admin) => (
                    <AdminRow key={admin.id} admin={admin} setModal={setModal} />
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Paginación */}
        {pagination.pages > 1 && (
          <div className="mt-6 flex items-center justify-between text-sm text-text-secondary">
            <span>
              {pagination.total} administrador{pagination.total !== 1 ? 'es' : ''}
            </span>
            <div className="flex items-center gap-4">
              <Button
                variant="secondary"
                size="compact"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={loading || page <= 1}
              >
                Anterior
              </Button>
              <span className="font-medium text-text-primary">{page} / {pagination.pages}</span>
              <Button
                variant="secondary"
                size="compact"
                onClick={() => setPage((p) => p + 1)}
                disabled={loading || page >= pagination.pages}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Modales */}
      {(modal?.type === 'create' || modal?.type === 'edit') && (
        <AdminModal
          mode={modal.type}
          admin={modal.admin}
          onClose={() => setModal(null)}
          onSaved={loadAdmins}
        />
      )}
      {modal?.type === 'toggle' && (
        <ConfirmToggleModal
          admin={modal.admin}
          onClose={() => setModal(null)}
          onConfirm={handleConfirmToggle}
          loading={toggleLoading}
        />
      )}
    </div>
  );
}
