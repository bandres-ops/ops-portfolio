export const operationTypes={ financial_case:'Incidencias financieras',reconciliation:'Conciliaciones',invoice:'Cobros vencidos',saas_payment:'Cobros del plan',commission_payment:'Pagos de comisiones',email:'Correos',webhook:'Webhooks',connector:'Integraciones',automation:'Automatizaciones',notification:'Notificaciones personales',alert:'Alertas operativas',report_workflow:'Preparación de informes',report_delivery:'Envíos de informes' };
export const priorities={ urgent:'Urgente',high:'Alta',normal:'Normal',low:'Baja' };
export function operationAge(minutes) {
 if(minutes<60) return `${minutes} min`;
 if(minutes<1440) return `${Math.floor(minutes/60)} h`;
 const days=Math.floor(minutes/1440);
 return `${days} ${days===1?'día':'días'}`;
}
export function operationStatus(status) {
 return ({ open:'Abierta',in_review:'En revisión',waiting_reply:'Esperando respuesta',referred_provider:'Derivada al proveedor',
 queued:'En cola',processing:'En proceso',retry:'Reintento automático',discrepancy:'Diferencia detectada',exhausted:'Reintentos agotados',
 reported:'Pago informado',failed:'Falló',pending:'Pendiente',FAILED:'Falló',DEAD:'Reintentos agotados',RETRYING:'Reintento automático',
 PENDING:'Pendiente',unread:'Sin leer',OPEN:'Abierta',ACKNOWLEDGED:'Reconocida',PARTIALLY_FAILED:'Falló parcialmente',
 WAITING_FOR_DATA:'Esperando datos',BLOCKED_NO_RECIPIENT:'Sin destinatario disponible' })[status]||'Requiere revisión';
}
