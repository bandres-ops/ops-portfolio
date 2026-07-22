const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src/pages/settings/OrgDomainPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

const target = `            {emailSettings.provider === 'resend' && (
              <div className="bg-surface-overlay p-4 rounded-xl border border-border-default">
                <label className="block text-xs text-text-secondary mb-1">Resend API Key</label>
                <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"
                  value={emailSettings.credentials?.apiKey || ''}
                  onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), apiKey: e.target.value}})}
                />
              </div>
            )}`;

const replacement = `            {emailSettings.provider === 'resend' && (
              <div className="bg-surface-overlay p-4 rounded-xl border border-border-default">
                <label className="block text-xs text-text-secondary mb-1">Resend API Key</label>
                <input type="password" placeholder={emailSettings.credentials?._configured && !emailSettings.credentials?.apiKey ? "•••••••••••••••• (Guardada)" : "re_..."} className="w-full p-2 rounded border border-border-default text-sm"
                  value={emailSettings.credentials?.apiKey || ''}
                  onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), apiKey: e.target.value}})}
                />
              </div>
            )}`;

content = content.replace(target, replacement);
fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed');
