import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, CheckCircle, Clock, Download, RefreshCw, Search, Users } from 'lucide-react';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { hasPermission } from '../utils/access';
import './EventDashboardPage.css';

const PAY_STATUS = {
  paid:    { label: 'Pagado',   class: 'badge-success' },
  pending: { label: 'Pendiente', class: 'badge-warning' },
  failed:  { label: 'Fallido',   class: 'badge-error' },
  refunded:{ label: 'Reembolso', class: 'badge-error' },
};

const getErrorMessage = (err, fallback) =>
  err?.response?.data?.error?.message || fallback;

export default function EventDashboardPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [resendTarget, setResendTarget] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [exportingKey, setExportingKey] = useState('');
  const canUpdateRegistrations = hasPermission(user?.permissions, 'registrations.update');
  const canReadRegistrations = hasPermission(user?.permissions, 'registrations.read');
  const showActions = canUpdateRegistrations;

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const [regRes, statsRes] = await Promise.allSettled([
        api.get(`/api/events/${eventId}/registrations`, {
          params: { search, status: filterStatus || undefined },
        }),
        api.get(`/api/events/${eventId}/stats`),
      ]);

      if (regRes.status === 'fulfilled') {
        setRegistrations(regRes.value.data.data.registrations);
      } else {
        const message = getErrorMessage(regRes.reason, 'No pudimos cargar las inscripciones.');
        setRegistrations([]);
        setLoadError(message);
        toast.error(message);
      }

      if (statsRes.status === 'fulfilled') {
        setStats(statsRes.value.data.data);
      } else {
        toast.error(getErrorMessage(statsRes.reason, 'No pudimos cargar las estadisticas del evento.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [eventId, search, filterStatus, toast]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleMarkPaid = async (regId) => {
    setMarkingId(regId);
    try {
      await api.post(`/api/events/${eventId}/registrations/${regId}/mark-paid`);
      toast.success('Pago registrado correctamente.');
      await fetchData({ silent: true });
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'Error al registrar el pago.'));
    } finally {
      setMarkingId(null);
    }
  };

  const handleRequestResendQr = (registration) => {
    setResendTarget(registration);
  };

  const handleConfirmResendQr = async () => {
    if (!resendTarget) {
      return;
    }

    setResendingId(resendTarget.id);
    try {
      await api.post(`/api/events/${eventId}/registrations/${resendTarget.id}/resend-qr`);
      toast.success('QR reenviado correctamente.');
      setResendTarget(null);
      await fetchData({ silent: true });
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'No se pudo reenviar el QR.'));
    } finally {
      setResendingId(null);
    }
  };

  const handleExport = async (resource, format, extraParams = {}) => {
    const key = `${resource}-${format}`;
    setExportingKey(key);
    try {
      const response = await api.get(`/api/events/${eventId}/exports/${resource}`, {
        params: {
          page: 1,
          limit: 100,
          search: search || undefined,
          status: filterStatus || undefined,
          format,
          ...extraParams,
        },
        responseType: 'blob',
      });
      downloadResponseFile(response, `${resource}-${eventId}.${format}`);
      toast.success(`Exportación de ${resource} generada.`);
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, 'No se pudo exportar el reporte.'));
    } finally {
      setExportingKey('');
    }
  };

  const payRate = stats
    ? Math.round((parseInt(stats.paid) / Math.max(parseInt(stats.total), 1)) * 100)
    : 0;

  return (
    <div className="layout">
      <Sidebar eventId={eventId} />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Inscripciones</h1>
            <p className="page-subtitle">Gestión de asistentes del evento</p>
          </div>
          <div className="report-export-actions">
            {canReadRegistrations && (
              <>
                <button
                  className="btn-secondary"
                  id="btn-export-registrations-csv"
                  onClick={() => handleExport('registrations', 'csv')}
                  disabled={Boolean(exportingKey)}
                >
                  <Download size={15} />
                  Inscripciones CSV
                </button>
                <button
                  className="btn-secondary"
                  id="btn-export-registrations-xlsx"
                  onClick={() => handleExport('registrations', 'xlsx')}
                  disabled={Boolean(exportingKey)}
                >
                  <Download size={15} />
                  Inscripciones XLSX
                </button>
                <button
                  className="btn-secondary"
                  id="btn-export-payments-csv"
                  onClick={() => handleExport('payments', 'csv', { status: 'paid' })}
                  disabled={Boolean(exportingKey)}
                >
                  <Download size={15} />
                  Pagos CSV
                </button>
                <button
                  className="btn-secondary"
                  id="btn-export-payments-xlsx"
                  onClick={() => handleExport('payments', 'xlsx', { status: 'paid' })}
                  disabled={Boolean(exportingKey)}
                >
                  <Download size={15} />
                  Pagos XLSX
                </button>
              </>
            )}
          </div>
        </div>

        {stats && (
          <div className="mini-stats">
            <div className="mini-stat">
              <Users size={16} color="#2563EB" />
              <span className="mini-stat-val">{stats.total}</span>
              <span className="mini-stat-lbl">Total</span>
            </div>
            <div className="mini-stat success">
              <CheckCircle size={16} color="#10B981" />
              <span className="mini-stat-val">{stats.paid}</span>
              <span className="mini-stat-lbl">Pagados</span>
            </div>
            <div className="mini-stat warning">
              <Clock size={16} color="#F59E0B" />
              <span className="mini-stat-val">{stats.pending}</span>
              <span className="mini-stat-lbl">Pendientes</span>
            </div>
            <div className="mini-stat error">
              <Clock size={16} color="#EF4444" />
              <span className="mini-stat-val">{stats.failed}</span>
              <span className="mini-stat-lbl">Fallidos</span>
            </div>
            <div className="mini-stat info">
              <CheckCircle size={16} color="#6366F1" />
              <span className="mini-stat-val">{stats.checked_in}</span>
              <span className="mini-stat-lbl">Presentes</span>
            </div>
            <div className="pay-rate-bar">
              <div className="pay-rate-label">Tasa de pago: <strong>{payRate}%</strong></div>
              <div className="pay-rate-track">
                <div className="pay-rate-fill" style={{ width: `${payRate}%` }} />
              </div>
            </div>
          </div>
        )}

        <div className="table-container">
          <div className="table-toolbar">
            <div className="filter-tabs">
              {[['', 'Todos'], ['paid', 'Pagados'], ['pending', 'Pendientes'], ['failed', 'Fallidos']].map(([val, lbl]) => (
                <button
                  key={val}
                  id={`filter-${val || 'all'}`}
                  className={`filter-tab ${filterStatus === val ? 'active' : ''}`}
                  onClick={() => setFilterStatus(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="search-box">
              <Search size={15} className="search-icon" />
              <input
                id="search-registrations"
                type="text"
                placeholder="Buscar por nombre o email..."
                className="input-field search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="loading-state">Cargando inscripciones...</div>
          ) : loadError ? (
            <div className="table-error-state" role="alert">
              <div className="table-error-copy">
                <AlertCircle size={18} />
                <span>{loadError}</span>
              </div>
              <button className="btn-secondary retry-btn" onClick={() => void fetchData()}>
                <RefreshCw size={15} />
                Reintentar
              </button>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Email</th>
                    <th>Teléfono</th>
                    <th>Tipo</th>
                    <th>Estado Pago</th>
                    <th>Check-in</th>
                    <th>Fecha</th>
                    {showActions && <th>Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {registrations.length === 0 ? (
                    <tr><td colSpan={showActions ? 8 : 7} className="empty-row">Sin resultados</td></tr>
                  ) : registrations.map((reg) => {
                    const badge = PAY_STATUS[reg.payment_status] || PAY_STATUS.pending;
                    return (
                      <tr key={reg.id} className="table-row">
                        <td className="td-name">{reg.full_name}</td>
                        <td className="td-mono">{reg.email}</td>
                        <td>{reg.phone || '—'}</td>
                        <td>{reg.ticket_type || '—'}</td>
                        <td><span className={`badge ${badge.class}`}>{badge.label}</span></td>
                        <td>
                          {reg.checked_in
                            ? <span className="badge badge-success">Sí ✓</span>
                            : <span className="badge badge-default">No</span>}
                        </td>
                        <td className="td-mono">
                          {new Date(reg.created_at).toLocaleDateString('es-AR')}
                        </td>
                        {showActions && (
                          <td>
                            <div className="row-actions">
                              {reg.payment_status !== 'paid' && (
                                <button
                                  id={`btn-mark-paid-${reg.id}`}
                                  className="action-btn action-btn-success"
                                  onClick={() => handleMarkPaid(reg.id)}
                                  disabled={markingId === reg.id}
                                  title="Marcar como pagado"
                                  >
                                  {markingId === reg.id ? '...' : 'Pagado'}
                                </button>
                              )}
                              {reg.payment_status === 'paid' && (
                                <button
                                  id={`btn-resend-qr-${reg.id}`}
                                  className="action-btn action-btn-primary"
                                  onClick={() => handleRequestResendQr(reg)}
                                  disabled={resendingId === reg.id}
                                  title="Reenviar QR por email"
                                >
                                  {resendingId === reg.id ? 'Reenviando...' : 'Reenviar QR'}
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {resendTarget && (
          <ConfirmDialog
            title="Reenviar QR"
            message={`¿Querés reenviar el QR de "${resendTarget.full_name}" a ${resendTarget.email}? Esta acción no modifica la inscripción.`}
            confirmLabel="Sí, reenviar"
            confirmVariant="primary"
            loading={resendingId === resendTarget.id}
            onConfirm={handleConfirmResendQr}
            onClose={() => setResendTarget(null)}
          />
        )}
      </main>
    </div>
  );
}
