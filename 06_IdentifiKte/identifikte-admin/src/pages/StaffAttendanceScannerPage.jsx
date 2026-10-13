import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BrowserQRCodeReader } from '@zxing/library';
import { Camera, CameraOff, ArrowLeft } from 'lucide-react';
import api from '../services/api';

const messages = {
  valid: 'Presencia registrada', already_present: 'Ya registrado en este control',
  invalid: 'QR inválido o no reconocido', unpaid: 'Inscripción no habilitada',
  no_registration: 'Sin inscripción para este evento', not_in_roster: 'No está en el roster de este control',
  control_closed: 'El control está cerrado', control_not_open: 'El control todavía no está abierto',
  ambiguous_registration: 'No se pudo resolver una inscripción única',
};

export default function StaffAttendanceScannerPage() {
  const { eventId, controlId } = useParams();
  const video = useRef(null);
  const reader = useRef(null);
  const busy = useRef(false);
  const [active, setActive] = useState(false);
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const scan = async (value) => {
    if (busy.current || !value) return;
    busy.current = true;
    if (!navigator.onLine) {
      setResult({ status: 'unverified', message: 'No se pudo verificar. Conectate e intenta nuevamente.' });
      busy.current = false;
      return;
    }
    try {
      const response = await api.post(`/api/events/${eventId}/attendance-controls/${controlId}/scan`, { code: value });
      setResult(response.data?.data || { status: 'invalid' });
      setError('');
    } catch (requestError) {
      const message = requestError?.response?.data?.error?.message || 'No se pudo verificar. Revisá la conexión e intenta nuevamente.';
      setResult({ status: 'unverified', message });
      setError(message);
    } finally {
      window.setTimeout(() => { busy.current = false; }, 1200);
      setCode('');
    }
  };

  const start = async () => {
    setError('');
    try {
      reader.current = new BrowserQRCodeReader();
      await reader.current.decodeFromVideoDevice(undefined, video.current, (decoded) => {
        if (decoded) scan(decoded.getText());
      });
      setActive(true);
    } catch {
      setError('No se pudo iniciar la cámara. Revisá los permisos del dispositivo.');
    }
  };
  const stop = () => { reader.current?.reset(); reader.current = null; setActive(false); };

  useEffect(() => () => stop(), []);
  const status = result?.status;
  const tone = status === 'valid' ? 'border-emerald-500 bg-emerald-500/10' : ['already_present'].includes(status) ? 'border-amber-500 bg-amber-500/10' : 'border-red-500 bg-red-500/10';

  return <main className="mx-auto min-h-screen max-w-xl space-y-5 bg-background p-4 text-text-primary">
    <a href={`/event/${eventId}/attendance-controls`} className="inline-flex items-center gap-2 text-sm text-brand-primary"><ArrowLeft size={16} />Volver a controles</a>
    <header><h1 className="text-2xl font-bold">Scanner de asistencia</h1><p className="text-sm text-text-secondary">La asistencia se verifica online y no modifica el ingreso general.</p></header>
    <div className="overflow-hidden rounded-xl border border-border bg-black"><video ref={video} className="aspect-video w-full object-cover" muted playsInline />{!active && <div className="p-3 text-center text-sm text-white">Cámara detenida</div>}</div>
    <div className="flex gap-2"><button onClick={active ? stop : start} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-primary px-4 py-3 font-semibold text-white">{active ? <CameraOff size={18} /> : <Camera size={18} />}{active ? 'Detener cámara' : 'Iniciar cámara'}</button></div>
    <form onSubmit={(event) => { event.preventDefault(); scan(code); }} className="flex gap-2"><input value={code} onChange={(event) => setCode(event.target.value)} placeholder="También puedes pegar el QR" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-3" /><button className="rounded-lg border border-border px-4">Validar</button></form>
    {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm">{error}</p>}
    {result && <section aria-live="polite" className={`rounded-xl border p-4 ${tone}`}><p className="text-lg font-bold">{result.message || messages[status] || 'No se pudo verificar'}</p>{result.registration?.full_name && <p className="mt-1">{result.registration.full_name}</p>}</section>}
  </main>;
}
