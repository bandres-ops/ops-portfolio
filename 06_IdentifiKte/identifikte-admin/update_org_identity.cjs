const fs = require('fs');

const path = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\settings\\OrgIdentityPage.jsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  `const [branding, setBranding] = useState({
    logo_url: '',
    brand_color: '#000000',
    social_links: {}
  });`,
  `const [branding, setBranding] = useState({
    logo_url: '',
    brand_color: '#000000',
    social_links: {},
    currency: 'ARS'
  });`
);

content = content.replace(
  `        setBranding({
          logo_url: res.data.data.branding?.logo_url || '',
          brand_color: res.data.data.branding?.brand_color || '#000000',
          social_links: res.data.data.branding?.social_links || {}
        });`,
  `        setBranding({
          logo_url: res.data.data.branding?.logo_url || '',
          brand_color: res.data.data.branding?.brand_color || '#000000',
          social_links: res.data.data.branding?.social_links || {},
          currency: res.data.data.currency || 'ARS'
        });`
);

content = content.replace(
  `    try {
      setSaving(true);
      await api.put('/api/organization/branding', { branding });
      toast.success('Identidad visual actualizada');`,
  `    try {
      setSaving(true);
      const { currency, ...brandingData } = branding;
      await api.put('/api/organization/branding', { branding: brandingData, currency });
      toast.success('Configuración actualizada');`
);

const selectHtml = `
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-3">Moneda de la Organización</label>
            <select
              value={branding.currency}
              onChange={(e) => setBranding({ ...branding, currency: e.target.value })}
              className="w-full bg-surface-elevated border border-border-default rounded-xl px-4 py-3 text-text-primary font-medium focus:outline-none focus:ring-2 focus:ring-brand-primary"
            >
              <option value="ARS">ARS - Pesos Argentinos</option>
              <option value="MXN">MXN - Pesos Mexicanos</option>
              <option value="COP">COP - Pesos Colombianos</option>
              <option value="CLP">CLP - Pesos Chilenos</option>
              <option value="USD">USD - Dólares Estadounidenses</option>
              <option value="EUR">EUR - Euros</option>
            </select>
            <p className="text-xs text-text-tertiary mt-2">Esta moneda se usará en todos los reportes financieros y pantallas de venta de esta organización.</p>
          </div>
`;

content = content.replace(
  `            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-border-subtle flex justify-end">`,
  `            </div>
          </div>
${selectHtml}
        </div>

        <div className="mt-8 pt-6 border-t border-border-subtle flex justify-end">`
);

fs.writeFileSync(path, content, 'utf8');
console.log("Updated OrgIdentityPage.jsx");
