// Reverse access only when the refunded payment actually granted this period.
// A later paid invoice keeps its independently purchased access intact.
const reverseSubscription = async (client, invoice, existing, status) => {
  if (!['refunded', 'charged_back'].includes(status) || !invoice.subscription_id
    || !['paid', 'success'].includes(existing?.status)) return;
  if (!existing.metadata?.subscription_renewal_applied && !invoice.plan_change?.applied_at
    && invoice.description !== 'Renovación de Suscripción') return;
  await client.query(`UPDATE subscriptions s SET status='past_due',updated_at=NOW()
    WHERE s.id=$1 AND s.organization_id=$2 AND NOT EXISTS (
      SELECT 1 FROM invoices newer WHERE newer.subscription_id=s.id AND newer.organization_id=s.organization_id
      AND newer.id<>$3 AND newer.status='paid' AND newer.paid_at >= $4::timestamp
    )`, [invoice.subscription_id, invoice.organization_id, invoice.id, invoice.paid_at]);
};

module.exports = { reverseSubscription };
