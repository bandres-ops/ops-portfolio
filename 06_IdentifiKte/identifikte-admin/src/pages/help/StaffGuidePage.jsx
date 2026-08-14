import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { Smartphone } from 'lucide-react';

export default function StaffGuidePage() {
  return (
    <div className="min-h-screen bg-background text-text-primary py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Guía Operativa para Staff | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="flex items-center gap-4 mb-8">
          <Smartphone className="text-brand-primary" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Guía Operativa: Control de Accesos</h1>
        </div>

        <div className="prose prose-invert max-w-none text-text-secondary">
          <div className="bg-semantic-info/10 border border-semantic-info/30 p-6 rounded-xl mb-8">
            <p className="text-sm text-info font-semibold">
              Regla de Oro: Durante el evento, la prioridad es NO DETENER LA FILA.
            </p>
          </div>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">1. Inicio de Sesión</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>Abre el enlace que te envió el organizador en el navegador de tu teléfono celular (Safari o Chrome).</li>
            <li>Inicia sesión con el correo y contraseña que registraste o te asignaron.</li>
            <li>Verás automáticamente el panel de Escáner. Otorga los permisos de cámara cuando el navegador te lo solicite.</li>
          </ul>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">2. Cómo Escanear un QR</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li>Apunta la cámara de tu celular hacia el código QR (en pantalla o impreso) del asistente.</li>
            <li>El sistema vibrará o emitirá un sonido y te mostrará el resultado en pantalla gigante.</li>
            <li><strong>Pantalla Verde (ÉXITO):</strong> La entrada es válida. Deja pasar al asistente.</li>
            <li><strong>Pantalla Roja (ERROR / YA USADA):</strong> La entrada no sirve o ya fue escaneada anteriormente. <strong>No discutas con la persona.</strong> Pídele que se acerque a la mesa de "Resolución de Problemas" o llama a tu supervisor para no detener la fila principal.</li>
          </ul>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">3. Búsqueda y Validación Manual</h2>
          <p>¿El asistente no encuentra su código QR o tiene la pantalla rota?</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Usa la barra de búsqueda en la parte superior del escáner.</li>
            <li>Ingresa el nombre, apellido o DNI de la persona.</li>
            <li>Selecciona su entrada en los resultados y presiona el botón "Marcar como Ingresado".</li>
          </ul>

          <h2 className="text-2xl font-bold text-text-primary mt-8 mb-4">4. Fallas Técnicas Comunes</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>No hay buena conexión a internet:</strong> El sistema puede ponerse más lento. Busca un lugar con mejor señal o solicita conectarte a la red Wi-Fi exclusiva del staff.</li>
            <li><strong>La cámara no enfoca o no lee:</strong> Pídele al asistente que suba el brillo de la pantalla de su celular al máximo y que evite reflejos del sol directo sobre el código.</li>
            <li><strong>El navegador cerró la sesión:</strong> Vuelve a ingresar tus datos rápidamente. Es normal si estuviste inactivo por mucho tiempo por seguridad.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
