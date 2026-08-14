import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { BookOpen } from 'lucide-react';

export default function OrganizerGuidePage() {
  return (
    <div className="min-h-screen bg-[#151719] text-[#F4F6F5] py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Guía de Inicio Rápido para Organizadores | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="flex items-center gap-4 mb-8">
          <BookOpen className="text-[#00E887]" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Guía de Inicio Rápido para Organizadores</h1>
        </div>

        <div className="prose prose-invert max-w-none text-[#929A9D]">
          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Configurar tu Workspace y Plan</h2>
          <p>Lo primero que debes hacer al ingresar a Identifikte es configurar la marca de tu organización y seleccionar un plan.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Ve a <strong>Configuración Global &gt; Identidad Visual</strong> para subir tu logotipo.</li>
            <li>En <strong>Suscripción y Pagos</strong>, elige el Plan que mejor se adapte a tu evento (Starter, Pro, Business).</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Conectar tu Cuenta de Mercado Pago</h2>
          <p>Para poder vender entradas pagas, necesitas vincular tu cuenta de cobro.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Ingresa a <strong>Suscripción y Pagos</strong>.</li>
            <li>Haz clic en <strong>Vincular Mercado Pago</strong> y sigue las instrucciones en pantalla. ¡El dinero irá directo a tu cuenta!</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Crear un Evento</h2>
          <p>Con tu workspace listo, es momento de lanzar tu primer evento.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Ve al panel principal y haz clic en <strong>Nuevo Evento</strong>.</li>
            <li>Completa la información básica (Nombre, Fecha, Ubicación).</li>
            <li>En la sección <strong>Tickets/Cupos</strong>, define los tipos de entradas (ej: General, VIP) y sus precios.</li>
            <li>En <strong>Formulario</strong>, puedes añadir campos personalizados (ej: Talle de camiseta, Restricciones alimentarias) que los asistentes deberán completar al comprar.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Administrar Asistentes y Enviar Entradas</h2>
          <p>Desde el Dashboard de tu evento, puedes ver en tiempo real cómo avanzan las ventas.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>El sistema enviará automáticamente un correo con el código QR a cada comprador aprobado.</li>
            <li>Puedes invitar personas manualmente (sin cargo) utilizando la opción <strong>Nueva Inscripción Manual</strong>.</li>
            <li>Exporta la lista de asistentes a Excel en cualquier momento desde la sección <strong>Reportes</strong>.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Añadir a tu Equipo (Staff)</h2>
          <p>No tienes que hacer todo solo. Puedes invitar a tu equipo para que te ayude, especialmente en el control de acceso.</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Ve a la sección <strong>Staff del Evento</strong>.</li>
            <li>Agrega los correos de tu personal y envíales la invitación. Ellos ingresarán desde su celular para usar el Escáner.</li>
          </ul>

          <div className="bg-[#102A25] p-6 rounded-xl mt-8">
            <h3 className="text-[#00E887] font-bold text-lg">Antes de publicar tu evento (Checklist final)</h3>
            <ul className="list-none pl-0 mt-4 space-y-2">
              <li>✅ ¿Conectaste Mercado Pago?</li>
              <li>✅ ¿Los precios y cupos de las entradas son correctos?</li>
              <li>✅ ¿Configuraste la fecha de fin de venta?</li>
              <li>✅ ¿Añadiste una imagen de portada atractiva?</li>
            </ul>
          </div>
          
          <p className="mt-8 text-sm italic">¿Necesitas ayuda adicional? Contacta a soporte a través de los canales oficiales.</p>
        </div>
      </div>
    </div>
  );
}
