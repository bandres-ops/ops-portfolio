import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { Shield } from 'lucide-react';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#151719] text-[#F4F6F5] py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Política de Privacidad | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="bg-semantic-warning/10 border border-semantic-warning/30 p-6 rounded-xl">
          <p className="text-sm text-semantic-warning font-semibold">
            IMPORTANTE: Este documento es un BORRADOR sujeto a revisión legal. No constituye asesoramiento legal definitivo y debe ser validado por un abogado argentino especializado en protección de datos antes de operar comercialmente.
          </p>
        </div>

        <div className="flex items-center gap-4 mb-8">
          <Shield className="text-[#00E887]" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Política de Privacidad</h1>
        </div>

        <div className="prose prose-invert max-w-none text-[#929A9D]">
          <p><strong>Última actualización:</strong> [FECHA PENDIENTE DE COMPLETAR POR IDENTIFIKTE]</p>
          <p><strong>Versión:</strong> 1.0 (Borrador)</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Introducción</h2>
          <p>En Identifikte nos tomamos muy en serio la privacidad y seguridad de los datos. Esta Política explica qué datos recopilamos, cómo los usamos y qué derechos tienen los usuarios (organizadores, staff, asistentes y compradores) sobre su información personal, de acuerdo con la Ley N° 25.326 de Protección de los Datos Personales de Argentina.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Qué datos recopilamos</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>De Organizadores:</strong> Nombre, email, datos de facturación, configuraciones del evento y credenciales de acceso (obligatorios).</li>
            <li><strong>Del Staff:</strong> Nombre, email, registros técnicos de escaneo y acceso (obligatorios).</li>
            <li><strong>De Compradores y Asistentes:</strong> Nombre, email, DNI/Identificación, datos de inscripción solicitados por el organizador y registros de acceso (obligatorios para la entrada).</li>
            <li><strong>Registros Técnicos:</strong> Direcciones IP, navegador, dispositivo y logs de actividad en la plataforma (automáticos).</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Finalidad del tratamiento</h2>
          <p>Utilizamos estos datos exclusivamente para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Procesar inscripciones y pagos de entradas.</li>
            <li>Generar y validar accesos (códigos QR y comprobantes PDF).</li>
            <li>Brindar soporte y garantizar la seguridad de la plataforma.</li>
            <li>Permitir al organizador gestionar su evento (el Organizador es el Responsable de los Datos de sus asistentes).</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Retención y eliminación</h2>
          <p>Conservamos la información mientras la cuenta del organizador esté activa o según lo requiera la ley (por ejemplo, registros de transacciones comerciales). Los datos pueden ser anonimizados o eliminados a solicitud expresa del usuario.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Proveedores y transferencia de datos</h2>
          <p>Compartimos información estrictamente necesaria con proveedores externos clave:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Mercado Pago:</strong> Para el procesamiento seguro de transacciones.</li>
            <li><strong>Cloudflare / Amazon Web Services (AWS) / Neon (PostgreSQL):</strong> Para el alojamiento y distribución del sistema.</li>
            <li><strong>Resend / SendGrid:</strong> Para el envío de correos electrónicos transaccionales (entradas).</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">6. Seguridad de la información</h2>
          <p>Implementamos medidas de seguridad como cifrado en tránsito (HTTPS), cifrado de contraseñas, políticas de respaldo de bases de datos y controles de acceso basados en roles para mitigar el riesgo de filtraciones.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">7. Derechos de los usuarios (ARCO)</h2>
          <p>Todo usuario tiene derecho a Acceder, Rectificar, Actualizar o Suprimir sus datos. Para ejercer estos derechos, el usuario debe enviar un correo a <strong>[EMAIL PENDIENTE]</strong>. Los asistentes de un evento deben dirigir sus solicitudes principalmente al Organizador del evento.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">8. Modificaciones a la política</h2>
          <p>Cualquier cambio sustancial será notificado por correo electrónico a los organizadores y requerirá una nueva aceptación en el próximo inicio de sesión.</p>
        </div>
      </div>
    </div>
  );
}
