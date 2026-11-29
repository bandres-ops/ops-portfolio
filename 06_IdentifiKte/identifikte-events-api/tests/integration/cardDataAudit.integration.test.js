import request from 'supertest';
import {afterAll,beforeAll,beforeEach,describe,expect,it} from 'vitest';
import './setup.js';
const app=require('../../src/app'),db=require('./testDatabase'),helpers=require('./helpers');
let fixture,profileId,adminToken,staffToken,superToken;
beforeAll(()=>helpers.prepareDatabase());
beforeEach(async()=>{
 await helpers.resetDatabase();fixture=await helpers.seedBaseFixtures();
 const login=async user=>{const response=await request(app).post('/api/auth/login').send({email:user.email,password:fixture.password});expect(response.status).toBe(200);return response.body.data.accessToken;};
 adminToken=await login(fixture.admin);staffToken=await login(fixture.staffUser);superToken=await login(fixture.superadmin);
 const identity=(await db.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id',[fixture.admin.organization_id])).rows[0];
 profileId=(await db.query('INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name) VALUES($1,$2,$3) RETURNING id',[fixture.admin.organization_id,identity.id,fixture.pendingRegistration.full_name])).rows[0].id;
 await db.query(`UPDATE registrations_base SET participant_profile_id=$1,additional_data='{"document_number":"RESTRICTED_OLD_DNI","medical_condition":"NEVER_COPY_HEALTH"}'::jsonb WHERE id=$2`,[profileId,fixture.pendingRegistration.id]);
});
afterAll(async()=>{await helpers.resetDatabase();await db.pool.end();});
const base=()=>`/api/organization/participants/${profileId}/card-data-history`;
const auth=(method,url,token=adminToken)=>request(app)[method](url).set('Authorization',`Bearer ${token}`);
describe('private personal card correction audit HTTP',()=>{
 it('keeps the edit contract and general metadata safe, then reveals values only through an audited scoped request',async()=>{
  const before=(await db.query('SELECT id,payment_status,qr_code,participant_profile_id,additional_data FROM registrations_base ORDER BY id')).rows;
  const updated=await auth('patch',`/api/organization/participants/${profileId}/card-data`).send({document_number:'RESTRICTED_NEW_DNI'});
  expect(updated.status).toBe(200);expect(updated.body.data).toEqual({updated:true});
  const list=await auth('get',base());expect(list.status).toBe(200);expect(list.headers['cache-control']).toContain('no-store');
  expect(list.body.data.total).toBe(1);expect(JSON.stringify(list.body)).not.toMatch(/RESTRICTED_|encrypted_changes|NEVER_COPY_HEALTH/);
  const changeId=list.body.data.items[0].id;
  const general=(await db.query("SELECT details FROM audit_logs WHERE action='participant.card_data_updated' AND entity_id=$1",[profileId])).rows;
  expect(general).toHaveLength(1);expect(JSON.stringify(general)).not.toContain('RESTRICTED_');
  expect((await db.query('SELECT encrypted_changes FROM participant_card_data_audits WHERE id=$1',[changeId])).rows[0].encrypted_changes).not.toContain('RESTRICTED_');
  const revealed=await auth('post',`${base()}/${changeId}/reveal`).send({purpose:'verify_correction'});
  expect(revealed.status).toBe(200);expect(revealed.headers['cache-control']).toContain('no-store');
  expect(revealed.body.data.changes[0]).toMatchObject({field:'document_number',before:{value:'RESTRICTED_OLD_DNI'},after:{value:'RESTRICTED_NEW_DNI'}});
  expect(JSON.stringify(revealed.body)).not.toContain('NEVER_COPY_HEALTH');
  expect((await db.query('SELECT purpose FROM participant_card_data_audit_access WHERE change_id=$1',[changeId])).rows).toEqual([{purpose:'verify_correction'}]);
  expect((await db.query('SELECT id,payment_status,qr_code,participant_profile_id,additional_data FROM registrations_base ORDER BY id')).rows).toEqual(before);
  const revision=(await db.query('SELECT card_data FROM organization_participant_profiles WHERE id=$1',[profileId])).rows[0].card_data._revision;
  expect((await auth('patch',`/api/organization/participants/${profileId}/card-data`).send({document_number:'RESTRICTED_NEW_DNI'})).status).toBe(200);
  expect((await db.query('SELECT card_data FROM organization_participant_profiles WHERE id=$1',[profileId])).rows[0].card_data._revision).toBe(revision);
  expect((await auth('get',base())).body.data.total).toBe(1);
 });
 it('does not disclose private history to staff, platform-wide roles or an invalid consultation purpose',async()=>{
  expect((await request(app).get(base())).status).toBe(401);
  expect((await auth('get',base(),staffToken)).status).toBe(403);expect((await auth('get',base(),superToken)).status).toBe(403);
  expect((await auth('get',base()+'?organizationId='+fixture.superadmin.organization_id)).status).toBe(400);
  expect((await auth('post',base()+'/00000000-0000-4000-8000-000000000010/reveal').send({purpose:'arbitrary free text'})).status).toBe(400);
 });
 it('rolls back the correction if the encryption key is unavailable',async()=>{
  const encryptionKey=process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY;
  try{
   delete process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY;
   const result=await auth('patch',`/api/organization/participants/${profileId}/card-data`).send({full_name:'Should not be saved'});
   expect(result.status).toBe(503);expect(result.body.error.code).toBe('CARD_DATA_AUDIT_UNAVAILABLE');
  }finally{process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY=encryptionKey;}
  expect((await db.query('SELECT full_name FROM organization_participant_profiles WHERE id=$1',[profileId])).rows[0].full_name).toBe(fixture.pendingRegistration.full_name);
  expect((await auth('get',base())).body.data.total).toBe(0);
 });
});
