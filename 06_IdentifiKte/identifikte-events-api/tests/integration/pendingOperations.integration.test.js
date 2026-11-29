import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import './setup.js';
const app=require('../../src/app'),db=require('./testDatabase'),helpers=require('./helpers');
let fixture,adminToken,staffToken,superToken,caseId;
const base='/api/organization/operations/pending';
beforeAll(()=>helpers.prepareDatabase());
beforeEach(async()=>{
 await helpers.resetDatabase(); fixture=await helpers.seedBaseFixtures();
 const login=async user=>{
   const result=await request(app).post('/api/auth/login').send({email:user.email,password:fixture.password});
   expect(result.status).toBe(200); return result.body.data.accessToken;
 };
 adminToken=await login(fixture.admin); staffToken=await login(fixture.staffUser); superToken=await login(fixture.superadmin);
 caseId=crypto.randomUUID();
 await db.query(`INSERT INTO financial_support_cases(id,organization_id,event_id,category,description) VALUES($1,$2,$3,'other','Caso ficticio para verificar la bandeja')`,[caseId,fixture.admin.organization_id,fixture.paidEvent.id]);
});
afterAll(async()=>{await helpers.resetDatabase();await db.pool.end();});
const get=(url=base,token=adminToken)=>request(app).get(url).set('Authorization',`Bearer ${token}`);
describe('pending operations HTTP isolation and tracking',()=>{
 it('lists the current source and saves only tracking with concurrency control',async()=>{
   const before=(await db.query('SELECT id,payment_status,qr_code,participant_profile_id,additional_data FROM registrations_base ORDER BY id')).rows;
   const list=await get(); expect(list.status).toBe(200); expect(list.headers['cache-control']).toContain('no-store');
   const item=list.body.data.items.find(value=>value.id===caseId); expect(item).toBeTruthy();
   const update={assignedTo:fixture.admin.id,priority:'high',version:item.version};
   const patch=body=>request(app).patch(`${base}/financial_case/${caseId}`).set('Authorization',`Bearer ${adminToken}`).send(body);
   expect((await patch(update)).status).toBe(200); expect((await patch(update)).status).toBe(409);
   const history=await db.query('SELECT * FROM pending_operation_history WHERE source_id=$1',[caseId]); expect(history.rows).toHaveLength(1);
   expect((await db.query('SELECT id,payment_status,qr_code,participant_profile_id,additional_data FROM registrations_base ORDER BY id')).rows).toEqual(before);
   await db.query("UPDATE financial_support_cases SET status='resolved' WHERE id=$1",[caseId]);
   expect((await get()).body.data.items.some(value=>value.id===caseId)).toBe(false);
 });
 it('rejects staff, cross-organization overrides, arbitrary sources and another organization assignee',async()=>{
   expect((await request(app).get(base)).status).toBe(401); expect((await get(base,staffToken)).status).toBe(403);
   expect((await get(`${base}?organizationId=${fixture.superadmin.organization_id}`)).status).toBe(400);
   expect((await request(app).patch(`${base}/financial_case/${caseId}`).set('Authorization',`Bearer ${adminToken}`).send({assignedTo:fixture.superadmin.id,priority:'high',version:0})).status).toBe(400);
   expect((await get('/api/superadmin/operations/pending',adminToken)).status).toBe(403);
   expect((await get('/api/superadmin/operations/pending',superToken)).status).toBe(200);
 });
});
