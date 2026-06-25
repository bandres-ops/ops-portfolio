import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Search, X } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const ADMIN_PAGE_SIZE = 8;

const initialForm = {
  name: '',
  description: '',
  startDate: '',
  endDate: '',
  location: '',
  capacity: '',
  price: '',
  status: 'draft',
  adminId: '',
};

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador' },
  { value: 'active', label: 'Activo' },
  { value: 'finished', label: 'Finalizado' },
  { value: 'archived', label: 'Archivado' },
];

const formatAdminLabel = (admin) => {
  if (!admin) return '';
  if (admin.name && admin.email) return `${admin.name} (${admin.email})`;
  return admin.name || admin.email || 'Administrador';
};

export default function CreateEventModal({ open, onClose, onCreated }) {
  const { user } = useAuth();
  const isAdmin = user?.accessScope === 'admin';
  
  function validate(values) {
    const errors = {};
    if (!values.name.trim()) errors.name = 'El nombre es obligatorio.';
    if (!values.startDate) errors.startDate = 'La fecha de inicio es obligatoria.';
    if (!values.endDate) errors.endDate = 'La fecha de fin es obligatoria.';
    if (!values.location.trim()) errors.location = 'La ubicacion es obligatoria.';
    if (!values.capacity.trim()) errors.capacity = 'La capacidad es obligatoria.';
    if (!values.price.trim()) errors.price = 'El precio es obligatorio.';
    if (!values.status) errors.status = 'El estado es obligatorio.';
    if (!isAdmin && !values.adminId) errors.adminId = 'Debes seleccionar un administrador.';

    const capacity = Number(values.capacity);
    if (values.capacity && (!Number.isInteger(capacity) || capacity <= 0)) {
      errors.capacity = 'La capacidad debe ser un numero entero mayor a 0.';
    }

    const price = Number(values.price);
    if (values.price && (Number.isNaN(price) || price < 0)) {
      errors.price = 'El precio debe ser un numero mayor o igual a 0.';
    }

    if (values.startDate && values.endDate) {
      const start = new Date(values.startDate);
      const end = new Date(values.endDate);

      if (Number.isNaN(start.getTime())) {
        errors.startDate = 'La fecha de inicio no es valida.';
      }

      if (Number.isNaN(end.getTime())) {
        errors.endDate = 'La fecha de fin no es valida.';
      }

      if (!errors.startDate && !errors.endDate && end <= start) {
        errors.endDate = 'La fecha de fin debe ser posterior a la de inicio.';
      }
    }

    return errors;
  }

  const toast = useToast();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminQuery, setAdminQuery] = useState('');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const [adminOptions, setAdminOptions] = useState([]);
  const [adminPagination, setAdminPagination] = useState({
    page: 1,
    limit: ADMIN_PAGE_SIZE,
    total: 0,
    pages: 0,
  });
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState(null);
  const [adminReloadToken, setAdminReloadToken] = useState(0);
  const selectedAdminIdRef = useRef('');

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, loading, onClose]);

  useEffect(() => {
    if (!open) return undefined;

    setForm(initialForm);
    setErrors({});
    setSubmitError('');
    setAdminQuery('');
    setAdminSearch('');
    setAdminPage(1);
    setAdminOptions([]);
    setAdminPagination({
      page: 1,
      limit: ADMIN_PAGE_SIZE,
      total: 0,
      pages: 0,
    });
    setAdminError('');
    setAdminDropdownOpen(true);
    setSelectedAdmin(null);
    setAdminReloadToken(0);
    selectedAdminIdRef.current = '';

    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const timer = window.setTimeout(() => {
      setAdminSearch(adminQuery.trim());
    }, 250);

    return () => window.clearTimeout(timer);
  }, [adminQuery, open]);

  useEffect(() => {
    if (!open) return;
    setAdminPage(1);
  }, [adminSearch, open]);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;

    const loadAdmins = async () => {
      setAdminLoading(true);
      setAdminError('');

      try {
        const { data } = await api.get('/api/superadmin/admins', {
          params: {
            page: adminPage,
            limit: ADMIN_PAGE_SIZE,
            ...(adminSearch ? { search: adminSearch } : {}),
          },
        });

        if (cancelled) return;

        const nextAdmins = data?.data?.admins || [];
        const nextPagination = data?.data?.pagination || {
          page: adminPage,
          limit: ADMIN_PAGE_SIZE,
          total: nextAdmins.length,
          pages: nextAdmins.length ? 1 : 0,
        };

        setAdminOptions(nextAdmins);
        setAdminPagination(nextPagination);
        setAdminDropdownOpen(true);

        if (!selectedAdminIdRef.current && nextAdmins[0]) {
          setForm((current) => ({ ...current, adminId: nextAdmins[0].id }));
          setSelectedAdmin(nextAdmins[0]);
          selectedAdminIdRef.current = nextAdmins[0].id;
        }
      } catch (err) {
        if (cancelled) return;

        const message =
          err.response?.data?.error?.message ||
          'No se pudieron cargar los administradores.';

        setAdminError(message);
        setAdminOptions([]);
        setAdminPagination({
          page: adminPage,
          limit: ADMIN_PAGE_SIZE,
          total: 0,
          pages: 0,
        });
      } finally {
        if (!cancelled) {
          setAdminLoading(false);
        }
      }
    };

    loadAdmins();

    return () => {
      cancelled = true;
    };
  }, [open, adminPage, adminSearch, adminReloadToken]);

  if (!open) return null;

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  };

  const handleAdminSelect = (admin) => {
    setForm((current) => ({ ...current, adminId: admin.id }));
    setSelectedAdmin(admin);
    selectedAdminIdRef.current = admin.id;
    setAdminDropdownOpen(false);
    setErrors((current) => ({ ...current, adminId: undefined }));
    setSubmitError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');

    const nextErrors = validate(form);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        dates: {
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        },
        location: {
          address: form.location.trim(),
        },
        settings: {
          capacity: Number(form.capacity),
          price: Number(form.price),
        },
        adminId: form.adminId,
      };

      const { data } = await api.post('/api/superadmin/events', payload);
      const createdEvent = data?.data?.event;

      if (createdEvent?.id && form.status !== 'active') {
        await api.patch(`/api/superadmin/events/${createdEvent.id}`, {
          status: form.status,
        });
      }

      onCreated?.();
      toast.success(`Evento "${form.name.trim()}" creado exitosamente.`);
      onClose();
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        'No se pudo crear el evento. Revisa los datos e intenta de nuevo.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = adminPagination.pages || 0;
  const hasAdmins = adminOptions.length > 0;

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div className="modal-card card event-modal" role="dialog" aria-modal="true" aria-labelledby="create-event-title">
        <div className="modal-header">
          <div>
            <h2 id="create-event-title" className="modal-title">Crear Evento</h2>
            <p className="modal-subtitle">Completa los datos para publicar un nuevo evento desde SuperAdmin.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} disabled={loading} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {submitError && <div className="modal-error">{submitError}</div>}

        <form className="event-form" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-group form-span-2">
              <label htmlFor="event-name">Nombre</label>
              <input
                id="event-name"
                className="input-field"
                value={form.name}
                onChange={handleChange('name')}
                placeholder="Nombre del evento"
              />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-description">Descripcion</label>
              <textarea
                id="event-description"
                className="input-field event-textarea"
                value={form.description}
                onChange={handleChange('description')}
                placeholder="Breve descripcion del evento"
                rows={4}
              />
              {errors.description && <span className="field-error">{errors.description}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-start">Fecha inicio</label>
              <input
                id="event-start"
                type="datetime-local"
                className="input-field"
                value={form.startDate}
                onChange={handleChange('startDate')}
              />
              {errors.startDate && <span className="field-error">{errors.startDate}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-end">Fecha fin</label>
              <input
                id="event-end"
                type="datetime-local"
                className="input-field"
                value={form.endDate}
                onChange={handleChange('endDate')}
              />
              {errors.endDate && <span className="field-error">{errors.endDate}</span>}
            </div>

            <div className="form-group form-span-2">
              <label htmlFor="event-location">Ubicacion</label>
              <input
                id="event-location"
                className="input-field"
                value={form.location}
                onChange={handleChange('location')}
                placeholder="Direccion, ciudad o lugar"
              />
              {errors.location && <span className="field-error">{errors.location}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-capacity">Capacidad</label>
              <input
                id="event-capacity"
                type="number"
                min="1"
                step="1"
                className="input-field"
                value={form.capacity}
                onChange={handleChange('capacity')}
                placeholder="0"
              />
              {errors.capacity && <span className="field-error">{errors.capacity}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-price">Precio</label>
              <input
                id="event-price"
                type="number"
                min="0"
                step="0.01"
                className="input-field"
                value={form.price}
                onChange={handleChange('price')}
                placeholder="0.00"
              />
              {errors.price && <span className="field-error">{errors.price}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="event-status">Estado</label>
              {isAdmin ? (
                <div className="input-field" style={{ backgroundColor: '#f3f4f6', color: '#6b7280', display: 'flex', alignItems: 'center' }}>
                  Borrador (Requiere Aprobación)
                </div>
              ) : (
                <select id="event-status" className="input-field" value={form.status} onChange={handleChange('status')}>
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
              {errors.status && <span className="field-error">{errors.status}</span>}
            </div>

            {!isAdmin && (
              <div className="form-group form-span-2">
                <label htmlFor="admin-search">Administrador responsable</label>
                <div className="admin-selector">
                  <div className="admin-search-row">
                    <Search size={16} className="admin-search-icon" />
                    <input
                      id="admin-search"
                      className="input-field admin-search-input"
                      value={adminQuery}
                      onChange={(event) => {
                        setAdminQuery(event.target.value);
                        setAdminDropdownOpen(true);
                      }}
                      onFocus={() => setAdminDropdownOpen(true)}
                      placeholder="Buscar por nombre o email"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="admin-search-toggle"
                      onClick={() => setAdminDropdownOpen((current) => !current)}
                      aria-label={adminDropdownOpen ? 'Ocultar lista' : 'Mostrar lista'}
                    >
                      {adminDropdownOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>

                  {selectedAdmin && (
                    <div className="admin-selected">
                      <span className="admin-selected-label">Seleccionado:</span>
                      <span>{formatAdminLabel(selectedAdmin)}</span>
                    </div>
                  )}

                  {errors.adminId && <span className="field-error">{errors.adminId}</span>}

                  {adminError && (
                    <div className="admin-selector-error">
                      <AlertCircle size={16} />
                      <span>{adminError}</span>
                      <button type="button" className="admin-retry-btn" onClick={() => setAdminReloadToken((current) => current + 1)}>
                        Reintentar
                      </button>
                    </div>
                  )}

                  {adminDropdownOpen && (
                    <div className="admin-dropdown" role="listbox" aria-label="Lista de administradores">
                      {adminLoading ? (
                        <div className="admin-dropdown-state">
                          <Loader2 size={16} className="spinner" />
                          Cargando administradores...
                        </div>
                      ) : hasAdmins ? (

                      <>
                        <div className="admin-dropdown-list">
                          {adminOptions.map((admin) => {
                            const isSelected = form.adminId === admin.id;

                            return (
                              <button
                                key={admin.id}
                                type="button"
                                className={`admin-option ${isSelected ? 'admin-option-selected' : ''}`}
                                onClick={() => handleAdminSelect(admin)}
                              >
                                <div className="admin-option-main">
                                  <span className="admin-option-name">{admin.name}</span>
                                  <span className="admin-option-email">{admin.email}</span>
                                </div>
                                <span className="admin-option-role">{admin.role}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="admin-pagination">
                          <span>
                            {adminPagination.total} admins
                          </span>
                          <div className="admin-pagination-actions">
                            <button
                              type="button"
                              className="btn-secondary admin-page-btn"
                              onClick={() => setAdminPage((current) => Math.max(1, current - 1))}
                              disabled={adminLoading || adminPage <= 1}
                            >
                              Anterior
                            </button>
                            <span className="admin-pagination-label">
                              {adminPagination.page} / {totalPages || 1}
                            </span>
                            <button
                              type="button"
                              className="btn-secondary admin-page-btn"
                              onClick={() => setAdminPage((current) => current + 1)}
                              disabled={adminLoading || adminPage >= totalPages}
                            >
                              Siguiente
                            </button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="admin-dropdown-state">
                        <AlertCircle size={16} />
                        <span>No se encontraron administradores.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary modal-submit" disabled={loading || adminLoading || (!isAdmin && !form.adminId)}>
              {loading ? <Loader2 size={16} className="spinner" /> : null}
              {loading ? 'Creando...' : 'Crear evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
