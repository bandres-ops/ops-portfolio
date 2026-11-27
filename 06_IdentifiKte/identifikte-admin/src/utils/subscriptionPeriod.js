const dateFormatter = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

export function getSubscriptionPeriodDisplay(subscription, now = Date.now()) {
  if (!subscription?.current_period_end) return { date: null, label: null, hasPassed: false };
  const periodEnd = new Date(subscription.current_period_end);
  if (Number.isNaN(periodEnd.getTime())) return { date: null, label: null, hasPassed: false };
  return {
    date: dateFormatter.format(periodEnd),
    label: subscription.cancel_at_period_end ? 'Acceso hasta' : 'Fin del período registrado',
    hasPassed: periodEnd.getTime() <= now,
  };
}

export function getSubscriptionStatusLabel(subscription, now = Date.now()) {
  if (subscription?.status !== 'active') return 'Pendiente';
  const period = getSubscriptionPeriodDisplay(subscription, now);
  if (!period.date) return 'Vigencia sin verificar';
  if (period.hasPassed) return 'Vencido';
  const start = new Date(subscription.current_period_start).getTime();
  return Number.isFinite(start) && start <= now ? 'Activo' : 'Vigencia sin verificar';
}
