const fs = require('fs');
let content = fs.readFileSync('src/pages/settings/OrgBillingPage.jsx', 'utf8');

const fixRegex = /<\/Button>\s*<\/div>\s*\)\}\s*<Link className="text-brand-primary" \/> Pasarela de Pagos/;

const replacement = `                </Button>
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
        )}
      </Card>

      {/* Mercado Pago Connect */}
      <Card className="p-8">
        <h2 className="text-lg font-black uppercase mb-6 flex items-center gap-2 border-b border-border-subtle pb-4">
          <Link className="text-brand-primary" /> Pasarela de Pagos`;

if (fixRegex.test(content)) {
  content = content.replace(fixRegex, replacement);
  fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
  console.log('Fixed successfully');
} else {
  console.log('Regex not found');
}
