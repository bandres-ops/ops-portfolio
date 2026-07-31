const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'identifikte-admin/src/pages/settings/OrgDomainPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

// Replace CRLF with LF to normalize
content = content.replace(/\r\n/g, '\n');
const lines = content.split('\n');

// We will inject lines at specific indices
// 1. Find state initialization
const stateIndex = lines.findIndex(l => l.includes('credentials: {}'));
if (stateIndex !== -1 && lines[stateIndex + 1].includes('});')) {
  lines.splice(stateIndex + 2, 0, 
    '',
    '  const [showApiKeyInput, setShowApiKeyInput] = useState(false);',
    '  const [showPassInput, setShowPassInput] = useState(false);'
  );
}

// 2. Find set email settings
const setSettingsIndex = lines.findIndex(l => l.includes('setEmailSettings(emailRes.data.data);'));
if (setSettingsIndex !== -1) {
  lines.splice(setSettingsIndex + 1, 0,
    '        setShowApiKeyInput(!emailRes.data.data.credentials?.has_api_key);',
    '        setShowPassInput(!emailRes.data.data.credentials?.has_pass);'
  );
}

// 3. Find password input block
const passLabelIndex = lines.findIndex(l => l.includes('>Contraseña</label>'));
if (passLabelIndex !== -1) {
  const passInputEnd = lines.findIndex((l, i) => i > passLabelIndex && l.includes('</div>'));
  if (passInputEnd !== -1) {
    // Replace the lines between passLabelIndex and passInputEnd
    lines.splice(passLabelIndex + 1, passInputEnd - passLabelIndex - 1,
      '                  {!showPassInput && emailSettings.credentials?.has_pass ? (',
      '                    <div className="flex items-center gap-2">',
      '                      <div className="flex-1 bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary flex items-center gap-2">',
      '                        <CheckCircle size={14} className="text-status-success" />',
      '                        <span>Configurada (••••••••)</span>',
      '                      </div>',
      '                      <Button variant="outline" onClick={() => setShowPassInput(true)}>',
      '                        Cambiar',
      '                      </Button>',
      '                    </div>',
      '                  ) : (',
      '                    <input type="password" placeholder="••••••••" className="w-full p-2 rounded border border-border-default text-sm"',
      '                      value={emailSettings.credentials?.pass || \'\'}',
      '                      onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}',
      '                    />',
      '                  )}'
    );
  }
}

// 4. Find API Key input block
const apiLabelIndex = lines.findIndex(l => l.includes('>Resend API Key</label>'));
if (apiLabelIndex !== -1) {
  const apiInputEnd = lines.findIndex((l, i) => i > apiLabelIndex && l.includes('</div>'));
  if (apiInputEnd !== -1) {
    lines.splice(apiLabelIndex + 1, apiInputEnd - apiLabelIndex - 1,
      '                {!showApiKeyInput && emailSettings.credentials?.has_api_key ? (',
      '                  <div className="flex items-center gap-2">',
      '                    <div className="flex-1 bg-surface-white border border-border-default rounded-lg px-3 py-2 text-sm text-text-secondary flex items-center gap-2">',
      '                      <CheckCircle size={14} className="text-status-success" />',
      '                      <span>API Key configurada (••••••••••••••••)</span>',
      '                    </div>',
      '                    <Button variant="outline" onClick={() => setShowApiKeyInput(true)}>',
      '                      Cambiar API Key',
      '                    </Button>',
      '                  </div>',
      '                ) : (',
      '                  <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"',
      '                    value={emailSettings.credentials?.api_key || \'\'}',
      '                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), api_key: e.target.value}})}',
      '                  />',
      '                )}'
    );
  }
}

fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
console.log('Frontend patched robustly.');
