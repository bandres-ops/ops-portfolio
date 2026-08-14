import React from 'react';
import { BookOpen, Smartphone, X } from 'lucide-react';

export function GuideModal({ isOpen, onClose, scope }) {
  if (!isOpen) return null;

  const isStaff = scope === 'staff';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#151719] border border-white/10 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            {isStaff ? (
              <Smartphone className="text-[#00E887]" size={32} />
            ) : (
              <BookOpen className="text-[#00E887]" size={32} />
            )}
            <h2 className="text-2xl sm:text-3xl font-black text-[#F4F6F5] tracking-tight">
              {isStaff ? 'Guía Operativa: Control de Accesos' : 'Guía de Inicio Rápido'}
            </h2>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          <div className="prose prose-invert max-w-none text-[#929A9D]">
            {isStaff ? (
              // STAFF CONTENT
              <>
                <div className="bg-semantic-info/10 border border-semantic-info/30 p-6 rounded-xl mb-8">
                  <p className="text-sm text-semantic-info font-semibold">
                    Regla de Oro: Durante el evento, la prioridad es NO DETENER LA FILA.
                  </p>
                </div>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Inicio de Sesión</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Abre el enlace que te envió el organizador en el navegador de tu teléfono celular (Safari o Chrome).</li>
                  <li>Inicia sesión con el correo y contraseña que registraste o te asignaron.</li>
                  <li>Verás automáticamente el panel de Escáner. Otorga los permisos de cámara cuando el navegador te lo solicite.</li>
                </ul>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Cómo Escanear un QR</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Apunta la cámara de tu celular hacia el código QR (en pantalla o impreso) del asistente.</li>
                  <li>El sistema vibrará o emitirá un sonido y te mostrará el resultado en pantalla gigante.</li>
                  <li><strong>Pantalla Verde (ÉXITO):</strong> La entrada es válida. Deja pasar al asistente.</li>
                  <li><strong>Pantalla Roja (ERROR / YA USADA):</strong> La entrada no sirve o ya fue escaneada anteriormente. <strong>No discutas con la persona.</strong> Pídele que se acerque a la mesa de "Resolución de Problemas" o llama a tu supervisor para no detener la fila principal.</li>
                </ul>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Búsqueda y Validación Manual</h3>
                <p>¿El asistente no encuentra su código QR o tiene la pantalla rota?</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Usa la barra de búsqueda en la parte superior del escáner.</li>
                  <li>Ingresa el nombre, apellido o DNI de la persona.</li>
                  <li>Selecciona su entrada en los resultados y presiona el botón "Marcar como Ingresado".</li>
                </ul>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Fallas Técnicas Comunes</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li><strong>No hay buena conexión a internet:</strong> El sistema puede ponerse más lento. Busca un lugar con mejor señal o solicita conectarte a la red Wi-Fi exclusiva del staff.</li>
                  <li><strong>La cámara no enfoca o no lee:</strong> Pídele al asistente que suba el brillo de la pantalla de su celular al máximo y que evite reflejos del sol directo sobre el código.</li>
                  <li><strong>El navegador cerró la sesión:</strong> Vuelve a ingresar tus datos rápidamente. Es normal si estuviste inactivo por mucho tiempo por seguridad.</li>
                </ul>
              </>
            ) : (
              // ORGANIZER CONTENT
              <>
                <p className="text-lg">Bienvenido a Identifikte. En pocos pasos podrás configurar tu organización, publicar un evento, recibir inscripciones y controlar los accesos.</p>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">1. Configura tu workspace</h3>
                <p>Comienza personalizando el espacio de trabajo de tu organización. Ve a: <strong>Configuración global → Identidad visual</strong></p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Subir el logotipo y configurar los colores de tu organización.</li>
                  <li>Definir el nombre público y personalizar la apariencia.</li>
                </ul>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">2. Elige tu plan</h3>
                <p>Ve a: <strong>Configuración global → Suscripción y pagos</strong></p>
                <p>Selecciona el plan que mejor se adapte (Starter, Pro, Business o Enterprise). Puedes comenzar con Starter y cambiar cuando lo necesites.</p>

                <h3 className="text-xl font-bold text-[#F4F6F5] mt-8 mb-4">3. Conecta Mercado Pago</h3>
                <p>Para vender entradas pagas, vincula tu cuenta de Mercado Pago desde <strong>Suscripción y pagos → Vincular Mercado Pago</strong>.</p>
                
                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">4. Crea tu primer evento</h2>
                <p>Ve a: <strong>Dashboard → Crear evento</strong></p>
                <p>Completa la información básica:</p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Nombre del evento.</li>
                  <li>Fechas y horarios.</li>
                  <li>Ubicación o enlace si es virtual.</li>
                  <li>Capacidad total y precio de la entrada (0 para gratuito).</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">5. Personaliza el formulario de inscripción</h2>
                <p>Solicita la información que necesitas de tus asistentes.</p>
                <p>Ve a: <strong>Mis eventos → (Tu evento) → Formulario</strong></p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Agrega campos estándar (DNI, teléfono, fecha de nacimiento).</li>
                  <li>Crea campos personalizados según tus necesidades.</li>
                  <li>Define qué campos son obligatorios.</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">6. Publica y comparte tu evento</h2>
                <p>Una vez configurado, estás listo para recibir asistentes.</p>
                <p>Ve a: <strong>Mis eventos → (Tu evento) → Resumen</strong></p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Asegúrate de que el estado del evento sea "Activo".</li>
                  <li>Copia el enlace público y compártelo en tus redes sociales.</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">7. Administra las inscripciones</h2>
                <p>Controla quién se inscribe a tu evento.</p>
                <p>Ve a: <strong>Mis eventos → (Tu evento) → Inscripciones</strong></p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Ve la lista de inscritos en tiempo real.</li>
                  <li>Aprobar o rechazar pagos manuales si no usas Mercado Pago.</li>
                  <li>Reenviar tickets si alguien no lo recibió.</li>
                  <li>Descargar la lista de asistentes en Excel o CSV.</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">8. Envía y valida las entradas</h2>
                <p>Cada asistente recibirá un email automático con su entrada y un código QR único.</p>
                <p>El día del evento:</p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Abre Identifikte desde un celular o tablet.</li>
                  <li>Ve a la pestaña <strong>Auditoría</strong> de tu evento.</li>
                  <li>Usa la cámara para escanear el QR o busca al asistente por su nombre/DNI.</li>
                  <li>Marca su ingreso con un clic.</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">9. Agrega tu equipo (Staff)</h2>
                <p>Si necesitas ayuda para acreditar asistentes, puedes agregar staff a tu evento.</p>
                <p>Ve a: <strong>Mis eventos → (Tu evento) → Staff</strong></p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Haz clic en "Invitar Staff".</li>
                  <li>Ingresa su email.</li>
                  <li>Recibirán una invitación para acceder solo a ese evento.</li>
                </ul>

                <h2 className="text-2xl font-bold text-[#F4F6F5] mt-8 mb-4">10. Revisa los reportes</h2>
                <p>Ve a: <strong>Configuración global → Reportes</strong></p>
                <ul className="list-disc pl-5 space-y-2 my-4">
                  <li>Analiza cuántas personas asistieron.</li>
                  <li>Revisa los ingresos generados.</li>
                  <li>Descarga reportes completos para tu contabilidad.</li>
                </ul>

                <div className="bg-[#102A25] p-6 rounded-xl mt-8">
                  <h4 className="text-[#00E887] font-bold text-lg">Checklist antes de publicar</h4>
                  <ul className="list-none pl-0 mt-4 space-y-2 text-[#F4F6F5]">
                    <li><input type="checkbox" className="mr-2" readOnly /> Configuraste la identidad visual y elegiste un plan.</li>
                    <li><input type="checkbox" className="mr-2" readOnly /> Conectaste Mercado Pago (si aplica).</li>
                    <li><input type="checkbox" className="mr-2" readOnly /> Revisaste los precios, cupos y fechas de venta.</li>
                    <li><input type="checkbox" className="mr-2" readOnly /> Subiste imagen de portada y configuraste el formulario.</li>
                    <li><input type="checkbox" className="mr-2" readOnly /> Agregaste al Staff necesario y probaste el enlace público.</li>
                  </ul>
                </div>

                <div className="bg-semantic-info/10 border border-semantic-info/30 p-6 rounded-xl mt-8">
                  <h4 className="text-semantic-info font-bold text-lg">Durante el evento</h4>
                  <ul className="list-disc pl-6 mt-4 space-y-2 text-[#F4F6F5]">
                    <li>Lleva celulares cargados y asegúrate de que el Staff tenga acceso.</li>
                    <li>Abre el evento correcto antes de comenzar.</li>
                    <li>Si surge un problema, evita duplicar la entrada y consulta al responsable.</li>
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-white/10 shrink-0 bg-[#1A1D20]">
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-8 py-3 bg-[#00E887] hover:bg-[#00c572] text-[#0B0D0E] font-bold rounded-lg transition-colors flex items-center justify-center mx-auto"
          >
            Entendido
          </button>
        </div>

      </div>
    </div>
  );
}
