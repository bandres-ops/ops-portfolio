const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'identifikte-admin/src/pages/settings/OrgDomainPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add state
const stateTarget = `  const [emailSettings, setEmailSettings] = useState({
    provider: 'smtp',
    from_name: '',
    from_email: '',
    credentials: {}
  });`;

const stateReplacement = `  const [emailSettings, setEmailSettings] = useState({
    provider: 'smtp',
    from_name: '',
    from_email: '',
    credentials: {}
  });

  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [showPassInput, setShowPassInput] = useState(false);`;

content = content.replace(stateTarget, stateReplacement);

// 2. Add loadData
const loadTarget = `      if (emailRes.data.data) {
        setEmailSettings(emailRes.data.data);
      }`;
      
const loadReplacement = `      if (emailRes.data.data) {
        setEmailSettings(emailRes.data.data);
        setShowApiKeyInput(!emailRes.data.data.credentials?.has_api_key);
        setShowPassInput(!emailRes.data.data.credentials?.has_pass);
      }`;

content = content.replace(loadTarget, loadReplacement);

// 3. Update Pass
const passTarget = `                <div>
                  <label className="block text-xs text-text-secondary mb-1">Contraseña</label>
                  <input type="password" className="w-full p-2 rounded border border-border-default text-sm"
                    value={emailSettings.credentials?.pass || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}
                  />
                </div>`;

const passReplacement = `                <div>
                  <label className="block text-xs text-text-secondary mb-1">Contraseña</label>
                  {!showPassInput && emailSettings.credentials?.has_pass ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary flex items-center gap-2">
                        <CheckCircle size={14} className="text-status-success" />
                        <span>Configurada (••••••••)</span>
                      </div>
                      <Button variant="outline" onClick={() => setShowPassInput(true)}>
                        Cambiar
                      </Button>
                    </div>
                  ) : (
                    <input type="password" placeholder="••••••••" className="w-full p-2 rounded border border-border-default text-sm"
                      value={emailSettings.credentials?.pass || ''}
                      onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}
                    />
                  )}
                </div>`;

content = content.replace(passTarget, passReplacement);

// 4. Update API Key
const apiTarget = `              <div className="bg-surface-overlay p-4 rounded-xl border border-border-default">
                <label className="block text-xs text-text-secondary mb-1">Resend API Key</label>
                <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"
                  value={emailSettings.credentials?.apiKey || ''}
                  onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), apiKey: e.target.value}})}
                />
              </div>`;

const apiReplacement = `              <div className="bg-surface-overlay p-4 rounded-xl border border-border-default">
                <label className="block text-xs text-text-secondary mb-1">Resend API Key</label>
                {!showApiKeyInput && emailSettings.credentials?.has_api_key ? (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary flex items-center gap-2">
                      <CheckCircle size={14} className="text-status-success" />
                      <span>API Key configurada (••••••••••••••••)</span>
                    </div>
                    <Button variant="outline" onClick={() => setShowApiKeyInput(true)}>
                      Cambiar API Key
                    </Button>
                  </div>
                ) : (
                  <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"
                    value={emailSettings.credentials?.api_key || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), api_key: e.target.value}})}
                  />
                )}
              </div>`;

content = content.replace(apiTarget, apiReplacement);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Frontend patched.');
