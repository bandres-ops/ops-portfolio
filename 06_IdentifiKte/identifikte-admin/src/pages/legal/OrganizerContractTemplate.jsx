import React from 'react';
import { SEO } from '../../components/ui/SEO';
import { Briefcase } from 'lucide-react';

export default function OrganizerContractTemplate() {
  return (
    <div className="min-h-screen bg-background text-text-primary py-16 px-6 sm:px-12 lg:px-24">
      <SEO title="Plantilla de Contrato | IDENTIFIKTE" />
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="bg-semantic-warning/10 border border-semantic-warning/30 p-6 rounded-xl">
          <p className="text-sm text-warning font-semibold">
            USO INTERNO - PLANTILLA DE CONTRATO COMERCIAL.
            Este documento debe ser revisado y adaptado por un abogado antes de su firma con clientes corporativos o Enterprise.
          </p>
        </div>

        <div className="flex items-center gap-4 mb-8">
          <Briefcase className="text-brand-primary" size={40} />
          <h1 className="text-4xl font-black tracking-tight">Contrato de Prestación de Servicios</h1>
        </div>

        <div className="prose prose-invert max-w-none text-text-secondary">
          <p>En [CIUDAD PENDIENTE], a los [DÍA] días del mes de [MES] del año [AÑO], entre:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>IDENTIFIKTE:</strong> [RAZÓN SOCIAL PENDIENTE], con CUIT [CUIT PENDIENTE], domicilio en [DOMICILIO PENDIENTE], en adelante "EL PROVEEDOR".</li>
            <li><strong>EL ORGANIZADOR:</strong> [NOMBRE/RAZÓN SOCIAL CLIENTE], con DNI/CUIT [NÚMERO], con domicilio en [DOMICILIO], en adelante "EL CLIENTE".</li>
          </ul>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">1. Objeto del Contrato</h2>
          <p>EL PROVEEDOR otorga a EL CLIENTE una licencia de uso de la plataforma de gestión de eventos "Identifikte" bajo el plan detallado a continuación, exclusivamente para la organización y gestión del evento [NOMBRE DEL EVENTO] / [PERÍODO DE TIEMPO].</p>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">2. Plan y Condiciones Comerciales</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Plan Seleccionado:</strong> [STARTER / PRO / BUSINESS / ENTERPRISE]</li>
            <li><strong>Límite de Asistentes:</strong> [CANTIDAD] por evento.</li>
            <li><strong>Límite de Eventos:</strong> [CANTIDAD] por mes/año.</li>
            <li><strong>Límite de Staff:</strong> [CANTIDAD].</li>
            <li><strong>Comisión de Identifikte:</strong> [%] por cada inscripción exitosa.</li>
            <li><strong>Costo Fijo Adicional:</strong> [MONTO EN USD/ARS] por [MES/EVENTO].</li>
            <li><strong>Nivel de Soporte:</strong> [ESTÁNDAR / PRIORITARIO / DEDICADO].</li>
          </ul>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">3. Plazo y Renovación</h2>
          <p>El presente contrato tiene una vigencia de [DURACIÓN] a partir de su firma. Se renovará de forma [AUTOMÁTICA / MANUAL] bajo las mismas condiciones salvo preaviso de [DÍAS] días hábiles.</p>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">4. Obligaciones y Tratamiento de Datos</h2>
          <p>EL CLIENTE garantiza poseer las habilitaciones legales para el desarrollo del evento y asume total responsabilidad ante los asistentes por suspensiones, reembolsos y cancelaciones.</p>
          <p>Para clientes Enterprise (Anexo Opcional SLA): EL PROVEEDOR garantiza un uptime de [UPTIME %] y soporte dedicado [HORARIO].</p>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">5. Propiedad y Devolución de Datos</h2>
          <p>Toda la base de datos de los asistentes es propiedad exclusiva de EL CLIENTE. Al finalizar el contrato, EL CLIENTE podrá exportar la información. EL PROVEEDOR se compromete a no comercializar dichos datos.</p>

          <h2 className="text-xl font-bold text-text-primary mt-8 mb-4">6. Firmas</h2>
          <div className="grid grid-cols-2 gap-8 mt-12 border-t border-border pt-8">
            <div>
              <p>___________________________________</p>
              <p>Por EL PROVEEDOR (Identifikte)</p>
            </div>
            <div>
              <p>___________________________________</p>
              <p>Por EL CLIENTE</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
