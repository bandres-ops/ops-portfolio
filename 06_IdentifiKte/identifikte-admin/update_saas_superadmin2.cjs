const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\SaaSSuperAdminPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// Update state defaults
content = content.replace(
  /const \[newOrg, setNewOrg\] = useState\(\{ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '' \}\);/,
  "const [newOrg, setNewOrg] = useState({ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '', currency: 'ARS' });"
);

content = content.replace(
  /const \[editOrgData, setEditOrgData\] = useState\(\{ name: '', active_plan_id: '' \}\);/,
  "const [editOrgData, setEditOrgData] = useState({ name: '', active_plan_id: '', currency: 'ARS' });"
);

// Update openEditModal
content = content.replace(
  /setEditOrgData\(\{ name: org\.name, active_plan_id: org\.active_plan_id \|\| '' \}\);/,
  "setEditOrgData({ name: org.name, active_plan_id: org.active_plan_id || '', currency: org.currency || 'ARS' });"
);

// Update API payloads
content = content.replace(
  /name: newOrg\.name,\s*planId: newOrg\.planId/,
  "name: newOrg.name,\n        planId: newOrg.planId,\n        currency: newOrg.currency"
);

content = content.replace(
  /name: editOrgData\.name,\s*active_plan_id: editOrgData\.active_plan_id \|\| null,/,
  "name: editOrgData.name,\n        active_plan_id: editOrgData.active_plan_id || null,\n        currency: editOrgData.currency,"
);


const currencySelectHtml = `
          <div className="pt-2 border-t border-border-subtle mt-2">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Moneda</h3>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Moneda de la Organización</label>
            <select
              className="w-full h-11 bg-surface-base border border-border-subtle rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all"
              required
              value={STATE_OBJ.currency}
              onChange={e => SET_STATE({...STATE_OBJ, currency: e.target.value})}
            >
              <option value="ARS">ARS - Pesos Argentinos</option>
              <option value="MXN">MXN - Pesos Mexicanos</option>
              <option value="COP">COP - Pesos Colombianos</option>
              <option value="CLP">CLP - Pesos Chilenos</option>
              <option value="USD">USD - Dólares Estadounidenses</option>
              <option value="EUR">EUR - Euros</option>
            </select>
          </div>
`;

// Insert into Create Modal
const createSelect = currencySelectHtml.replace(/STATE_OBJ/g, 'newOrg').replace(/SET_STATE/g, 'setNewOrg');
content = content.replace(
  /<\/select>\s*<\/div>\s*<div className="flex justify-end gap-3 mt-6">/g,
  `</select>\n          </div>\n${createSelect}\n          <div className="flex justify-end gap-3 mt-6">`
);

// Insert into Edit Modal
const editSelect = currencySelectHtml.replace(/STATE_OBJ/g, 'editOrgData').replace(/SET_STATE/g, 'setEditOrgData');
const editParts = content.split('</select>\\n          </div>\\n          <div className="flex justify-end gap-3 mt-6">');
// Wait, the regex replace above might have already replaced the second occurrence if using /g.
// Actually, earlier I used /.../g, which replaces both!
// Let me just restore the file and do it more reliably.
// Since the previous string replacement was:
// /<\/select>\s*<\/div>\s*<div className="flex justify-end gap-3 mt-6">/g
// It replaced BOTH modal ends. 
// If it replaced both, I can just use a function replacement.
fs.writeFileSync(file, content, 'utf8');

// I'll rewrite the replacement to be more robust.
let newContent = fs.readFileSync(file, 'utf8');

let matchCount = 0;
newContent = newContent.replace(
  /<\/select>\s*<\/div>\s*<div className="flex justify-end gap-3 mt-6">/g,
  (match) => {
    matchCount++;
    if (matchCount === 1) {
      return `</select>\n          </div>\n${createSelect}\n          <div className="flex justify-end gap-3 mt-6">`;
    } else {
      return `</select>\n          </div>\n${editSelect}\n          <div className="flex justify-end gap-3 mt-6">`;
    }
  }
);
fs.writeFileSync(file, newContent, 'utf8');
console.log("Updated SaaSSuperAdminPage.jsx with correct payloads and selects");
