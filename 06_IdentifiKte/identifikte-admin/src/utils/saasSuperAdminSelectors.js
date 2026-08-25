export const formatMoney = (value) => new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
}).format(value || 0);

export const planMonthlyLabel = (plan) => {
  if (plan?.plan_code === 'enterprise' || plan?.billing_mode === 'custom') return 'A medida';
  if (plan?.plan_code === 'standard') return 'Gratis';
  if (plan?.monthly_price === null || plan?.monthly_price === undefined) return 'Configurable';
  return formatMoney(plan.monthly_price);
};

export const formatLimit = (limit) => {
  if (limit === undefined || limit === null) return 'N/A';
  return limit === -1 ? 'Ilimitado' : limit;
};

export const filterOrganizations = (organizations, search, planFilter, statusFilter) => {
  let result = organizations;

  if (search.trim()) {
    const term = search.trim().toLowerCase();
    result = result.filter((organization) => (
      organization.name.toLowerCase().includes(term)
      || (organization.custom_domain && organization.custom_domain.toLowerCase().includes(term))
    ));
  }

  if (planFilter !== 'all') {
    result = result.filter((organization) => organization.active_plan_id === planFilter);
  }

  if (statusFilter !== 'all') {
    result = result.filter((organization) => organization.status === statusFilter);
  }

  return [...result].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
};

export const sortPlans = (plans) => {
  const planOrder = { standard: 1, pro: 2, enterprise: 3 };

  return [...plans].sort((a, b) => {
    const nameA = a.name.toLowerCase();
    const nameB = b.name.toLowerCase();
    let orderA = 99;
    let orderB = 99;

    for (const [key, value] of Object.entries(planOrder)) {
      if (nameA.includes(key)) orderA = value;
      if (nameB.includes(key)) orderB = value;
    }
    return orderA - orderB;
  });
};
