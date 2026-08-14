import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { FileText } from 'lucide-react';

export default function TermsAndConditionsPage() {
  return (
    <div className="min-h-screen bg-[#151719] text-[#F4F6F5] py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Términos y Condiciones | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="bg-semantic-warning/10 border border-semantic-warning/30 p-6 rounded-xl">
          <p className="text-sm text-semantic-warning font-semibold">
            IMPORTANTE: Este documento es un BORRADOR sujeto a revisión legal. No constituye asesoramiento legal definitivo y debe ser validado por un abogado argentino especializado antes de operar comercialmente.
          </p>
        </div>

        <div className="flex items-center gap-4 mb-8">
          <FileText className="text-[#00E887]" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Términos y Condiciones</h1>
        </div>

        <div className="prose prose-invert max-w-none text-[#929A9D]">
          <p><strong>Última actualización:</strong> [FECHA PENDIENTE DE COMPLETAR POR IDENTIFIKTE]</p>
          <p><strong>Versión:</strong> 1.0 (Borrador)</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Aceptación de los Términos</h2>
          <p>Al registrarse y crear un workspace en Identifikte, el Organizador acepta estar sujeto a estos Términos y Condiciones. El uso continuado de la plataforma implica la aceptación de cualquier modificación futura notificada por Identifikte.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Creación y Uso de Cuentas</h2>
          <p>El Organizador es el único responsable de mantener la seguridad y confidencialidad de sus credenciales. La plataforma otorga una licencia de uso temporal, no exclusiva e intransferible. El Organizador es responsable de todas las acciones ejecutadas por su Staff dentro de su workspace.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Responsabilidades del Organizador</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>Garantizar la legalidad del evento promocionado y de los datos cargados.</li>
            <li>Obtener el consentimiento de los asistentes para la recolección de sus datos personales.</li>
            <li>Brindar atención al cliente a sus asistentes en caso de dudas sobre el evento.</li>
            <li>Cumplir con las normativas fiscales e impositivas aplicables a la venta de entradas.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Pagos, Comisiones y Facturación</h2>
          <p>Identifikte cobra una "Comisión de plataforma" por cada inscripción exitosa, la cual varía según el plan elegido. <strong>Esta comisión es totalmente independiente de los cargos por procesamiento de pagos que cobra la pasarela (ej. Mercado Pago).</strong> El Organizador puede elegir trasladar esta comisión al comprador o absorberla.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Cancelaciones y Eventos Suspendidos</h2>
          <p>En caso de cancelación o suspensión del evento, el Organizador es el único responsable de emitir los reembolsos a los compradores. Identifikte no es un banco ni una pasarela de pagos, y no retiene los fondos de las ventas, los cuales se acreditan directamente en la cuenta de Mercado Pago del Organizador.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">6. Propiedad Intelectual</h2>
          <p>La plataforma, el código fuente, la marca y los algoritmos son propiedad exclusiva de Identifikte. La información del evento y los datos de los asistentes son propiedad del Organizador.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">7. Usos Prohibidos</h2>
          <p>Está estrictamente prohibido utilizar la plataforma para eventos ilegales, fraudes, envío de spam, o ingeniería inversa de nuestro software. Identifikte se reserva el derecho de suspender o cancelar cuentas que violen esta regla sin previo aviso.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">8. Disponibilidad y Mantenimiento</h2>
          <p>Identifikte realiza los mayores esfuerzos para garantizar la alta disponibilidad del sistema, pero no garantiza interrupciones cero. Nos reservamos el derecho de realizar ventanas de mantenimiento programadas.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">9. Limitación de Responsabilidad</h2>
          <p>Identifikte provee únicamente el servicio tecnológico. No somos organizadores de eventos ni responsables por el desarrollo de los mismos. La responsabilidad máxima de Identifikte ante reclamos técnicos estará limitada al monto de las comisiones cobradas en el evento afectado.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">10. Ley Aplicable y Jurisdicción</h2>
          <p>Estos términos se rigen por las leyes de la República Argentina. Cualquier controversia será sometida a los tribunales ordinarios de [CIUDAD PENDIENTE DE COMPLETAR POR IDENTIFIKTE].</p>

          <p className="mt-8"><strong>Contacto:</strong> Para dudas o requerimientos, contáctanos en [EMAIL PENDIENTE DE COMPLETAR POR IDENTIFIKTE].</p>
        </div>
      </div>
    </div>
  );
}
