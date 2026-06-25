import { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { Plus, Search, Pencil, Power, X, Loader2, AlertCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import './AdminsPage.css';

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

  // Close on Escape
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', handler); document.body.style.overflow = ''; };
  }, [loading, onClose]);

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
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal-card card admins-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
        <div className="modal-header">
          <div>
            <h2 id="admin-modal-title" className="modal-title">
              {isEdit ? 'Editar administrador' : 'Crear administrador'}
            </h2>
            <p className="modal-subtitle">
              {isEdit ? 'Modificá los datos del administrador.' : 'Completá los datos para crear un nuevo administrador.'}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {submitError && (
          <div className="admins-modal-error">
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="admins-form">
          <div className="form-group">
            <label htmlFor="admin-fullname">Nombre completo</label>
            <input
              id="admin-fullname"
              className="input-field"
              value={form.fullName}
              onChange={handleChange('fullName')}
              placeholder="Nombre y apellido"
              disabled={loading}
            />
            {errors.fullName && <span className="field-error">{errors.fullName}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              className="input-field"
              value={form.email}
              onChange={handleChange('email')}
              placeholder="correo@ejemplo.com"
              disabled={loading}
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="admin-password">
              {isEdit ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña'}
            </label>
            <input
              id="admin-password"
              type="password"
              className="input-field"
              value={form.password}
              onChange={handleChange('password')}
              placeholder={isEdit ? 'Nueva contraseña (opcional)' : 'Mínimo 8 caracteres'}
              disabled={loading}
              autoComplete={isEdit ? 'new-password' : 'new-password'}
            />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? <Loader2 size={16} className="spinner" /> : null}
              {loading ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear administrador'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Confirm Toggle Modal ───────────────────────────────────────────────────────

function ConfirmToggleModal({ admin, onClose, onConfirm, loading }) {
  const isActive = admin.status === 'active';
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', handler); document.body.style.overflow = ''; };
  }, [loading, onClose]);

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal-card card admins-confirm-modal" role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="modal-title">{isActive ? 'Desactivar administrador' : 'Activar administrador'}</h2>
          <button type="button" className="modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <p className="admins-confirm-text">
          {isActive
            ? `¿Seguro que querés desactivar a ${admin.name}? No podrá iniciar sesión hasta que lo reactives.`
            : `¿Querés reactivar a ${admin.name}? Podrá volver a iniciar sesión inmediatamente.`}
        </p>
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose} disabled={loading}>Cancelar</button>
          <button
            className={isActive ? 'btn-danger' : 'btn-primary'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? <Loader2 size={16} className="spinner" /> : <Power size={16} />}
            {loading ? 'Procesando...' : isActive ? 'Desactivar' : 'Activar'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function AdminsPage() {
  const toast = useToast();
  const [admins, setAdmins] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [search, setSearch] = useState('');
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
      if (search.trim()) params.search = search.trim();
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
  }, [page, search, statusFilter]);

  useEffect(() => { void loadAdmins(); }, [loadAdmins]);

  // Debounce search
  const searchTimeout = useRef(null);
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => setPage(1), 300);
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
    <div className="layout">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Administradores</h1>
            <p className="page-subtitle">Gestión de cuentas de administradores de la plataforma</p>
          </div>
          <button
            id="btn-create-admin"
            className="btn-primary"
            onClick={() => setModal({ type: 'create' })}
          >
            <Plus size={16} />
            Crear administrador
          </button>
        </div>

        <PageErrorBanner message={pageError} onRetry={loadAdmins} />

        {/* Filtros */}
        <div className="admins-filters">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              ref={searchRef}
              id="search-admins"
              type="text"
              placeholder="Buscar por nombre o email..."
              className="input-field search-input"
              value={search}
              onChange={handleSearchChange}
            />
          </div>
          <select
            id="filter-admin-status"
            className="input-field admins-status-filter"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>
        </div>

        {/* Tabla */}
        <div className="card admins-table-card">
          {loading ? (
            <div className="loading-state">
              <Loader2 size={20} className="spinner" />
              Cargando administradores...
            </div>
          ) : admins.length === 0 ? (
            <div className="empty-state">
              {search || statusFilter ? 'No se encontraron administradores con esos filtros.' : 'Todavía no hay administradores.'}
            </div>
          ) : (
            <table className="admins-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Email</th>
                  <th>Estado</th>
                  <th>Creado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((admin) => (
                  <tr key={admin.id}>
                    <td className="admins-td-name">{admin.name}</td>
                    <td className="admins-td-email">{admin.email}</td>
                    <td>
                      <span className={`badge ${admin.status === 'active' ? 'badge-success' : 'badge-default'}`}>
                        {admin.status === 'active' ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="admins-td-date">
                      {new Date(admin.createdAt).toLocaleDateString('es-AR')}
                    </td>
                    <td>
                      <div className="admins-actions">
                        <button
                          id={`btn-edit-admin-${admin.id}`}
                          className="btn-icon"
                          title="Editar"
                          onClick={() => setModal({ type: 'edit', admin })}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          id={`btn-toggle-admin-${admin.id}`}
                          className={`btn-icon ${admin.status === 'active' ? 'btn-icon-danger' : 'btn-icon-success'}`}
                          title={admin.status === 'active' ? 'Desactivar' : 'Activar'}
                          onClick={() => setModal({ type: 'toggle', admin })}
                        >
                          <Power size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Paginación */}
        {pagination.pages > 1 && (
          <div className="admins-pagination">
            <span className="admins-pagination-info">
              {pagination.total} administrador{pagination.total !== 1 ? 'es' : ''}
            </span>
            <div className="admins-pagination-controls">
              <button
                className="btn-secondary"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={loading || page <= 1}
              >
                Anterior
              </button>
              <span>{page} / {pagination.pages}</span>
              <button
                className="btn-secondary"
                onClick={() => setPage((p) => p + 1)}
                disabled={loading || page >= pagination.pages}
              >
                Siguiente
              </button>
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
