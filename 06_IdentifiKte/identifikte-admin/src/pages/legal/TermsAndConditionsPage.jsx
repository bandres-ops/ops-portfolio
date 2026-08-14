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
          <p><strong>Última actualización:</strong> 13 de agosto de 2026</p>
          <p><strong>Versión:</strong> 1.0</p>
          <p><strong>Estado:</strong> Borrador sujeto a revisión legal</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Identificación del proveedor</h2>
          <p>Estos Términos y Condiciones regulan el acceso y uso de la plataforma Identifikte, incluyendo su sitio web, aplicaciones, herramientas de gestión, servicios de inscripción, generación de entradas, códigos QR, validación de accesos, reportes y funcionalidades relacionadas.</p>
          <p>El servicio es prestado por:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Razón social:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>CUIT:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>Domicilio legal:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>Correo electrónico:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
          </ul>
          <p className="mt-4">En adelante, dicha parte será denominada “Identifikte”.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Aceptación de los términos</h2>
          <p>Al crear una cuenta, registrarse, crear un workspace, contratar un plan o utilizar Identifikte, el usuario declara haber leído y aceptado estos Términos y Condiciones, junto con la Política de Privacidad y cualquier condición particular aplicable al servicio contratado.</p>
          <p>Si el usuario actúa en representación de una organización, declara contar con facultades suficientes para obligarla.</p>
          <p>Si no está de acuerdo con estos términos, deberá abstenerse de registrarse o utilizar la plataforma.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Definiciones</h2>
          <p>A los efectos de estos términos:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Plataforma:</strong> el software, sitio web, aplicaciones, servicios y herramientas de Identifikte.</li>
            <li><strong>Organizador:</strong> la persona humana o jurídica que crea, administra o publica un evento.</li>
            <li><strong>Workspace:</strong> el espacio de trabajo asociado a una organización.</li>
            <li><strong>Staff:</strong> las personas autorizadas por el Organizador para colaborar en la administración del workspace o la operación del evento.</li>
            <li><strong>Asistente:</strong> la persona que se registra, compra una entrada o participa de un evento.</li>
            <li><strong>Evento:</strong> la actividad creada y gestionada por el Organizador mediante Identifikte.</li>
            <li><strong>Pasarela de pagos:</strong> el proveedor externo que procesa los pagos, como Mercado Pago u otro proveedor habilitado.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Creación y administración de cuentas</h2>
          <p>El Organizador deberá proporcionar información verdadera, completa y actualizada.</p>
          <p>El titular de la cuenta es responsable de:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Mantener la confidencialidad de sus credenciales.</li>
            <li>Evitar el acceso no autorizado.</li>
            <li>Informar inmediatamente cualquier uso indebido de la cuenta.</li>
            <li>Mantener actualizados sus datos de contacto.</li>
            <li>Administrar correctamente los permisos otorgados a su Staff.</li>
          </ul>
          <p className="mt-4">El Organizador será responsable de las acciones realizadas desde su workspace por él mismo o por su Staff, salvo que pueda demostrar que fueron consecuencia de una falla imputable exclusivamente a Identifikte.</p>
          <p>No se permite crear cuentas utilizando identidades falsas, información de terceros sin autorización o mecanismos destinados a evadir los límites del plan contratado.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Licencia de uso</h2>
          <p>Identifikte otorga al Organizador una licencia limitada, temporal, no exclusiva, no transferible y revocable para utilizar la plataforma durante la vigencia de la cuenta o del servicio contratado.</p>
          <p>La licencia no implica la transferencia de la propiedad del software, código fuente, marca, diseño, algoritmos, documentación, bases de datos ni demás activos de Identifikte.</p>
          <p>El Organizador no podrá:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Copiar, modificar o distribuir la plataforma.</li>
            <li>Realizar ingeniería inversa.</li>
            <li>Intentar acceder al código fuente.</li>
            <li>Vender, sublicenciar o revender el acceso sin autorización.</li>
            <li>Utilizar la plataforma para desarrollar un producto competidor.</li>
            <li>Eliminar avisos de propiedad intelectual.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">6. Responsabilidades del Organizador</h2>
          <p>El Organizador es el único responsable de:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>La legalidad, existencia y características del evento.</li>
            <li>La información publicada.</li>
            <li>Los precios, cupos, fechas, lugares y condiciones de participación.</li>
            <li>La relación comercial con los asistentes.</li>
            <li>La atención de consultas, reclamos y solicitudes relacionadas con el evento.</li>
            <li>La emisión de comprobantes o documentación que corresponda.</li>
            <li>La gestión de cancelaciones y reembolsos, salvo acuerdo distinto por escrito.</li>
            <li>El cumplimiento de obligaciones fiscales, impositivas, laborales y regulatorias.</li>
            <li>La obtención de autorizaciones, permisos y seguros necesarios.</li>
            <li>La licitud de los datos personales que cargue o solicite.</li>
            <li>La obtención de las autorizaciones necesarias para tratar los datos de asistentes.</li>
            <li>La conducta y el uso que realice su Staff.</li>
          </ul>
          <p className="mt-4">Identifikte presta una herramienta tecnológica y no actúa como organizador, productor, promotor, vendedor del evento ni garante de su realización.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">7. Datos personales</h2>
          <p>El tratamiento de datos personales se rige por la Política de Privacidad de Identifikte y por la normativa aplicable, incluyendo la Ley 25.326 y sus normas reglamentarias.</p>
          <p>El Organizador deberá utilizar la plataforma únicamente para finalidades legítimas, pertinentes y relacionadas con su evento.</p>
          <p>Cuando el Organizador cargue o administre datos de asistentes, deberá contar con una base legal válida para hacerlo y atender las solicitudes que correspondan respecto de dichos datos.</p>
          <p>Identifikte podrá tratar información necesaria para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Crear y administrar cuentas.</li>
            <li>Gestionar eventos e inscripciones.</li>
            <li>Emitir entradas y comprobantes.</li>
            <li>Validar accesos.</li>
            <li>Procesar pagos mediante proveedores externos.</li>
            <li>Brindar soporte.</li>
            <li>Prevenir fraude y abusos.</li>
            <li>Mantener la seguridad y mejorar el servicio.</li>
          </ul>
          <p className="mt-4">Los detalles sobre conservación, eliminación, proveedores, transferencias y derechos de los titulares se encuentran en la Política de Privacidad.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">8. Planes, límites y funcionalidades</h2>
          <p>Identifikte podrá ofrecer diferentes planes, cada uno con sus propios precios, límites y funcionalidades.</p>
          <p>Los límites pueden incluir, entre otros:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Asistentes por evento.</li>
            <li>Eventos por mes.</li>
            <li>Staff autorizado.</li>
            <li>Emails incluidos.</li>
            <li>Almacenamiento.</li>
            <li>Funciones de reportes.</li>
            <li>Nivel de soporte.</li>
          </ul>
          <p className="mt-4">El Organizador no podrá superar los límites del plan contratado mediante mecanismos técnicos, cuentas duplicadas o información deliberadamente incorrecta.</p>
          <p>Identifikte podrá modificar sus planes o funcionalidades hacia el futuro. Los cambios no afectarán retroactivamente las condiciones ya abonadas, salvo que exista una obligación legal o un acuerdo específico.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">9. Pagos, comisiones y facturación</h2>
          <p>El Organizador deberá abonar los importes correspondientes al plan contratado, cuando corresponda.</p>
          <p>Además, Identifikte podrá cobrar una comisión de plataforma por cada inscripción o venta procesada. El porcentaje aplicable será el informado para el plan seleccionado o el acordado por escrito.</p>
          <p>La comisión de Identifikte es independiente de:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Las comisiones de Mercado Pago u otra pasarela.</li>
            <li>Impuestos.</li>
            <li>Retenciones.</li>
            <li>Cargos bancarios.</li>
            <li>Costos de conversión de moneda.</li>
            <li>Otros cargos aplicables al medio de pago.</li>
          </ul>
          <p className="mt-4">Cuando la funcionalidad se encuentre disponible, el Organizador podrá elegir si absorbe la comisión de plataforma o la traslada al comprador, siempre que ello sea informado de manera clara y resulte legalmente permitido.</p>
          <p>Los precios, impuestos, comisiones y condiciones aplicables serán informados antes de la contratación o del procesamiento correspondiente.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">10. Procesamiento de pagos</h2>
          <p>Los pagos pueden ser procesados por proveedores externos, como Mercado Pago.</p>
          <p>El Organizador deberá vincular correctamente su cuenta de pago y cumplir las condiciones del proveedor correspondiente.</p>
          <p>Cuando la integración así lo establezca, los fondos de las ventas serán acreditados directamente por la pasarela en la cuenta del Organizador. Identifikte no será responsable por:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Demoras o rechazos de la pasarela.</li>
            <li>Retenciones preventivas.</li>
            <li>Contracargos.</li>
            <li>Bloqueos de cuentas.</li>
            <li>Fallas del sistema de pagos.</li>
            <li>Políticas internas del proveedor financiero.</li>
          </ul>
          <p className="mt-4">Los reclamos relacionados exclusivamente con el procesamiento financiero podrán requerir la intervención del proveedor de pagos correspondiente.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">11. Cancelaciones, reembolsos y eventos suspendidos</h2>
          <p>El Organizador deberá informar claramente a los asistentes las condiciones de cancelación, modificación y reembolso de su evento.</p>
          <p>Salvo acuerdo escrito en contrario, el Organizador será responsable de:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Decidir si corresponde un reembolso.</li>
            <li>Gestionar la devolución de fondos.</li>
            <li>Comunicar la cancelación o suspensión.</li>
            <li>Atender los reclamos de los asistentes.</li>
          </ul>
          <p className="mt-4">Identifikte podrá colaborar técnicamente, pero no garantiza la devolución de fondos si estos fueron procesados y acreditados por una pasarela externa.</p>
          <p>Si un evento es cancelado por decisión del Organizador, por incumplimiento legal o por una causa externa, los importes ya abonados a Identifikte no serán automáticamente reembolsables, salvo que la ley aplicable, el plan contratado o un acuerdo particular establezcan lo contrario.</p>
          <p>Nada de esta cláusula limita los derechos irrenunciables de consumidores y usuarios.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">12. Usos prohibidos</h2>
          <p>Está prohibido utilizar Identifikte para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Eventos ilegales o que infrinjan derechos de terceros.</li>
            <li>Fraudes, estafas o actividades engañosas.</li>
            <li>Venta de productos o servicios prohibidos.</li>
            <li>Suplantación de identidad.</li>
            <li>Phishing o distribución de malware.</li>
            <li>Envío de spam.</li>
            <li>Tratamiento ilegítimo de datos personales.</li>
            <li>Manipulación de accesos, entradas o pagos.</li>
            <li>Acceso no autorizado a cuentas o sistemas.</li>
            <li>Ingeniería inversa.</li>
            <li>Sobrecarga deliberada de la plataforma.</li>
            <li>Elusión de límites técnicos o comerciales.</li>
            <li>Actividades que puedan dañar la reputación o seguridad de Identifikte.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">13. Suspensión o cancelación de cuentas</h2>
          <p>Identifikte podrá limitar, suspender o cancelar una cuenta cuando:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Exista incumplimiento de estos términos.</li>
            <li>Se detecte fraude, abuso o actividad ilegal.</li>
            <li>Exista riesgo para la seguridad de la plataforma.</li>
            <li>Se utilice información falsa.</li>
            <li>Se adeuden importes.</li>
            <li>Una autoridad competente lo solicite.</li>
            <li>La cuenta permanezca inactiva durante un período prolongado.</li>
            <li>La actividad pueda generar responsabilidad para Identifikte o terceros.</li>
          </ul>
          <p className="mt-4">Cuando sea razonablemente posible, Identifikte notificará el motivo de la medida y permitirá presentar aclaraciones.</p>
          <p>La suspensión no elimina las obligaciones económicas generadas con anterioridad.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">14. Disponibilidad, mantenimiento y soporte</h2>
          <p>Identifikte realizará esfuerzos razonables para mantener la disponibilidad y seguridad de la plataforma.</p>
          <p>Sin embargo, pueden producirse interrupciones por:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Mantenimiento.</li>
            <li>Actualizaciones.</li>
            <li>Fallas de infraestructura.</li>
            <li>Problemas de conectividad.</li>
            <li>Proveedores externos.</li>
            <li>Ataques informáticos.</li>
            <li>Causas de fuerza mayor.</li>
            <li>Errores o configuraciones del Organizador.</li>
          </ul>
          <p className="mt-4">Identifikte podrá realizar tareas de mantenimiento programadas e intentará comunicarlas con anticipación cuando resulte posible.</p>
          <p>El nivel de soporte dependerá del plan contratado y de las condiciones particulares acordadas.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">15. Propiedad intelectual</h2>
          <p>La marca Identifikte, sus logotipos, diseños, textos, interfaces, código, algoritmos, documentación y demás elementos de la plataforma pertenecen a Identifikte o a sus licenciantes.</p>
          <p>El Organizador conserva la propiedad o los derechos que correspondan sobre:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>La información de su organización.</li>
            <li>Los datos de sus eventos.</li>
            <li>Los textos, imágenes y materiales que cargue.</li>
            <li>Los datos de sus asistentes, según corresponda legalmente.</li>
          </ul>
          <p className="mt-4">El Organizador otorga a Identifikte una licencia limitada para alojar, procesar, reproducir y mostrar dichos contenidos únicamente con el fin de prestar, proteger y mejorar el servicio.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">16. Comunicaciones</h2>
          <p>Identifikte podrá enviar comunicaciones necesarias para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Confirmar registros.</li>
            <li>Informar pagos.</li>
            <li>Emitir entradas.</li>
            <li>Notificar cambios del servicio.</li>
            <li>Alertar sobre seguridad.</li>
            <li>Brindar soporte.</li>
            <li>Comunicar asuntos relacionados con la cuenta.</li>
          </ul>
          <p className="mt-4">Las comunicaciones comerciales se enviarán de acuerdo con la normativa aplicable y podrán desactivarse cuando corresponda.</p>
          <p>El Organizador es responsable de informar correctamente los datos de contacto de sus asistentes y de utilizar las herramientas de comunicación conforme a la ley.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">17. Limitación de responsabilidad</h2>
          <p>Identifikte no será responsable por:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>La realización, calidad, seguridad o legalidad del evento.</li>
            <li>La conducta del Organizador, su Staff o los asistentes.</li>
            <li>Información incorrecta cargada por el Organizador.</li>
            <li>Cancelaciones o modificaciones del evento.</li>
            <li>Incumplimientos del Organizador frente a los asistentes.</li>
            <li>Fallas de proveedores externos.</li>
            <li>Problemas de conectividad del usuario.</li>
            <li>Pérdida de credenciales causada por el usuario.</li>
            <li>Daños derivados de usos no autorizados.</li>
            <li>Pérdidas indirectas, lucro cesante o pérdida de oportunidades, en la medida permitida por la normativa aplicable.</li>
          </ul>
          <p className="mt-4">La responsabilidad de Identifikte, cuando corresponda legalmente y salvo normas imperativas, se limitará al importe efectivamente abonado a Identifikte por el Organizador durante los seis meses anteriores al hecho que originó el reclamo.</p>
          <p>Esta limitación no será aplicable cuando la ley prohíba limitar la responsabilidad o cuando exista dolo, culpa grave o una conducta que legalmente impida dicha limitación.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">18. Indemnidad</h2>
          <p>El Organizador deberá mantener indemne a Identifikte frente a reclamos, sanciones, daños, costos o gastos derivados de:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>La organización o realización de su evento.</li>
            <li>El contenido publicado.</li>
            <li>El tratamiento ilegítimo de datos.</li>
            <li>El incumplimiento de obligaciones fiscales.</li>
            <li>Reclamos de asistentes o terceros.</li>
            <li>El uso indebido de la cuenta.</li>
            <li>El incumplimiento de estos términos.</li>
          </ul>
          <p className="mt-4">Esta obligación no se aplicará cuando el reclamo sea consecuencia directa de una conducta exclusiva y comprobada de Identifikte.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">19. Modificaciones</h2>
          <p>Identifikte podrá modificar estos términos cuando resulte necesario por cambios legales, técnicos, comerciales o de seguridad.</p>
          <p>Las modificaciones relevantes serán comunicadas por medios razonables, incluyendo email, aviso dentro de la plataforma o publicación en el sitio web.</p>
          <p>La fecha de actualización será modificada cada vez que se publique una nueva versión.</p>
          <p>Si el usuario continúa utilizando la plataforma después de la entrada en vigencia de los cambios, ello podrá considerarse aceptación, sin perjuicio de los derechos que correspondan conforme a la legislación aplicable.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">20. Terminación</h2>
          <p>El Organizador podrá cancelar su cuenta o dejar de utilizar la plataforma en cualquier momento, sujeto a las obligaciones de pago pendientes y a las condiciones particulares del plan contratado.</p>
          <p>La cancelación no afecta:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Obligaciones ya generadas.</li>
            <li>Reclamos pendientes.</li>
            <li>Derechos de propiedad intelectual.</li>
            <li>Obligaciones de confidencialidad.</li>
            <li>Obligaciones relacionadas con datos personales.</li>
            <li>Cláusulas que por su naturaleza deban continuar vigentes.</li>
          </ul>
          <p className="mt-4">La eliminación o conservación de los datos se regirá por la Política de Privacidad y las obligaciones legales aplicables.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">21. Ley aplicable y jurisdicción</h2>
          <p>Estos términos se regirán por las leyes de la República Argentina.</p>
          <p>Cuando resulte aplicable una relación de consumo, se respetarán las normas de orden público y los derechos irrenunciables del consumidor, incluyendo las reglas sobre jurisdicción que correspondan según la legislación vigente.</p>
          <p>Para relaciones comerciales entre Identifikte y organizadores que no revistan carácter de consumo, las partes se someterán a los tribunales ordinarios competentes de <strong>[CIUDAD Y PROVINCIA A COMPLETAR POR IDENTIFIKTE]</strong>, salvo que una norma imperativa establezca otra jurisdicción.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">22. Contacto</h2>
          <p>Para consultas, reclamos, solicitudes relacionadas con la cuenta o comunicaciones legales, el usuario podrá contactar a Identifikte mediante:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Email:</strong> [EMAIL A COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>Domicilio:</strong> [DOMICILIO A COMPLETAR POR IDENTIFIKTE]</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">23. Aceptación</h2>
          <p>Al marcar la casilla de aceptación, crear una cuenta, contratar un plan o utilizar Identifikte, el usuario declara haber leído y aceptado estos Términos y Condiciones y la Política de Privacidad.</p>
          <p className="mt-4"><strong>Versión aceptada:</strong> 1.0</p>
          <p><strong>Fecha de vigencia:</strong> 13 de agosto de 2026</p>
        </div>
      </div>
    </div>
  );
}
