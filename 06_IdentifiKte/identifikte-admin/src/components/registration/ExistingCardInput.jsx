import { useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/library';

export default function ExistingCardInput({ value, onChange, onBusyChange }) {
  const [error, setError] = useState('');
  const readCard = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const reader = new BrowserQRCodeReader();
    setError('');
    onChange('');
    onBusyChange?.(true);
    try {
      const result = await reader.decodeFromImageUrl(url);
      const code = result.getText().trim();
      if (!/^(identifikte:)?idk:p1:[a-f0-9]{64}$/.test(code)) throw new Error('La imagen debe mostrar el QR de tu carnet.');
      onChange(code);
    } catch (failure) { setError(failure.message === 'La imagen debe mostrar el QR de tu carnet.' ? failure.message : 'No pudimos leer el QR. Probá con una foto más clara o pegá el contenido del código.'); }
    finally { reader.reset(); URL.revokeObjectURL(url); event.target.value = ''; onBusyChange?.(false); }
  };
  return <section className="mt-6 rounded-xl border border-[#30383A] p-4 text-sm text-[#A7AFAC]">
    <h3 className="font-semibold text-[#F5F7F6]">¿Ya tenés carnet de esta organización?</h3>
    <p className="mt-1">Agregalo para usar el mismo carnet en este evento cuando tu pago esté confirmado.</p>
    <label className="mt-3 block">Fotografiar o cargar el QR del carnet<input type="file" accept="image/*" capture="environment" onChange={readCard} className="mt-2 block w-full" /></label>
    <label className="mt-3 block">Contenido del QR (opcional)<input value={value} onChange={(event) => { onChange(event.target.value); setError(''); }} maxLength={255} autoComplete="off" className="mt-2 w-full rounded-lg border border-[#30383A] bg-[#121416] p-3 text-[#F5F7F6]" /></label>
    {value && <p className="mt-2">Carnet cargado. Se verificará su vigencia al enviar la inscripción.</p>}
    <p className="mt-2 text-xs">Si no lo tenés a mano, solicitá a la organización que vincule tu inscripción antes de retirar el kit.</p>
    {error && <p role="alert" className="mt-2 text-red-400">{error}</p>}
  </section>;
}
