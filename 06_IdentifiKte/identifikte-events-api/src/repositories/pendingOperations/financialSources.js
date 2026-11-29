// Normalized rows contain no payment credentials, descriptions or provider payloads.
const financialSources = [
  `SELECT 'financial_case'::text AS source_type,id,organization_id,event_id,
    'Incidencia financiera'::text AS title,status,priority,created_at AS occurred_at,
    NULL::timestamptz AS next_attempt_at,0::int AS attempts,assigned_to AS source_assignee,NULL::uuid AS related_id
    FROM financial_support_cases WHERE status NOT IN ('resolved','closed')`,
  `SELECT 'reconciliation',s.id,s.organization_id,r.event_id,'Conciliación de pago',s.status,
    CASE WHEN s.status IN ('discrepancy','exhausted') THEN 'high' ELSE 'normal' END,
    COALESCE(r.paid_at,r.created_at),s.next_attempt_at,s.attempts,NULL::uuid,r.id
    FROM payment_reconciliation_state s JOIN registrations r ON r.id=s.registration_id AND r.organization_id=s.organization_id
    WHERE s.status<>'verified' AND r.deleted_at IS NULL`,
  `SELECT 'invoice',id,organization_id,NULL::uuid,'Cobro vencido',status,'high',
    COALESCE(billing_period_end,created_at + interval '30 days'),NULL::timestamptz,0,NULL::uuid,NULL::uuid
    FROM invoices WHERE status<>'paid' AND COALESCE(billing_period_end,created_at + interval '30 days')<NOW()`,
  `SELECT 'saas_payment',id,organization_id,NULL::uuid,
    CASE WHEN metadata->>'checkout_state'='reconciliation_required' THEN 'Conciliar cobro del plan' ELSE 'Cobro del plan fallido' END,
    status,'high',created_at,NULL::timestamptz,0,NULL::uuid,NULL::uuid
    FROM payments p WHERE metadata->>'checkout_state'='reconciliation_required' OR
      (status='failed' AND NOT EXISTS(SELECT 1 FROM invoices i WHERE i.id=p.invoice_id AND i.organization_id=p.organization_id AND i.status='paid'))`,
  `SELECT 'commission_payment',id,organization_id,NULL::uuid,'Pago de comisión por conciliar',status,'normal',
    created_at,NULL::timestamptz,0,NULL::uuid,NULL::uuid FROM organization_commission_payments WHERE status='reported'`,
];
module.exports = { financialSources };
