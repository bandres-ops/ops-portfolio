const fs = require('fs');
let content = fs.readFileSync('src/pages/settings/OrgBillingPage.jsx', 'utf8');

const regex = /<h3 className="text-xl font-black">\{plan\.name\}<\/h3>[\s\S]*?\{subscription\?\.plan_id !== plan\.id && \(\s*<Button variant="primary" className="w-full" onClick=\{\(\) => handleChangePlan\(plan\.id\)\}>\s*Seleccionar Plan\s*<\/Button>\s*\)\}/;

const replacement = `<h3 className="text-xl font-black">{plan.name}</h3>
              {plan.name === 'Enterprise' ? (
                <div className="my-4">
                  <p className="text-3xl font-black">A Medida</p>
                  <p className="text-sm font-medium text-text-tertiary">Contactar a ventas</p>
                </div>
              ) : (
                <p className="text-3xl font-black my-4">\${plan.price}<span className="text-sm font-medium text-text-tertiary">/{plan.limits?.billing_interval_months > 1 ? 'trimestre' : 'mes'}</span></p>
              )}
              
              <ul className="text-sm space-y-3 mb-8 flex-1">
                {plan.limits?.marketplace_fee_percent != null && (
                  <li className="flex gap-2 items-start">
                    <CheckCircle size={14} className="text-brand-primary mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-brand-primary">{plan.limits.marketplace_fee_percent}%</strong> de cargo por servicio <br/>
                      <span className="text-xs text-text-tertiary">(Trasladable al comprador)</span>
                    </span>
                  </li>
                )}
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {(plan.limits?.max_events || plan.limits?.events) > 1000 ? 'Eventos Ilimitados' : \`\${plan.limits?.max_events || plan.limits?.events || 1} Eventos / mes\`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {(plan.limits?.max_staff || plan.limits?.staff) > 1000 ? 'Staff Ilimitado' : \`Hasta \${plan.limits?.max_staff || plan.limits?.staff || 1} Staffs\`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {(plan.limits?.max_emails || plan.limits?.emails) > 100000 ? 'Correos Ilimitados' : \`\${plan.limits?.max_emails || plan.limits?.emails || 1000} Correos / mes\`}</li>
              </ul>

              {subscription?.plan_id !== plan.id && (
                <Button variant={plan.name === 'Enterprise' ? 'outline' : 'primary'} className="w-full" onClick={() => plan.name === 'Enterprise' ? window.open('mailto:ventas@identifikte.com') : handleChangePlan(plan.id)}>
                  {plan.name === 'Enterprise' ? 'Contactar a Ventas' : 'Seleccionar Plan'}
                </Button>
              )}`;

if (regex.test(content)) {
  content = content.replace(regex, replacement);
  fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
  console.log('Replaced successfully');
} else {
  console.log('Regex not found');
}
