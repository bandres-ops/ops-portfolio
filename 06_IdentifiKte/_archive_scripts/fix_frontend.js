const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'identifikte-admin/src/pages/settings/OrgDomainPage.jsx');
let content = fs.readFileSync(filePath, 'utf8');

const passTarget = `                  <input type="password" className="w-full p-2 rounded border border-border-default text-sm"
                    value={emailSettings.credentials?.pass || ''}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}
                  />`;

const passReplacement = `                  <input type="password" className="w-full p-2 rounded border border-border-default text-sm"
                    value={emailSettings.credentials?.pass || (emailSettings.credentials?._configured ? '********' : '')}
                    onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), pass: e.target.value}})}
                  />`;

const apiTarget = `                <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"
                  value={emailSettings.credentials?.apiKey || ''}
                  onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), apiKey: e.target.value}})}
                />`;

const apiReplacement = `                <input type="password" placeholder="re_..." className="w-full p-2 rounded border border-border-default text-sm"
                  value={emailSettings.credentials?.api_key || (emailSettings.credentials?._configured ? '********' : '')}
                  onChange={e => setEmailSettings({...emailSettings, credentials: {...(emailSettings.credentials || {}), api_key: e.target.value}})}
                />`;

content = content.replace(passTarget, passReplacement);
content = content.replace(apiTarget, apiReplacement);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed OrgDomainPage.jsx');
