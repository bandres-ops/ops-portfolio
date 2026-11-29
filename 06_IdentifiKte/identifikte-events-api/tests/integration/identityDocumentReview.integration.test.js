import crypto from 'node:crypto';
import request from 'supertest';
import {afterAll,beforeAll,beforeEach,describe,expect,it} from 'vitest';
import './setup.js';
const app=require('../../src/app'),db=require('./testDatabase'),helpers=require('./helpers');
let fixture,token,staffToken,profileId,second;
const base='/api/organization/identity-review';
beforeAll(()=>helpers.prepareDatabase());
beforeEach(async()=>{
 await helpers.resetDatabase();fixture=await helpers.seedBaseFixtures();
 const login=async user=>{const response=await request(app).post('/api/auth/login').send({email:user.email,password:fixture.password});expect(response.status).toBe(200);return response.body.data.accessToken;};
 token=await login(fixture.admin);staffToken=await login(fixture.staffUser);
 const identity=(await db.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id',[fixture.admin.organization_id])).rows[0];
 profileId=(await db.query('INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name) VALUES($1,$2,$3) RETURNING id',[fixture.admin.organization_id,identity.id,fixture.pendingRegistration.full_name])).rows[0].id;
 second=await helpers.createRegistration({eventId:fixture.paidEvent.id,organizationId:fixture.admin.organization_id,fullName:fixture.pendingRegistration.full_name,email:fixture.pendingRegistration.email});
 await db.query(`UPDATE registrations_base SET participant_profile_id=$1,additional_data=jsonb_build_object('document_number',CASE WHEN id=$2 THEN '123' ELSE '456' END) WHERE id=ANY($3::uuid[])`,[profileId,fixture.pendingRegistration.id,[fixture.pendingRegistration.id,second.id]]);
 await db.query(`INSERT INTO participant_credentials(organization_id,participant_profile_id,token_hash,issued_by) VALUES($1,$2,$3,$4)`,[fixture.admin.organization_id,profileId,crypto.randomBytes(32).toString('hex'),fixture.admin.id]);
});
afterAll(async()=>{await helpers.resetDatabase();await db.pool.end();});
const get=(url,auth=token)=>request(app).get(url).set('Authorization',`Bearer ${auth}`);
describe('identity document HTTP review and print guards',()=>{
 it('corrects a source typo with history and leaves QR, payments, links and active credentials unchanged',async()=>{
  const columns='id,participant_profile_id,payment_status,qr_code';
  const before=(await db.query(`SELECT ${columns} FROM registrations_base ORDER BY id`)).rows;
  const credentials=(await db.query('SELECT * FROM participant_credentials')).rows;
  const list=await get(base);expect(list.status).toBe(200);expect(list.headers['cache-control']).toContain('no-store');
  expect(list.body.data.items.some(group=>group.kind==='document_conflict')).toBe(true);
  const replace=await request(app).post(`/api/organization/participants/${profileId}/card/replace`).set('Authorization',`Bearer ${token}`).send({reason:'Intento de prueba antes de corregir'});
  expect(replace.status).toBe(409);expect(replace.body.error.code).toBe('CARD_PRINT_PARTICIPANT_DOCUMENT_CONFLICT');
  expect((await get(`/api/organization/participants/${profileId}/print-readiness`)).status).toBe(409);
  const input={expectedDocument:'456',document:'123',reason:'Documento original verificado para corregir el error de carga'};
  const correct=body=>request(app).patch(`${base}/registrations/${second.id}/document`).set('Authorization',`Bearer ${token}`).send(body);
  expect((await correct(input)).status).toBe(200);expect((await correct({...input,document:'789'})).status).toBe(409);
  expect((await get(`/api/organization/participants/${profileId}/print-readiness`)).status).toBe(200);
  expect((await db.query('SELECT previous_value,new_value FROM registration_document_corrections')).rows).toEqual([{previous_value:'456',new_value:'123'}]);
  expect((await db.query(`SELECT ${columns} FROM registrations_base ORDER BY id`)).rows).toEqual(before);
  expect((await db.query('SELECT * FROM participant_credentials')).rows).toEqual(credentials);
 });
 it('rejects staff, unauthenticated access, blank documents and stale or fabricated review decisions',async()=>{
  expect((await request(app).get(base)).status).toBe(401);expect((await get(base,staffToken)).status).toBe(403);
  expect((await request(app).patch(`${base}/registrations/${second.id}/document`).set('Authorization',`Bearer ${token}`).send({expectedDocument:'456',document:'---',reason:'No puede vaciarse el documento para eludir el control'})).status).toBe(400);
  expect((await request(app).post(`${base}/distinct-people`).set('Authorization',`Bearer ${token}`).send({evidenceHash:'a'.repeat(64),reason:'Intento con datos que no corresponden al estado actual'})).status).toBe(409);
 });
});
