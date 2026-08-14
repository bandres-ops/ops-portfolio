import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { BookOpen } from 'lucide-react';

export default function OrganizerGuidePage() {
  return (
    <div className="min-h-screen bg-background text-text-primary py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Guía de Inicio Rápido para Organizadores | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="flex items-center gap-4 mb-8">
          <BookOpen className="text-brand-primary" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Guía de Inicio Rápido para Organizadores</h1>
        </div>

        <div className="prose prose-invert max-w-none text-text-secondary">
          <p>Bienvenido a Identifikte. En pocos pasos podrás configurar tu organización, publicar un evento, recibir inscripciones y controlar los accesos.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">1. Configura tu workspace</h2>
          <p>Comienza personalizando el espacio de trabajo de tu organización.</p>
          <p>Ve a: <strong>Configuración global → Identidad visual</strong></p>
          <p>Desde allí podrás:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Subir el logotipo.</li>
            <li>Configurar los colores de tu organización.</li>
            <li>Definir el nombre público.</li>
            <li>Personalizar la apariencia de tus eventos y comunicaciones.</li>
          </ul>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">2. Elige tu plan</h2>
          <p>Ve a: <strong>Configuración global → Suscripción y pagos</strong></p>
          <p>Selecciona el plan que mejor se adapte a tu organización:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Starter:</strong> hasta 150 asistentes por evento y 2 staff.</li>
            <li><strong>Pro:</strong> hasta 600 asistentes por evento y 7 staff.</li>
            <li><strong>Business:</strong> hasta 1.500 asistentes por evento y 15 staff.</li>
            <li><strong>Enterprise:</strong> capacidad y condiciones personalizadas.</li>
          </ul>
          <p className="mt-4">Puedes comenzar con Starter y cambiar de plan cuando lo necesites.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">3. Conecta Mercado Pago</h2>
          <p>Para vender entradas pagas, vincula tu cuenta de Mercado Pago.</p>
          <p>Ve a: <strong>Configuración global → Suscripción y pagos → Vincular Mercado Pago</strong></p>
          <p>Sigue las instrucciones que aparecen en pantalla. Los pagos de las entradas se acreditarán en la cuenta de Mercado Pago vinculada por tu organización.</p>
          <p className="mt-4">Antes de continuar, verifica que la cuenta conectada sea la correcta.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">4. Crea tu primer evento</h2>
          <p>Desde el panel principal, selecciona: <strong>Nuevo evento</strong></p>
          <p>Completa la información básica:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre del evento.</li>
            <li>Fecha y horario.</li>
            <li>Ubicación.</li>
            <li>Descripción.</li>
            <li>Imagen de portada.</li>
            <li>Información de contacto.</li>
            <li>Fechas de inicio y cierre de venta.</li>
          </ul>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">5. Configura entradas y cupos</h2>
          <p>Dentro del evento, ve a: <strong>Tickets y cupos → Nueva entrada</strong></p>
          <p>Puedes crear diferentes tipos de entrada, por ejemplo:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>General.</li>
            <li>VIP.</li>
            <li>Participante.</li>
            <li>Menor.</li>
            <li>Staff.</li>
            <li>Sin cargo.</li>
          </ul>
          <p className="mt-4">Para cada entrada define:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Nombre.</li>
            <li>Precio.</li>
            <li>Cupo disponible.</li>
            <li>Fecha de inicio y cierre de venta.</li>
            <li>Información adicional.</li>
          </ul>
          <p className="mt-4">Revisa cuidadosamente los precios y cupos antes de publicar.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">6. Personaliza el formulario de inscripción</h2>
          <p>En la sección <strong>Formulario</strong>, puedes agregar los datos que necesitas de los asistentes.</p>
          <p>Ejemplos:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Talle de camiseta.</li>
            <li>Equipo o categoría.</li>
            <li>Restricciones alimentarias.</li>
            <li>Contacto de emergencia.</li>
            <li>Preferencias del participante.</li>
          </ul>
          <p className="mt-4">Solicita solamente la información necesaria para organizar correctamente el evento.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">7. Publica y comparte tu evento</h2>
          <p>Cuando todo esté listo, selecciona: <strong>Publicar evento</strong></p>
          <p>Luego podrás copiar el enlace público y compartirlo por:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>WhatsApp.</li>
            <li>Instagram.</li>
            <li>Email.</li>
            <li>Sitio web.</li>
            <li>Redes sociales.</li>
          </ul>
          <p className="mt-4">Antes de compartirlo, abre el enlace como visitante y verifica que la información se vea correctamente.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">8. Administra tus inscripciones</h2>
          <p>Desde el dashboard del evento podrás consultar:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Inscripciones confirmadas.</li>
            <li>Pagos aprobados.</li>
            <li>Pagos pendientes.</li>
            <li>Cupos disponibles.</li>
            <li>Entradas vendidas.</li>
            <li>Datos de los asistentes.</li>
          </ul>
          <p className="mt-4">También puedes crear inscripciones manuales desde: <strong>Asistentes → Nueva inscripción manual</strong></p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">9. Envía y valida entradas</h2>
          <p>Cuando una inscripción sea aprobada, Identifikte enviará automáticamente el comprobante o la entrada con su código QR.</p>
          <p>Para controlar los accesos:</p>
          <ol className="list-decimal pl-6 space-y-2">
            <li>Agrega al Staff del evento.</li>
            <li>Envía las invitaciones.</li>
            <li>Cada integrante ingresa desde su celular.</li>
            <li>Abre el escáner.</li>
            <li>Escanea el código QR del asistente.</li>
          </ol>
          <p className="mt-4">El sistema indicará si la entrada es válida, ya fue utilizada o presenta algún problema.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">10. Agrega Staff</h2>
          <p>Ve a: <strong>Staff del evento → Agregar Staff</strong></p>
          <p>Ingresa el correo de cada persona y asigna los permisos correspondientes.</p>
          <p>El Staff puede ayudarte con:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Control de accesos.</li>
            <li>Escaneo de entradas.</li>
            <li>Recepción de asistentes.</li>
            <li>Supervisión de sectores.</li>
            <li>Gestión operativa durante el evento.</li>
          </ul>
          <p className="mt-4">Recuerda no compartir tu cuenta personal. Cada integrante debe utilizar su propio acceso.</p>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">11. Revisa reportes y exporta información</h2>
          <p>Desde: <strong>Reportes</strong></p>
          <p>Podrás consultar el rendimiento del evento y exportar la información de los asistentes cuando la función esté disponible en tu plan.</p>
          <p className="mt-4">Utiliza los datos únicamente para la organización del evento y de acuerdo con la Política de Privacidad.</p>

          <div className="bg-header-background p-6 rounded-xl mt-8">
            <h3 className="text-brand-primary font-bold text-lg">Checklist antes de publicar</h3>
            <ul className="list-none pl-0 mt-4 space-y-2 text-text-primary">
              <li><input type="checkbox" className="mr-2" readOnly /> Configuraste la identidad visual.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Elegiste el plan correcto.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Conectaste Mercado Pago, si el evento es pago.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Revisaste los precios.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Revisaste los cupos.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Configuraste las fechas de venta.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Completaste la descripción.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Subiste una imagen de portada.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Configuraste el formulario.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Verificaste los datos de contacto.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Probaste el enlace público.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Agregaste al Staff necesario.</li>
              <li><input type="checkbox" className="mr-2" readOnly /> Confirmaste cómo se validarán los accesos.</li>
            </ul>
          </div>

          <div className="bg-semantic-info/10 border border-semantic-info/30 p-6 rounded-xl mt-8">
            <h3 className="text-info font-bold text-lg">Durante el evento</h3>
            <ul className="list-disc pl-6 mt-4 space-y-2 text-text-primary">
              <li>Lleva celulares cargados.</li>
              <li>Asegúrate de que el Staff tenga acceso.</li>
              <li>Abre el evento correcto antes de comenzar.</li>
              <li>Organiza más de un punto de validación si esperas muchas personas.</li>
              <li>Ten disponible el contacto del responsable del evento.</li>
              <li>Si surge un problema, evita duplicar la entrada y consulta al responsable.</li>
            </ul>
          </div>

          <p className="mt-8 text-sm italic"><strong>¿Necesitas ayuda?</strong> Si tienes dudas, comunícate con el soporte de Identifikte desde la sección de ayuda o mediante el canal disponible para tu plan.</p>
        </div>
      </div>
    </div>
  );
}
