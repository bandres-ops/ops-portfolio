const fs = require('fs');
let content = fs.readFileSync('src/pages/settings/OrgBillingPage.jsx', 'utf8');

const target = `<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map(plan => (
            <div key={plan.id} className={\`p-6 border rounded-xl flex flex-col \${subscription?.plan_id === plan.id ? 'border-brand-primary bg-brand-primary/5 shadow-md' : 'border-border-default bg-surface-base'}\`}>
              {subscription?.plan_id === plan.id && (
                <span className="self-start px-2 py-1 bg-brand-primary text-white text-[10px] font-bold uppercase rounded mb-3">Plan Actual</span>
              )}
              <h3 className="text-xl font-black">{plan.name}</h3>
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
              )}
            </div>
          ))}
        </div>`;

const replacement = `<div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          {plans.filter(p => p.name !== 'Enterprise').map(plan => (
            <div key={plan.id} className={\`p-6 border rounded-xl flex flex-col \${subscription?.plan_id === plan.id ? 'border-brand-primary bg-brand-primary/5 shadow-md scale-[1.02] transition-transform' : 'border-border-default bg-surface-base hover:border-brand-primary/50 transition-colors'}\`}>
              {subscription?.plan_id === plan.id && (
                <span className="self-start px-2 py-1 bg-brand-primary text-white text-[10px] font-bold uppercase rounded mb-3">Plan Actual</span>
              )}
              <h3 className="text-xl font-black">{plan.name}</h3>
              <p className="text-3xl font-black my-4">\${plan.price}<span className="text-sm font-medium text-text-tertiary">/{plan.limits?.billing_interval_months > 1 ? 'trimestre' : 'mes'}</span></p>
              
              <ul className="text-sm space-y-3 mb-8 flex-1">
                {plan.limits?.marketplace_fee_percent != null && (
                  <li className="flex gap-2 items-start">
                    <CheckCircle size={14} className="text-brand-primary mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-brand-primary">{plan.limits.marketplace_fee_percent}%</strong> de cargo por servicio <br/>
                      <span className="text-[10px] text-text-tertiary uppercase font-bold tracking-wider">(Trasladable al comprador)</span>
                    </span>
                  </li>
                )}
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {((plan.limits?.max_events || plan.limits?.events) < 0 || (plan.limits?.max_events || plan.limits?.events) > 1000) ? 'Eventos Ilimitados' : \`\${plan.limits?.max_events || plan.limits?.events || 1} Eventos / mes\`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {((plan.limits?.max_staff || plan.limits?.staff) < 0 || (plan.limits?.max_staff || plan.limits?.staff) > 1000) ? 'Staff Ilimitado' : \`Hasta \${plan.limits?.max_staff || plan.limits?.staff || 1} Staffs\`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> {((plan.limits?.max_emails || plan.limits?.emails) < 0 || (plan.limits?.max_emails || plan.limits?.emails) > 100000) ? 'Correos Ilimitados' : \`\${plan.limits?.max_emails || plan.limits?.emails || 1000} Correos / mes\`}</li>
              </ul>

              {subscription?.plan_id !== plan.id && (
                <Button variant="primary" className="w-full" onClick={() => handleChangePlan(plan.id)}>
                  Seleccionar Plan
                </Button>
              )}
            </div>
          ))}
        </div>

        {plans.find(p => p.name === 'Enterprise') && (
          <div className={\`p-8 border rounded-xl flex flex-col md:flex-row items-center justify-between gap-8 \${subscription?.plan_id === plans.find(p => p.name === 'Enterprise').id ? 'border-brand-primary bg-brand-primary/5 shadow-md' : 'border-brand-primary/30 bg-gradient-to-r from-surface-base to-brand-primary/5'}\`}>
            <div className="flex-1">
              {subscription?.plan_id === plans.find(p => p.name === 'Enterprise').id && (
                <span className="inline-block px-2 py-1 bg-brand-primary text-white text-[10px] font-bold uppercase rounded mb-3">Plan Actual</span>
              )}
              <h3 className="text-2xl font-black mb-2">Enterprise</h3>
              <p className="text-text-secondary mb-4">La solución definitiva para productoras y grandes festivales que requieren máxima personalización y control total.</p>
              
              <ul className="text-sm flex flex-wrap gap-x-6 gap-y-2">
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-brand-primary shrink-0" /> <strong className="text-brand-primary">Comisiones negociables</strong></li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> Eventos Ilimitados</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> Staff Ilimitado</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-semantic-success shrink-0" /> Marca Blanca</li>
              </ul>
            </div>
            
            <div className="shrink-0 w-full md:w-auto text-center md:text-right flex flex-col items-center md:items-end">
               <p className="text-3xl font-black mb-1">A Medida</p>
               <p className="text-sm font-medium text-text-tertiary mb-4">Contacta a ventas</p>
               <Button variant="primary" size="lg" className="w-full md:w-auto" onClick={() => window.open('mailto:ventas@identifikte.com')}>
                 Hablar con un asesor
               </Button>
            </div>
          </div>
        )}`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
  console.log('Replaced successfully');
} else {
  console.log('Target string not found');
}
