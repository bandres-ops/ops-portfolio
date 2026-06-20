import { useEffect, useState } from 'react';
import { Search, Loader2, QrCode, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';
import api from '../services/api';
import { MobileShell } from '../components/MobileShell';

const statusMeta = {
  paid: { label: 'Pagado', className: 'badge-success' },
  pending: { label: 'Pendiente', className: 'badge-warning' },
  refunded: { label: 'Reembolsado', className: 'badge-error' },
  failed: { label: 'Fallido', className: 'badge-error' },
};

const searchHint = 'Buscar por nombre, email, DNI o codigo QR';

export default function SearchPage() {
  const { eventId } = useParams();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  const runSearch = async (value) => {
    const term = String(value || '').trim();
    if (term.length < 2) {
      setResults([]);
      setSearched(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data } = await api.get(`/api/events/${eventId}/registrations`, {
        params: { search: term, limit: 20 },
      });
      setResults(data?.data?.registrations || []);
      setSearched(true);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'No pudimos buscar participantes.');
      setResults([]);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      runSearch(query);
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [query]);

  return (
    <MobileShell eventId={eventId}>
      <section className="search-card-mobile">
        <div className="section-head">
          <div>
            <span className="section-kicker">Busqueda</span>
            <h2>Participante</h2>
          </div>
          <Search size={18} />
        </div>

        <div className="search-input-wrap">
          <input
            className="mobile-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchHint}
          />
          {loading && <Loader2 size={16} className="spin search-spinner" />}
        </div>

        <div className="search-hint">{searchHint}</div>
      </section>

      {error && <div className="inline-banner error">{error}</div>}

      <section className="results-stack">
        {searched && !loading && results.length === 0 ? (
          <div className="empty-card-mobile">No encontramos coincidencias para esa busqueda.</div>
        ) : null}

        {results.map((registration) => {
          const status = statusMeta[registration.payment_status] || statusMeta.pending;
          return (
            <article key={registration.id} className="participant-card">
              <div className="participant-head">
                <div>
                  <strong>{registration.full_name}</strong>
                  <span>{registration.email}</span>
                </div>
                <span className={`badge ${status.className}`}>{status.label}</span>
              </div>

              <div className="participant-grid">
                <div>
                  <span>DNI / QR</span>
                  <strong>{registration.additional_data?.dni || registration.qr_code || 'Sin dato'}</strong>
                </div>
                <div>
                  <span>Entrada</span>
                  <strong>{registration.ticket_type || 'Entrada'}</strong>
                </div>
                <div>
                  <span>Check-in</span>
                  <strong>{registration.checked_in ? 'Si' : 'No'}</strong>
                </div>
                <div>
                  <span>QR</span>
                  <strong>{registration.qr_code || 'Sin codigo'}</strong>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </MobileShell>
  );
}
