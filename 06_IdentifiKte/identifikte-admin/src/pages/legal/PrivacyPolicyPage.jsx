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
          <p><strong>Última actualización:</strong> 13 de agosto de 2026</p>
          <p><strong>Versión:</strong> 1.0</p>
          <p><strong>Estado:</strong> Borrador sujeto a revisión legal</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Responsable del tratamiento</h2>
          <p>Esta Política de Privacidad explica cómo Identifikte recopila, utiliza, conserva y protege datos personales a través de su plataforma, sitio web, aplicaciones y servicios relacionados.</p>
          <p>El responsable del servicio es:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Razón social:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>CUIT:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>Domicilio legal:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
            <li><strong>Correo electrónico de privacidad:</strong> [COMPLETAR POR IDENTIFIKTE]</li>
          </ul>
          <p className="mt-4">En adelante, dicha parte será denominada “Identifikte”.</p>
          <p>Esta política se interpreta de acuerdo con la Ley N.º 25.326 de Protección de los Datos Personales, su normativa reglamentaria y demás normas argentinas aplicables.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">2. A quién se aplica</h2>
          <p>Esta Política de Privacidad se aplica a:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Organizadores de eventos.</li>
            <li>Titulares de workspaces.</li>
            <li>Personas integrantes del Staff.</li>
            <li>Asistentes y compradores.</li>
            <li>Visitantes del sitio web.</li>
            <li>Personas que contactan a Identifikte.</li>
            <li>Usuarios de la plataforma y sus aplicaciones.</li>
          </ul>
          <p className="mt-4">Cuando un Organizador utiliza Identifikte para recopilar información de sus asistentes, el Organizador determina principalmente qué datos solicita y para qué los utiliza. En esos casos, el Organizador actúa como responsable de dichos datos e Identifikte los trata para prestar el servicio contratado.</p>
          <p>Respecto de los datos de sus propios usuarios, cuentas, facturación, soporte, seguridad y funcionamiento técnico, Identifikte actúa como responsable del tratamiento.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Datos que recopilamos</h2>
          
          <h3 className="text-xl font-semibold text-[#F4F6F5] mt-6 mb-3">3.1. Datos de Organizadores</h3>
          <p>Podemos recopilar:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre y apellido.</li>
            <li>Nombre de la organización.</li>
            <li>Correo electrónico.</li>
            <li>Número de teléfono.</li>
            <li>Datos de facturación.</li>
            <li>Información comercial necesaria para contratar el servicio.</li>
            <li>Datos del workspace.</li>
            <li>Credenciales de acceso.</li>
            <li>Preferencias y configuraciones.</li>
            <li>Historial de pagos y suscripciones.</li>
            <li>Comunicaciones mantenidas con Identifikte.</li>
          </ul>
          <p className="mt-4">Las contraseñas no deberían almacenarse en texto legible, sino mediante mecanismos de protección adecuados.</p>

          <h3 className="text-xl font-semibold text-[#F4F6F5] mt-6 mb-3">3.2. Datos del Staff</h3>
          <p>Podemos recopilar:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre.</li>
            <li>Correo electrónico.</li>
            <li>Rol o permisos dentro del workspace.</li>
            <li>Registros de inicio de sesión.</li>
            <li>Registros de actividad.</li>
            <li>Registros técnicos de validación o escaneo de entradas.</li>
            <li>Identificador del dispositivo utilizado, cuando resulte necesario para la seguridad.</li>
          </ul>

          <h3 className="text-xl font-semibold text-[#F4F6F5] mt-6 mb-3">3.3. Datos de compradores y asistentes</h3>
          <p>Según la configuración del evento, el Organizador puede solicitar:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre y apellido.</li>
            <li>Correo electrónico.</li>
            <li>Número de teléfono.</li>
            <li>DNI u otro documento identificatorio.</li>
            <li>Datos de contacto.</li>
            <li>Información necesaria para la inscripción.</li>
            <li>Categoría, equipo, grupo o tipo de entrada.</li>
            <li>Datos de pago procesados por la pasarela correspondiente.</li>
            <li>Código QR, entrada o comprobante.</li>
            <li>Registro de ingreso al evento.</li>
            <li>Respuestas a formularios creados por el Organizador.</li>
          </ul>
          <p className="mt-4">El Organizador debe solicitar únicamente datos adecuados, pertinentes y necesarios para la finalidad del evento. No debería recopilar datos sensibles salvo que exista una base legal válida, una necesidad justificada y las medidas reforzadas correspondientes.</p>

          <h3 className="text-xl font-semibold text-[#F4F6F5] mt-6 mb-3">3.4. Datos técnicos</h3>
          <p>Podemos recopilar automáticamente:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Dirección IP.</li>
            <li>Tipo y versión del navegador.</li>
            <li>Sistema operativo.</li>
            <li>Tipo de dispositivo.</li>
            <li>Identificadores técnicos.</li>
            <li>Fecha y hora de acceso.</li>
            <li>Páginas o funciones utilizadas.</li>
            <li>Registros de errores.</li>
            <li>Logs de seguridad y actividad.</li>
          </ul>

          <h3 className="text-xl font-semibold text-[#F4F6F5] mt-6 mb-3">3.5. Cookies y tecnologías similares</h3>
          <p>Identifikte podrá utilizar cookies o tecnologías similares para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Mantener la sesión iniciada.</li>
            <li>Recordar preferencias.</li>
            <li>Proteger la plataforma.</li>
            <li>Medir el uso del servicio.</li>
            <li>Detectar errores y abusos.</li>
          </ul>
          <p className="mt-4">La configuración concreta de cookies dependerá de las herramientas efectivamente implementadas en el sitio y deberá detallarse en un aviso o sección específica cuando corresponda.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Finalidades del tratamiento</h2>
          <p>Utilizamos los datos personales para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Crear y administrar cuentas y workspaces.</li>
            <li>Gestionar eventos e inscripciones.</li>
            <li>Procesar o coordinar pagos mediante proveedores externos.</li>
            <li>Generar entradas, códigos QR y comprobantes PDF.</li>
            <li>Enviar comunicaciones transaccionales.</li>
            <li>Validar accesos y registrar ingresos.</li>
            <li>Permitir al Organizador administrar su evento.</li>
            <li>Gestionar usuarios y Staff.</li>
            <li>Brindar atención y soporte.</li>
            <li>Administrar suscripciones y facturación.</li>
            <li>Prevenir fraude, abuso y accesos no autorizados.</li>
            <li>Mantener la seguridad de la plataforma.</li>
            <li>Realizar respaldos y recuperación operativa.</li>
            <li>Diagnosticar errores y mejorar el servicio.</li>
            <li>Cumplir obligaciones legales, regulatorias o requerimientos de autoridades competentes.</li>
          </ul>
          <p className="mt-4">No utilizaremos los datos para finalidades incompatibles con aquellas informadas al momento de recopilarlos.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Base y legitimidad del tratamiento</h2>
          <p>El tratamiento podrá basarse, según el caso, en:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>El consentimiento de la persona titular.</li>
            <li>La ejecución de un contrato o servicio solicitado.</li>
            <li>El cumplimiento de obligaciones legales.</li>
            <li>La protección de la seguridad de la plataforma.</li>
            <li>El interés legítimo, cuando corresponda y no prevalezcan los derechos de la persona titular.</li>
          </ul>
          <p className="mt-4">Cuando el Organizador solicite datos de asistentes, será responsable de informar adecuadamente la finalidad y obtener las autorizaciones necesarias.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">6. Pagos</h2>
          <p>Identifikte puede integrarse con proveedores externos de pago, como Mercado Pago.</p>
          <p>Identifikte no debería almacenar datos completos de tarjetas de crédito o débito cuando el procesamiento se realice directamente en la infraestructura de la pasarela.</p>
          <p>El proveedor de pagos podrá recopilar y tratar información conforme a sus propios términos y políticas de privacidad. El usuario deberá revisar también la documentación del proveedor utilizado.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">7. Proveedores y terceros</h2>
          <p>Podemos compartir los datos estrictamente necesarios con proveedores que prestan servicios tecnológicos u operativos, incluyendo, según corresponda:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Mercado Pago:</strong> procesamiento de pagos.</li>
            <li><strong>Cloudflare:</strong> distribución, seguridad y protección de la infraestructura.</li>
            <li><strong>Amazon Web Services (AWS):</strong> alojamiento y servicios de infraestructura.</li>
            <li><strong>Neon/PostgreSQL:</strong> almacenamiento y gestión de bases de datos.</li>
            <li><strong>Resend o SendGrid:</strong> envío de emails transaccionales.</li>
            <li>Otros proveedores técnicos que Identifikte incorpore en el futuro.</li>
          </ul>
          <p className="mt-4">Estos proveedores deberán utilizar los datos únicamente para prestar los servicios contratados y aplicar medidas razonables de seguridad y confidencialidad.</p>
          <p>La lista de proveedores deberá mantenerse actualizada según los servicios realmente utilizados por Identifikte.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">8. Transferencias y alojamiento</h2>
          <p>Los datos pueden alojarse o procesarse en servidores ubicados en Argentina o en otros países, dependiendo de los proveedores tecnológicos contratados.</p>
          <p>Cuando existan transferencias internacionales, Identifikte deberá adoptar las medidas contractuales, técnicas y organizativas exigibles por la normativa aplicable.</p>
          <p>El Organizador deberá informar a sus asistentes cuando corresponda, especialmente si utiliza proveedores externos para sus propios fines.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">9. Conservación y eliminación</h2>
          <p>Conservaremos los datos durante el tiempo necesario para cumplir las finalidades informadas, prestar el servicio, mantener la seguridad, resolver reclamos y cumplir obligaciones legales.</p>
          <p>Como criterio general:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Los datos de cuenta se conservarán mientras la cuenta permanezca activa.</li>
            <li>Los datos de eventos se conservarán mientras el Organizador los necesite o mientras resulte necesario para prestar el servicio.</li>
            <li>Los registros de pagos y facturación se conservarán durante los plazos exigidos por la normativa aplicable.</li>
            <li>Los logs técnicos y de seguridad se conservarán durante el tiempo razonablemente necesario para prevenir fraudes, investigar incidentes y proteger la plataforma.</li>
            <li>Los comprobantes, entradas y archivos PDF podrán conservarse cuando resulte necesario para la operación, soporte, auditoría o cumplimiento legal.</li>
            <li>Los respaldos podrán conservar copias durante su ciclo técnico de rotación.</li>
          </ul>
          <p className="mt-4">Cuando los datos dejen de ser necesarios, serán eliminados, anonimizados o bloqueados, salvo que exista una obligación legal o una razón legítima para conservarlos por un tiempo adicional.</p>
          <p>Identifikte deberá definir internamente los plazos concretos de conservación por categoría de datos antes de publicar la versión definitiva de esta política.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">10. Seguridad</h2>
          <p>Identifikte implementa o procurará implementar medidas técnicas y organizativas razonables, incluyendo:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Cifrado de las comunicaciones mediante HTTPS.</li>
            <li>Protección de contraseñas.</li>
            <li>Controles de acceso basados en roles.</li>
            <li>Restricción de accesos internos.</li>
            <li>Registros de actividad y seguridad.</li>
            <li>Respaldos de información.</li>
            <li>Monitoreo de errores y accesos sospechosos.</li>
            <li>Procedimientos de recuperación ante fallas.</li>
          </ul>
          <p className="mt-4">Ningún sistema conectado a Internet puede garantizar seguridad absoluta. Por eso, el Organizador y su Staff también deben proteger sus credenciales, utilizar contraseñas seguras y evitar compartir accesos.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">11. Incidentes de seguridad</h2>
          <p>Si Identifikte detecta un incidente que pueda comprometer datos personales, realizará una evaluación y adoptará medidas razonables para contenerlo, investigarlo y reducir sus efectos.</p>
          <p>Cuando corresponda legalmente o resulte necesario para proteger a las personas afectadas, Identifikte podrá comunicar:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>La naturaleza del incidente.</li>
            <li>Los datos posiblemente comprometidos.</li>
            <li>Las medidas correctivas adoptadas.</li>
            <li>Las recomendaciones para reducir riesgos.</li>
            <li>Los medios de contacto para obtener más información.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">12. Derechos de las personas titulares</h2>
          <p>Las personas titulares tienen derecho a:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Solicitar información sobre sus datos.</li>
            <li>Acceder a los datos tratados.</li>
            <li>Solicitar su rectificación.</li>
            <li>Solicitar su actualización.</li>
            <li>Solicitar su supresión cuando corresponda.</li>
            <li>Solicitar el bloqueo o confidencialidad mientras se verifica una controversia.</li>
            <li>Retirar un consentimiento cuando el tratamiento se base en él.</li>
          </ul>
          <p className="mt-4">Para ejercer estos derechos, deberá enviarse una solicitud a:</p>
          <p><strong>Correo electrónico:</strong> [EMAIL DE PRIVACIDAD A COMPLETAR]</p>
          <p className="mt-4">La solicitud deberá incluir:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre y apellido.</li>
            <li>Documento o información suficiente para verificar identidad.</li>
            <li>Medio de contacto.</li>
            <li>Derecho que desea ejercer.</li>
            <li>Descripción clara de la solicitud.</li>
            <li>Información adicional que facilite la localización de los datos.</li>
          </ul>
          <p className="mt-4">Identifikte podrá solicitar información adicional para verificar la identidad y evitar accesos no autorizados.</p>
          <p>Conforme a la información publicada por la AAIP, las solicitudes de acceso deben responderse dentro de 10 días corridos y las solicitudes de rectificación, actualización o supresión dentro de 5 días hábiles, cuando resulten procedentes.</p>
          <p>Los asistentes deberán dirigir preferentemente sus solicitudes al Organizador cuando los datos hayan sido recopilados para la gestión específica de un evento. Identifikte colaborará con el Organizador cuando corresponda.</p>
          <p>La persona titular también podrá recurrir a la Agencia de Acceso a la Información Pública o ejercer las acciones previstas por la normativa aplicable.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">13. Menores de edad</h2>
          <p>Identifikte no solicita deliberadamente datos de menores de edad sin la intervención o autorización que corresponda.</p>
          <p>Cuando un evento admita menores, el Organizador será responsable de establecer las condiciones de inscripción, obtener las autorizaciones necesarias y tratar sus datos conforme a la legislación aplicable.</p>
          <p>Si Identifikte detecta que recibió datos de un menor sin la autorización correspondiente, podrá adoptar medidas para verificar, bloquear o eliminar dicha información.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">14. Comunicaciones</h2>
          <p>Podemos enviar comunicaciones necesarias para:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Confirmar registros.</li>
            <li>Enviar entradas y comprobantes.</li>
            <li>Informar pagos.</li>
            <li>Gestionar la cuenta.</li>
            <li>Brindar soporte.</li>
            <li>Alertar sobre seguridad.</li>
            <li>Comunicar cambios importantes del servicio.</li>
          </ul>
          <p className="mt-4">Las comunicaciones comerciales se enviarán únicamente cuando corresponda y deberán ofrecer un mecanismo adecuado para dejar de recibirlas.</p>
          <p>Las comunicaciones estrictamente necesarias para prestar el servicio podrán continuar enviándose aunque la persona haya dejado de recibir comunicaciones comerciales.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">15. Datos de terceros cargados por el Organizador</h2>
          <p>El Organizador declara que cuenta con autorización o base legal suficiente para cargar y utilizar datos de terceros mediante Identifikte.</p>
          <p>El Organizador deberá:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Informar a los asistentes sobre el tratamiento de sus datos.</li>
            <li>Solicitar únicamente información necesaria.</li>
            <li>Mantener los datos actualizados.</li>
            <li>Atender consultas y solicitudes relacionadas con su evento.</li>
            <li>Respetar las obligaciones de confidencialidad y seguridad.</li>
            <li>No cargar datos obtenidos de forma fraudulenta o ilegítima.</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">16. Propiedad y control de la información</h2>
          <p>La información específica de un evento y los datos de sus asistentes pertenecen o se encuentran bajo responsabilidad del Organizador, según corresponda legalmente.</p>
          <p>Identifikte no utilizará esos datos para finalidades incompatibles con la prestación del servicio.</p>
          <p>Identifikte podrá utilizar información anonimizada y agregada para elaborar estadísticas, medir el funcionamiento del servicio y mejorar la plataforma, siempre que no permita identificar razonablemente a una persona.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">17. Cambios a esta política</h2>
          <p>Podremos modificar esta Política de Privacidad por cambios legales, técnicos, operativos o comerciales.</p>
          <p>Cuando el cambio sea relevante, lo comunicaremos por medios razonables, como:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Email.</li>
            <li>Aviso dentro de la plataforma.</li>
            <li>Notificación durante el inicio de sesión.</li>
            <li>Publicación en el sitio web.</li>
          </ul>
          <p className="mt-4">La versión vigente será la que figure publicada junto con su fecha de actualización.</p>
          <p>Cuando corresponda, solicitaremos una nueva aceptación.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">18. Contacto</h2>
          <p>Para consultas sobre privacidad, solicitudes de derechos o reclamos relacionados con datos personales:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Email:</strong> [EMAIL DE PRIVACIDAD A COMPLETAR]</li>
            <li><strong>Domicilio:</strong> [DOMICILIO LEGAL A COMPLETAR]</li>
            <li><strong>Razón social:</strong> [RAZÓN SOCIAL A COMPLETAR]</li>
          </ul>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">19. Autoridad de control</h2>
          <p>La Agencia de Acceso a la Información Pública es la autoridad de control de la Ley N.º 25.326.</p>
          <p>Si una persona considera que sus derechos no fueron respetados, podrá realizar el reclamo correspondiente ante la autoridad competente, sin perjuicio de las acciones judiciales que pudieran corresponder.</p>

          <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">20. Aceptación</h2>
          <p>Al registrarse, utilizar la plataforma o proporcionar datos personales mediante Identifikte, la persona declara haber leído esta Política de Privacidad.</p>
          <p className="mt-4"><strong>Versión:</strong> 1.0</p>
          <p><strong>Fecha de vigencia:</strong> 13 de agosto de 2026</p>
        </div>
      </div>
    </div>
  );
}
