import {beforeEach,afterEach,describe,it,expect} from 'vitest';
const {buildCardDataChanges}=require('../../src/services/audit/cardDataAuditChanges');
const {sealCardAudit,openCardAudit}=require('../../src/services/audit/cardDataAuditCrypto');
const service=require('../../src/services/audit/cardDataAuditService');
const context={id:'change',organizationId:'org',profileId:'profile'};
let previous;
beforeEach(()=>{
 previous={key:process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY,version:process.env.PERSISTED_CREDENTIALS_KEY_VERSION,keys:process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS};
 process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY=Buffer.alloc(32,11).toString('base64');process.env.PERSISTED_CREDENTIALS_KEY_VERSION='audit-test';delete process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS;
});
afterEach(()=>{
 for(const [name,value] of [['PERSISTED_CREDENTIALS_ENCRYPTION_KEY',previous.key],['PERSISTED_CREDENTIALS_KEY_VERSION',previous.version],['PERSISTED_CREDENTIALS_PREVIOUS_KEYS',previous.keys]]){if(value===undefined)delete process.env[name];else process.env[name]=value;}
});
describe('private before/after card correction audit',()=>{
 it('captures inherited values, an explicit blank and a role override without copying unrelated personal data',()=>{
  const changes=buildCardDataChanges({full_name:'Ana',card_data:{}},{document_number:'123',emergency_contact_phone:'PRIVATE_PHONE',medical_condition:'NEVER_COPY'},
   {document_number:'456',emergency_contact_phone:''});
  expect(changes).toEqual([{field:'document_number',before:{value:'123',source:'registration'},after:{value:'456',source:'correction'}},
   {field:'emergency_contact_phone',before:{value:'PRIVATE_PHONE',source:'registration'},after:{value:'',source:'correction'}}]);
  expect(JSON.stringify(changes)).not.toContain('NEVER_COPY');
 });
 it('records an explicit override even if its visible value is unchanged',()=>{
  expect(buildCardDataChanges({full_name:'Ana',card_data:{}},{document_number:'123'},{document_number:'123'})).toHaveLength(1);
  expect(buildCardDataChanges({full_name:'Ana',card_data:{}},{},{full_name:'Ana'})).toHaveLength(1);
 });
 it('does not manufacture changes when a correction is already identical',()=>{
  expect(buildCardDataChanges({full_name:'Ana',card_data:{document_number:'123',_name_override:true}},{document_number:'123'},{document_number:'123',full_name:'Ana'})).toEqual([]);
 });
 it.each([{qr:'secret'},{email:'private'},{_revision:'fake'},{document_number:123},{full_name:''}])('refuses fields or values outside the correction contract: %j',input=>{
  expect(()=>buildCardDataChanges({full_name:'Ana',card_data:{}},{},input)).toThrow();
 });
 it('encrypts before/after values and binds them to their organization, person and correction',()=>{
  const changes=buildCardDataChanges({full_name:'Ana',card_data:{}},{document_number:'SECRET_OLD'},{document_number:'SECRET_NEW'});
  const encrypted=sealCardAudit(context,changes);
  expect(encrypted).toMatch(/^idkenc:/);expect(encrypted).not.toContain('SECRET_OLD');expect(encrypted).not.toContain('SECRET_NEW');
  expect(openCardAudit(context,encrypted)).toEqual(changes);
  for(const invalid of [{...context,id:'other'},{...context,organizationId:'other'},{...context,profileId:'other'}]){
   expect(()=>openCardAudit(invalid,encrypted)).toThrow();
  }
 });
 it('fails closed on missing keys or tampered ciphertext without echoing protected data',()=>{
  const encrypted=sealCardAudit(context,[{field:'document_number',before:{value:'SECRET_OLD',source:'registration'},after:{value:'SECRET_NEW',source:'correction'}}]);
  expect(()=>openCardAudit(context,encrypted.slice(0,-8)+'tampered')).toThrow();
  delete process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY;
  expect(()=>sealCardAudit(context,[])).toThrow('auditoría protegida');
 });
 it('keeps previous key versions readable through the existing key ring',()=>{
  const changes=buildCardDataChanges({full_name:'Ana',card_data:{}},{document_number:'123'},{document_number:'456'});
  const encrypted=sealCardAudit(context,changes),oldKey=process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY;
  process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY=Buffer.alloc(32,22).toString('base64');process.env.PERSISTED_CREDENTIALS_KEY_VERSION='audit-next';
  process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS=JSON.stringify({'audit-test':oldKey});
  expect(openCardAudit(context,encrypted)).toEqual(changes);
 });
 it('does not allow staff, platform-wide roles, organization overrides or free-text purposes to reveal values',()=>{
  for(const actor of [{id:'a',role:'staff',organizationId:'org'},{id:'a',role:'superadmin',organizationId:'org'},{id:'a',role:'admin',organizationId:'other'}]){
   expect(()=>service.list('org','profile',1,actor)).toThrow();
  }
  expect(()=>service.reveal('org','profile','change',{id:'a',role:'admin',organizationId:'org'},'PRIVATE_FREE_TEXT')).toThrow();
 });
});
