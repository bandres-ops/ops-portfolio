import { useMemo, useState } from 'react';
import { CheckCircle, QrCode } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import api from '../../services/api';

const initialForm = {
  fullName: '', email: '', phone: '', ticketType: '', classification: 'PAID_MANUAL',
  paymentMethod: 'cash', reason: 'OTRO', amount: '', notes: '',
};

const complimentaryMethods = new Set(['complimentary', 'press', 'invitation']);

export default function ManualRegistrationModal({ eventId, isOpen, onClose, onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const isComplimentary = form.classification === 'COMPLIMENTARY';
  const paymentOptions = useMemo(() => (isComplimentary
    ? [['complimentary', 'Cortesía'], ['press', 'Prensa'], ['invitation', 'Invitación']]
    : [['cash', 'Efectivo'], ['bank_transfer', 'Transferencia'], ['other', 'Otro autorizado']]), [isComplimentary]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const close = () => {
    if (saving) return;
    setForm(initialForm);
    setCreated(null);
    setError('');
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await api.post(`/api/events/${eventId}/registrations/manual`, {
        ...form,
        amount: isComplimentary ? 0 : Number(form.amount || 0),
        paymentMethod: isComplimentary && !complimentaryMethods.has(form.paymentMethod) ? 'complimentary' : form.paymentMethod,
      });
      const result = response.data.data;
      setCreated(result.registration);
      onCreated?.(result.registration);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'No pudimos registrar al asistente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={close} title={created ? 'Asistente registrado' : 'Registrar asistente'} description={created ? 'La inscripción quedó creada y su QR oficial está disponible.' : 'Creá una inscripción sin simular una venta del proveedor de pagos.'} size="wide">
      {created ? (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl border border-semantic-success/30 bg-semantic-success/10 p-4 text-success">
            <CheckCircle size={22} />
            <div><p className="font-semibold">{created.full_name}</p><p className="text-sm">La lista y las métricas se actualizaron.</p></div>
          </div>
          {created.qr_image_url ? <img src={created.qr_image_url} alt="QR oficial de la inscripción" className="mx-auto h-56 w-56 rounded-lg bg-white p-3" /> : <div className="flex items-center justify-center gap-2 rounded-lg border border-border p-8 text-text-secondary"><QrCode size={20} /> QR generado correctamente</div>}
          <Button type="button" variant="primary" className="w-full" onClick={close}>Cerrar</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <div role="alert" className="rounded-lg border border-semantic-error/30 bg-semantic-error/10 p-3 text-sm text-danger">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nombre completo" required value={form.fullName} onChange={(e) => update('fullName', e.target.value)} />
            <Input label="Email" type="email" required value={form.email} onChange={(e) => update('email', e.target.value)} />
            <Input label="Teléfono" value={form.phone} onChange={(e) => update('phone', e.target.value)} />
            <Input label="Tipo de entrada" value={form.ticketType} onChange={(e) => update('ticketType', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-text-secondary">Clasificación
              <select className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={form.classification} onChange={(e) => { const classification = e.target.value; update('classification', classification); update('paymentMethod', classification === 'COMPLIMENTARY' ? 'complimentary' : 'cash'); }}>
                <option value="PAID_MANUAL">Pago manual</option><option value="COMPLIMENTARY">Cortesía / invitación</option>
              </select>
            </label>
            <label className="block text-sm text-text-secondary">Origen / método
              <select className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={form.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value)}>
                {paymentOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {!isComplimentary && <Input label="Importe" type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => update('amount', e.target.value)} />}
            {isComplimentary && <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-secondary">Esta entrada no genera un cobro monetario.</div>}
          </div>
          {isComplimentary && <label className="block text-sm text-text-secondary">Motivo
            <select className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={form.reason} onChange={(e) => update('reason', e.target.value)}>
              <option value="CORTESIA">Cortesía</option><option value="INVITACION">Invitación</option><option value="PRENSA">Prensa</option><option value="OTRO">Otro</option>
            </select>
          </label>}
          <label className="block text-sm text-text-secondary">Nota <textarea className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary" value={form.notes} onChange={(e) => update('notes', e.target.value)} maxLength={1000} /></label>
          <div className="flex justify-end gap-3 pt-2"><Button type="button" variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" variant="primary" isLoading={saving}>Crear inscripción</Button></div>
        </form>
      )}
    </Dialog>
  );
}
