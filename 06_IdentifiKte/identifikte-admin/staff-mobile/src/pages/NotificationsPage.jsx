import { Bell, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../components/MobileShell';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';

const formatTime = (value) => value ? new Date(value).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { items, loading, error, reload, markRead } = useNotifications();
  const { user } = useAuth();
  const open = async (item) => {
    if (!item.readAt) await markRead(item.id).catch(() => {});
    if (item.type === 'INCIDENT_ASSIGNED' && item.eventId && item.incidentId) navigate(`/event/${item.eventId}/incidents/${item.incidentId}`);
  };

  return <MobileShell eventId={user?.eventId} eventName="Notificaciones">
    <section className="hero-panel"><div className="hero-copy"><div className="hero-chip"><Bell size={14} /> Centro de notificaciones</div><h2>Notificaciones</h2><p>Asignaciones y novedades operativas para tu equipo.</p></div><button className="icon-button" type="button" onClick={() => reload()}><RefreshCw size={16} />Actualizar</button></section>
    {error && <div className="inline-banner error" role="alert">{error} <button type="button" className="ghost-btn" onClick={() => reload()}>Reintentar</button></div>}
    <section className="empty-card-mobile notification-list-mobile">
      {loading ? <p>Cargando notificaciones…</p> : items.length ? items.map((item) => <button type="button" key={item.id} className={`notification-row-mobile ${item.readAt ? '' : 'unread'}`} onClick={() => open(item)}><span className="notification-icon"><Bell size={18} /></span><span><strong>{item.title}</strong><span>{item.body}</span><small>{formatTime(item.createdAt)}</small></span>{!item.readAt && <i aria-label="Sin leer" />}</button>) : <><Bell size={28} /><strong>No tenés notificaciones nuevas.</strong></>}
    </section>
  </MobileShell>;
}
