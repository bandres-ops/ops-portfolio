import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IdCard, Loader2, Link2 } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { getMyCards, getMyOrganizations, requestIdentityLink, confirmIdentityLink } from '../services/attendeeService';

export default function Cards() {
  const [cards, setCards] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ownedCards, ownedOrganizations] = await Promise.all([getMyCards(), getMyOrganizations()]);
      setCards(ownedCards);
      setOrganizations(ownedOrganizations);
    } catch {
      toast.error('No se pudo cargar la información de tus carnets.');
    } finally { setLoading(false); }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const token = new URLSearchParams(location.search).get('token');
    if (!token || claiming) return;
    setClaiming(true);
    confirmIdentityLink(token)
      .then(async () => {
        setClaimMessage('El perfil quedó vinculado a tu cuenta.');
        navigate('/cards', { replace: true });
        await load();
      })
      .catch(() => setClaimMessage('El enlace es inválido, expiró o el perfil ya no está disponible.'))
      .finally(() => setClaiming(false));
  }, [location.search, claiming, navigate, load]);

  const handleRequestLink = async () => {
    setRequesting(true);
    try {
      const result = await requestIdentityLink();
      setClaimMessage(result?.message || 'No es posible vincular perfiles automáticamente con la información disponible. Contacta a la organización para solicitar una revisión.');
    } catch {
      setClaimMessage('No se pudo procesar la solicitud. Intenta más tarde.');
    } finally { setRequesting(false); }
  };

  return (
    <MobileShell>
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-text-primary">Mi carnet</h1>
        <p className="mt-2 text-sm text-text-secondary">Información de tus carnets físicos. Esta pantalla no es una credencial digital escaneable.</p>
      </header>

      {loading ? <div className="flex justify-center py-12"><Loader2 className="animate-spin" /></div> : cards.length ? (
        <div className="space-y-4">
          {cards.map((item, index) => (
            <Card key={`${item.organization.name}-${item.card.cardNumber}-${index}`} className="overflow-hidden p-5">
              <div className="mb-5 flex items-center gap-3">
                {item.organization.logo && <img src={item.organization.logo} alt="" className="h-10 w-10 rounded-full border-2 border-brand-primary/70 bg-white object-cover p-0.5" />}
                <div><p className="text-xs uppercase tracking-wide text-text-muted">Organización</p><h2 className="font-bold">{item.organization.name}</h2></div>
              </div>
              <div className="rounded-2xl border border-border-default p-5">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs text-text-secondary">Participante</p><p className="text-lg font-semibold">{item.participantName}</p></div>
                  <IdCard aria-hidden="true" className="text-brand-primary" />
                </div>
                <p className="mt-5 text-xs text-text-secondary">Número de carnet</p>
                <p className="font-mono text-2xl font-bold tracking-widest">{item.card.cardNumber}</p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-text-muted">Estado físico</dt><dd className="font-medium">{item.card.physicalStatus}</dd></div>
                <div><dt className="text-text-muted">Credencial física</dt><dd className="font-medium">{item.credential.status}</dd></div>
                <div><dt className="text-text-muted">Emitido</dt><dd>{item.card.issuedAt ? new Date(item.card.issuedAt).toLocaleDateString() : '—'}</dd></div>
                <div><dt className="text-text-muted">Entregado</dt><dd>{item.card.deliveredAt ? new Date(item.card.deliveredAt).toLocaleDateString() : 'Pendiente'}</dd></div>
              </dl>
              <p className="mt-4 text-xs text-text-secondary">El QR del carnet físico no está disponible en el portal.</p>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-5">
          <h2 className="font-semibold">{organizations.length ? 'Todavía no tienes un carnet emitido' : 'No hay perfiles organizacionales vinculados'}</h2>
          <p className="mt-2 text-sm text-text-secondary">{organizations.length
            ? `Tu cuenta tiene perfiles en ${organizations.map((organization) => organization.name).join(', ')}, pero aún no hay carnets físicos emitidos.`
            : 'El correo por sí solo no permite demostrar que un perfil histórico te pertenece. Contacta a la organización para solicitar una revisión.'}</p>
          {!organizations.length && <Button className="mt-4" icon={Link2} isLoading={requesting} onClick={handleRequestLink}>Consultar vinculación</Button>}
          {claimMessage && <p role="status" className="mt-3 text-sm text-text-secondary">{claimMessage}</p>}
        </Card>
      )}
      {claiming && <p role="status" className="mt-4 text-sm">Verificando el vínculo…</p>}
      {claimMessage && cards.length > 0 && <p role="status" className="mt-4 text-sm text-text-secondary">{claimMessage}</p>}
    </MobileShell>
  );
}
