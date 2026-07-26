const fs = require('fs');
let content = fs.readFileSync('src/pages/settings/OrgBillingPage.jsx', 'utf8');

const target = `  const handleChangePlan = async (planId) => {
    try {
      setLoading(true);
      await api.post('/api/organization/billing/subscription/change-plan', { newPlanId: planId });
      toast.success('Plan cambiado exitosamente');
      loadData();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'Error al cambiar de plan');
      setLoading(false);
    }
  };`;

const replacement = `  const handleChangePlan = async (planId) => {
    try {
      setLoading(true);
      const res = await api.post('/api/organization/billing/subscription/change-plan', { newPlanId: planId });
      
      const checkoutUrl = res.data?.data?.checkoutUrl;
      if (checkoutUrl) {
        toast.info('Redirigiendo a la pasarela de pago...', { duration: 3000 });
        window.location.href = checkoutUrl;
      } else {
        toast.success('Plan cambiado exitosamente');
        loadData();
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'Error al cambiar de plan');
      setLoading(false);
    }
  };`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
  console.log('Successfully updated handleChangePlan');
} else {
  const regex = /const handleChangePlan = async \(planId\) => \{[\s\S]*?setLoading\(false\);\r?\n\s*\}\r?\n\s*\};/m;
  if (regex.test(content)) {
    content = content.replace(regex, replacement);
    fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
    console.log('Successfully updated handleChangePlan via regex');
  } else {
    console.log('Could not find target block');
  }
}
