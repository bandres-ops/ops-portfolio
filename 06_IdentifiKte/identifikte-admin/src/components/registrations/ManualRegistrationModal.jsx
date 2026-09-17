import { useMemo, useState } from 'react';
import { CheckCircle, QrCode } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import api from '../../services/api';
import { evaluateFieldLogic, getAllInputFields } from '../../utils/registrationFormSchema';

const initialForm = {
  fullName: '', email: '', phone: '', ticketType: '', classification: 'PAID_MANUAL',
  paymentMethod: 'cash', amount: '', notes: '', additionalData: {},
};

const complimentaryMethods = new Set(['complimentary', 'press', 'invitation']);
const CORE_FIELD_KEYS = new Set(['full_name', 'email', 'phone', 'ticket_type', 'document_number', 'password']);
const MANUAL_FIELD_TYPES = new Set(['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number']);
const complimentaryReasons = { complimentary: 'CORTESIA', press: 'PRENSA', invitation: 'INVITACION' };

const getOptions = (field) => (Array.isArray(field.options) ? field.options : [])
  .map((option) => typeof option === 'string' ? { value: option, label: option } : { value: String(option?.value || ''), label: String(option?.label || option?.value || '') })
  .filter((option) => option.value);

export default function ManualRegistrationModal({ eventId, registrationFormSchema, isOpen, onClose, onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const isComplimentary = form.classification === 'COMPLIMENTARY';
  const paymentOptions = useMemo(() => (isComplimentary
    ? [['complimentary', 'Cortesía'], ['press', 'Prensa'], ['invitation', 'Invitación']]
    : [['cash', 'Efectivo'], ['bank_transfer', 'Transferencia'], ['other', 'Otro autorizado']]), [isComplimentary]);
  const formFields = useMemo(() => getAllInputFields(registrationFormSchema)
    .filter((field) => !CORE_FIELD_KEYS.has(field.key) && MANUAL_FIELD_TYPES.has(field.type)), [registrationFormSchema]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateAdditionalData = (key, value) => setForm((current) => ({ ...current, additionalData: { ...current.additionalData, [key]: value } }));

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
        reason: isComplimentary ? (complimentaryReasons[form.paymentMethod] || 'CORTESIA') : 'OTRO',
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
            <Input label="Documento / DNI" required value={form.additionalData.document_number || ''} onChange={(e) => updateAdditionalData('document_number', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-text-secondary">Tipo de emisión
              <select className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={form.classification} onChange={(e) => { const classification = e.target.value; update('classification', classification); update('paymentMethod', classification === 'COMPLIMENTARY' ? 'complimentary' : 'cash'); }}>
                <option value="PAID_MANUAL">Pago manual</option><option value="COMPLIMENTARY">Entrada sin cargo</option>
              </select>
            </label>
            <label className="block text-sm text-text-secondary">{isComplimentary ? 'Origen de la cortesía' : 'Medio de cobro'}
              <select className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={form.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value)}>
                {paymentOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {!isComplimentary && <Input label="Importe" type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => update('amount', e.target.value)} />}
            {isComplimentary && <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-secondary">Esta entrada no genera un cobro monetario.</div>}
          </div>
          {formFields.length > 0 && <fieldset className="border-t border-border-subtle pt-5"><legend className="pr-2 text-sm font-semibold text-text-primary">Datos del formulario</legend><p className="mt-1 text-xs text-text-secondary">Completá los mismos datos que se solicitan al asistente al inscribirse.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{formFields.filter((field) => evaluateFieldLogic(field.logic, { full_name: form.fullName, email: form.email, phone: form.phone, ticket_type: form.ticketType, ...form.additionalData })).map((field) => {
            const value = form.additionalData[field.key] ?? (field.type === 'checkbox' ? false : '');
            const options = getOptions(field);
            if (field.type === 'textarea') return <label key={field.key} className="block text-sm text-text-secondary sm:col-span-2">{field.label}{field.required ? ' *' : ''}<textarea required={field.required} placeholder={field.placeholder || ''} className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary" value={value} onChange={(e) => updateAdditionalData(field.key, e.target.value)} /></label>;
            if (field.type === 'select') return <label key={field.key} className="block text-sm text-text-secondary">{field.label}{field.required ? ' *' : ''}<select required={field.required} className="mt-1 h-11 w-full rounded-lg border border-border bg-input-background px-3 text-text-primary" value={value} onChange={(e) => updateAdditionalData(field.key, e.target.value)}><option value="">Seleccionar</option>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
            if (field.type === 'radio') return <fieldset key={field.key} className="text-sm text-text-secondary"><legend>{field.label}{field.required ? ' *' : ''}</legend><div className="mt-2 flex flex-wrap gap-3">{options.map((option) => <label key={option.value} className="flex items-center gap-2"><input type="radio" name={field.key} required={field.required} checked={value === option.value} onChange={() => updateAdditionalData(field.key, option.value)} />{option.label}</label>)}</div></fieldset>;
            if (field.type === 'checkbox') return <label key={field.key} className="flex items-center gap-2 self-end rounded-lg border border-border bg-input-background px-3 py-3 text-sm text-text-primary"><input type="checkbox" checked={Boolean(value)} onChange={(e) => updateAdditionalData(field.key, e.target.checked)} />{field.label}{field.required ? ' *' : ''}</label>;
            return <Input key={field.key} label={field.label} type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'} required={field.required} min={field.min ?? undefined} max={field.max ?? undefined} step={field.step ?? undefined} placeholder={field.placeholder || ''} value={value} onChange={(e) => updateAdditionalData(field.key, e.target.value)} />;
          })}</div></fieldset>}
          <label className="block text-sm text-text-secondary">Nota <textarea className="mt-1 min-h-20 w-full rounded-lg border border-border bg-input-background p-3 text-text-primary" value={form.notes} onChange={(e) => update('notes', e.target.value)} maxLength={1000} /></label>
          <div className="flex justify-end gap-3 pt-2"><Button type="button" variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" variant="primary" isLoading={saving}>Crear inscripción</Button></div>
        </form>
      )}
    </Dialog>
  );
}
