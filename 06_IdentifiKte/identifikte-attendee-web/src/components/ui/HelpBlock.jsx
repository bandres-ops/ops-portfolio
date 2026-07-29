import { HelpCircle, Mail, MessageCircle } from 'lucide-react';

export function HelpBlock({ event }) {
  // Extract contact info without modifying data model
  const whatsapp = event?.settings?.whatsapp || event?.whatsapp || event?.settings?.support_whatsapp;
  const email = event?.settings?.email || event?.email || event?.organization_email || 'soporte@identifikte.com';

  return (
    <div className="mt-12 mb-8 bg-surface-overlay border border-border-default/50 rounded-2xl p-6 text-center w-full max-w-sm mx-auto shadow-sm">
      <HelpCircle size={28} className="mx-auto text-brand-primary mb-3 opacity-90" />
      <h3 className="text-base font-bold text-text-primary mb-1">¿Necesitas ayuda?</h3>
      <p className="text-text-secondary text-xs mb-5 px-4">Si tienes dudas sobre el evento o problemas técnicos, contáctanos.</p>
      
      <div className="flex flex-col gap-3">
        {whatsapp ? (
          <a 
            href={`https://wa.me/${String(whatsapp).replace(/\\D/g,'')}`}
            target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20bd5a] text-white py-3 rounded-xl font-bold text-sm transition-colors"
          >
            <MessageCircle size={18} /> Contactar por WhatsApp
          </a>
        ) : (
          <a 
            href={`mailto:${email}`}
            className="flex items-center justify-center gap-2 bg-surface-base hover:bg-surface-sunken border border-border-strong text-text-primary py-3 rounded-xl font-bold text-sm transition-colors"
          >
            <Mail size={18} /> Enviar correo de soporte
          </a>
        )}
      </div>
    </div>
  );
}
