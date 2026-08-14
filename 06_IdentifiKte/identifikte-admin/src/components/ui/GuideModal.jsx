import React from 'react';
import { BookOpen, Smartphone, X } from 'lucide-react';

export function GuideModal({ isOpen, onClose, scope }) {
  if (!isOpen) return null;

  const isStaff = scope === 'staff';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-background border border-white/10 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            {isStaff ? (
              <Smartphone className="text-brand-primary" size={32} />
            ) : (
              <BookOpen className="text-brand-primary" size={32} />
            )}
            <h2 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight">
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
          <div className="prose prose-invert max-w-none text-text-secondary">
            {isStaff ? (
              // STAFF CONTENT
              <>
                <div className="bg-semantic-info/10 border border-semantic-info/30 p-6 rounded-xl mb-8">
                  <p className="text-sm text-info font-semibold">
                    Regla de Oro: Durante el evento, la prioridad es NO DETENER LA FILA.
                  </p>
                </div>

                <h3 className="text-xl font-bold text-text-primary mt-8 mb-4">1. Inicio de Sesión</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Abre el enlace que te envió el organizador en el navegador de tu teléfono celular (Safari o Chrome).</li>
                  <li>Inicia sesión con el correo y contraseña que registraste o te asignaron.</li>
                  <li>Verás automáticamente el panel de Escáner. Otorga los permisos de cámara cuando el navegador te lo solicite.</li>
                </ul>

                <h3 className="text-xl font-bold text-text-primary mt-8 mb-4">2. Cómo Escanear un QR</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Apunta la cámara de tu celular hacia el código QR (en pantalla o impreso) del asistente.</li>
                  <li>El sistema vibrará o emitirá un sonido y te mostrará el resultado en pantalla gigante.</li>
                  <li><strong>Pantalla Verde (ÉXITO):</strong> La entrada es válida. Deja pasar al asistente.</li>
                  <li><strong>Pantalla Roja (ERROR / YA USADA):</strong> La entrada no sirve o ya fue escaneada anteriormente. <strong>No discutas con la persona.</strong> Pídele que se acerque a la mesa de "Resolución de Problemas" o llama a tu supervisor para no detener la fila principal.</li>
                </ul>

                <h3 className="text-xl font-bold text-text-primary mt-8 mb-4">3. Búsqueda y Validación Manual</h3>
                <p>¿El asistente no encuentra su código QR o tiene la pantalla rota?</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Usa la barra de búsqueda en la parte superior del escáner.</li>
                  <li>Ingresa el nombre, apellido o DNI de la persona.</li>
                  <li>Selecciona su entrada en los resultados y presiona el botón "Marcar como Ingresado".</li>
                </ul>

                <h3 className="text-xl font-bold text-text-primary mt-8 mb-4">4. Fallas Técnicas Comunes</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li><strong>No hay buena conexión a internet:</strong> El sistema puede ponerse más lento. Busca un lugar con mejor señal o solicita conectarte a la red Wi-Fi exclusiva del staff.</li>
                  <li><strong>La cámara no enfoca o no lee:</strong> Pídele al asistente que suba el brillo de la pantalla de su celular al máximo y que evite reflejos del sol directo sobre el código.</li>
                  <li><strong>El navegador cerró la sesión:</strong> Vuelve a ingresar tus datos rápidamente. Es normal si estuviste inactivo por mucho tiempo por seguridad.</li>
                </ul>
              </>
            ) : (
              // ORGANIZER CONTENT
              <>
                <div className="mb-8 p-6 bg-brand-green/10 border border-[#00E887]/20 rounded-xl">
                  <h2 className="text-xl font-bold text-brand-primary mb-2">¡Hola de nuevo! 👋</h2>
                  <p className="text-text-primary m-0">
                    Esta es tu guía rápida de referencia. Ya pasaste por la configuración global, así que aquí nos centraremos en cómo lanzar y administrar tus eventos exitosamente. ¡Manos a la obra!
                  </p>
                </div>

                <div className="space-y-10">
                  {/* Sección 1 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">1</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">Dale vida a tu evento</h3>
                    </div>
                    <p>Ve a <strong>Dashboard → Crear evento</strong> y define lo esencial: nombre, ubicación, capacidad total y si tendrá algún costo de inscripción. Al guardarlo, el sistema te llevará directo a su configuración interna.</p>
                  </section>

                  {/* Sección 2 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">2</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">¿Qué datos necesitas? (Formulario)</h3>
                    </div>
                    <p>En el menú de tu evento, entra a <strong>Formulario</strong>. Identifikte pedirá lo básico (DNI, Nombre, Email), pero tú puedes agregar preguntas clave: <em>"¿Tienes alguna alergia?", "¿Talla de remera?" o "¿Vienes con qué grupo?"</em>.</p>
                  </section>

                  {/* Sección 3 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">3</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">Activa y comparte</h3>
                    </div>
                    <p>Cuando todo se vea bien, ve al <strong>Dashboard del Evento</strong>, cambia el estado a "Activo" y ¡listo! Ya puedes compartir el enlace público en tus redes sociales, grupos de WhatsApp o campañas.</p>
                  </section>

                  {/* Sección 4 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">4</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">Gestiona las inscripciones</h3>
                    </div>
                    <p>En <strong>Inscripciones</strong> verás caer a tus asistentes en tiempo real. Si alguien necesita ayuda, desde aquí puedes reenviarle su entrada (que llega con un código QR único al email) o cancelar su registro si es necesario.</p>
                  </section>

                  {/* Sección 5 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">5</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">Arma tu equipo (Staff)</h3>
                    </div>
                    <p>No tienes que hacer todo solo. Ve a <strong>Staff</strong> e invita a tus colaboradores. Dales permisos solo de "Scanner" para acreditar en la puerta, o de "Coordinador" para que te ayuden a gestionar el evento completo.</p>
                  </section>

                  {/* Sección 6 */}
                  <section>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-full bg-[#063C2D] text-brand-primary flex items-center justify-center font-bold">6</div>
                      <h3 className="text-xl font-bold text-text-primary m-0">El día del evento 🚀</h3>
                    </div>
                    <p>Usa cualquier celular o tablet. Tú y tu Staff solo deben entrar a Identifikte, ir a <strong>Auditoría / Scanner</strong> y apuntar a los códigos QR de los asistentes. El ingreso se marca en un instante. ¡La fila no se detiene!</p>
                  </section>
                </div>

                <div className="bg-header-background p-6 rounded-xl mt-10 border border-[#00E887]/20 shadow-inner">
                  <h4 className="text-brand-primary font-bold text-lg mb-4 flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    Checklist rápido para organizadores
                  </h4>
                  <ul className="space-y-3 mb-0">
                    <li className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1 shrink-0 accent-[#00E887]" readOnly /> 
                      <span><strong>Revisar el formulario:</strong> ¿Estoy pidiendo los datos correctos?</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1 shrink-0 accent-[#00E887]" readOnly /> 
                      <span><strong>Verificar accesos:</strong> ¿Todo mi Staff recibió su invitación y puede entrar?</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1 shrink-0 accent-[#00E887]" readOnly /> 
                      <span><strong>Dispositivos cargados:</strong> El día del evento, asegúrate de que haya baterías externas y conexión a internet para escanear rápido.</span>
                    </li>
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
            className="w-full sm:w-auto px-8 py-3 bg-[#00E887] hover:bg-[#00c572] text-text-on-brand font-bold rounded-lg transition-colors flex items-center justify-center mx-auto"
          >
            Entendido
          </button>
        </div>

      </div>
    </div>
  );
}
