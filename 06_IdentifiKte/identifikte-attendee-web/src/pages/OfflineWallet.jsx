import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { MobileShell } from '../components/layout/MobileShell';
import { getOfflineTickets } from '../services/offlineWalletStore';
import { useAuth } from '../context/AuthContext';
import { AUTH_STATUS } from '../context/authStatus';

export default function OfflineWallet() {
  const [tickets, setTickets] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const { user, status } = useAuth();

  useEffect(() => {
    let active = true;
    if (status === AUTH_STATUS.INITIALIZING) return () => { active = false; };
    if (status !== AUTH_STATUS.AUTHENTICATED || !user?.id) {
      setTickets([]);
      setLoaded(true);
      return () => { active = false; };
    }
    getOfflineTickets({ ownerId: user.id })
      .then((available) => { if (active) setTickets(available); })
      .catch(() => { if (active) setTickets([]); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [status, user?.id]);

  return (
    <MobileShell>
      <main className="mx-auto max-w-xl p-5">
        <h1 className="mb-2 text-2xl font-bold text-text-primary">Entradas sin conexión</h1>
        <p role="status" className="mb-6 rounded-xl border border-border-default p-3 text-sm text-text-secondary">
          Copia local para mostrar entradas previamente descargadas. La validación final depende del servidor.
        </p>
        {!loaded ? <p role="status">Cargando entradas guardadas…</p> : tickets.length === 0 ? (
          <p role="status">No hay entradas disponibles sin conexión.</p>
        ) : (
          <ul className="space-y-4">
            {tickets.map((ticket) => (
              <li key={ticket.offlineTicketId} className="rounded-2xl border border-border-default bg-surface p-4">
                <h2 className="font-semibold text-text-primary">{ticket.eventName}</h2>
                {ticket.ticketType && <p className="text-sm text-text-secondary">{ticket.ticketType}</p>}
                <p className="mb-4 text-sm text-text-secondary">{new Date(ticket.startDate).toLocaleString()}</p>
                <div className="mx-auto w-fit rounded-xl bg-white p-3" aria-label="QR de entrada guardada">
                  <QRCodeSVG value={ticket.qrPayload} size={220} level="H" />
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link className="mt-6 inline-block text-brand-primary" to="/login">Volver al inicio de sesión</Link>
      </main>
    </MobileShell>
  );
}
