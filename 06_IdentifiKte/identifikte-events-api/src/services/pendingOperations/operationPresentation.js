const actions = {
 financial_case: ['Revisar incidencia','/finance/payments'],
 reconciliation: ['Revisar conciliación','/finance/payments'],
 invoice: ['Revisar cobro','/settings/billing'],
 saas_payment: ['Revisar cobro del plan','/settings/billing'],
 commission_payment: ['Revisar pago de comisión','/settings/billing'],
 email: ['Revisar comunicaciones','/settings/identity'],
 webhook: ['Revisar entrega y reintento','/settings/integrations'],
 connector: ['Revisar ejecución y reintento','/settings/integrations'],
};
const actionFor = (row, global) => {
 if (['report_workflow','report_delivery'].includes(row.source_type)) return { label:'Revisar informe final y envíos',href:`/event/${row.event_id}/reports` };
 if (row.source_type==='email' && row.event_id) return { label:'Revisar inscripción y comunicaciones',href:`/event/${row.event_id}` };
 if (row.source_type==='automation') return { label:'Revisar automatización',href:`/event/${row.event_id}/automations` };
 if (row.source_type==='alert') return { label:'Revisar alerta',href:`/event/${row.event_id}/operations` };
 if (row.source_type==='notification') return { label:'Revisar evento de la notificación',href:`/event/${row.event_id}/operations` };
 if (global) {
   if (row.source_type==='financial_case') return { label:'Revisar incidencia',href:'/superadmin/finance/incidents' };
   if (row.source_type==='commission_payment') return { label:'Conciliar comisión',href:'/superadmin/finance/commissions' };
   if (['invoice','saas_payment','reconciliation'].includes(row.source_type)) return { label:'Revisar cobros y conciliaciones',href:'/superadmin/reports' };
   if (row.source_type==='email') return { label:'Revisar salud de envíos',href:'/superadmin/saas' };
   return { label:'Revisar con la organización',href:'/superadmin/organizations',instruction:'El reintento se realiza desde Integraciones de la organización, con sus permisos y plan vigentes. La referencia identifica la ejecución.' };
 }
 const [label,href] = actions[row.source_type];
 return { label,href };
};
const presentOperation = (row, global, now=Date.now()) => ({
 key:`${row.source_type}:${row.id}`,type:row.source_type,id:row.id,
 organizationId:row.organization_id,organizationName:row.organization_name,
 eventId:row.event_id,eventName:row.event_name,title:row.title,status:row.status,
 priority:row.effective_priority,occurredAt:row.occurred_at,
 ageMinutes:Math.max(0,Math.floor((now-new Date(row.occurred_at).getTime())/60000)),
 attempts:row.attempts,nextAttemptAt:['retry','RETRYING','pending','processing','queued','WAITING_FOR_DATA'].includes(row.status) ? row.next_attempt_at : null,
 assignedTo:row.assigned_to ? { id:row.assigned_to,name:row.assigned_name || 'Usuario no disponible',active:row.assigned_status==='active' } : null,
 version:row.version,action:actionFor(row,global),
});
module.exports = { presentOperation,actionFor };
