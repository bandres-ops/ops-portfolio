import { describe,expect,it } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const localRequire=createRequire(import.meta.url);
const schemas=localRequire('../../src/validation/pendingOperationSchemas');
const { presentOperation }=localRequire('../../src/services/pendingOperations/operationPresentation');
const row={ id:'00000000-0000-4000-8000-000000000001',organization_id:'org',source_type:'reconciliation',
 status:'retry',effective_priority:'high',occurred_at:'2026-11-26T12:00:00Z',attempts:2,next_attempt_at:'2026-11-27T13:00:00Z',version:0 };
function harness(overrides={}) {
 const trace=[];
 const repository={ find:async()=>row,assignees:async()=>[{id:'user'}],save:async()=>({version:1}),
 history:async(...args)=>trace.push(['history',...args]),list:async()=>({items:[row],total:1}),...overrides };
 const db={ withTenantTransaction:async(org,callback)=>{trace.push(['tenant',org]);return callback({});},
 withGlobalTransaction:async(context,callback)=>{trace.push(['global',context.actor.id]);return callback({});} };
 const module={exports:{}};
 const require=(name)=>name==='../../config/database'?db:name.includes('pendingOperationRepository')?repository:localRequire(name==='./operationPresentation'?'../../src/services/pendingOperations/operationPresentation':'../../src/middleware/errorHandler');
 vm.runInNewContext(fs.readFileSync(new URL('../../src/services/pendingOperations/pendingOperationService.js',import.meta.url),'utf8'),{require,module,Date});
 return {service:module.exports,trace};
}
describe('pending operations boundaries and tracking',()=>{
 const actor={id:'actor',role:'admin',organizationId:'org'};
 const input={assignedTo:'user',priority:'high',version:0};
 it('rejects staff and organization overrides before touching storage',()=>{
   const {service,trace}=harness();
   expect(()=>service.list({...actor,role:'staff'},'org',{})).toThrow();
   expect(()=>service.list(actor,'other',{})).toThrow();
   expect(trace).toHaveLength(0);
 });
 it('saves only tracking and appends an audit in the same tenant transaction',async()=>{
   const {service,trace}=harness();
   expect(await service.update(actor,'org','reconciliation',row.id,input)).toEqual({version:1});
   expect(trace[0]).toEqual(['tenant','org']); expect(trace[1][0]).toBe('history');
 });
 it('rejects changed, resolved and unavailable operations',async()=>{
   await expect(harness({save:async()=>null}).service.update(actor,'org','reconciliation',row.id,input)).rejects.toMatchObject({code:'OPERATION_VERSION_CONFLICT'});
   await expect(harness({find:async()=>null}).service.update(actor,'org','reconciliation',row.id,input)).rejects.toMatchObject({code:'OPERATION_NOT_PENDING'});
   await expect(harness({assignees:async()=>[]}).service.update(actor,'org','reconciliation',row.id,input)).rejects.toMatchObject({code:'INVALID_OPERATION_ASSIGNEE'});
 });
 it('does not reassign a private notification',async()=>{
   await expect(harness().service.update(actor,'org','notification',row.id,input)).rejects.toMatchObject({code:'FIXED_NOTIFICATION_RECIPIENT'});
 });
 it('uses an explicitly authorized global transaction for superadmin',async()=>{
   const {service,trace}=harness(); await service.list({...actor,role:'superadmin'},null,{page:1,limit:25});
   expect(trace[0]).toEqual(['global','actor']);
 });
 it('returns only safe fields, calculates age and marks exhausted retries as terminal',()=>{
   const result=presentOperation({...row,payload:{secret:'PRIVATE'},last_error:'PRIVATE'},false,Date.parse('2026-11-27T12:00:00Z'));
   expect(result.ageMinutes).toBe(1440); expect(result.nextAttemptAt).toBe(row.next_attempt_at);
   expect(JSON.stringify(result)).not.toContain('PRIVATE');
   expect(presentOperation({...row,status:'exhausted'},false).nextAttemptAt).toBeNull();
 });
 it('validates bounds, source names, priorities and optimistic versions',()=>{
   expect(schemas.query.parse({})).toMatchObject({page:1,limit:25});
   expect(()=>schemas.query.parse({limit:101})).toThrow();
   expect(()=>schemas.query.parse({assignee:'someone'})).toThrow();
   expect(()=>schemas.params.parse({type:'arbitrary_table',id:row.id})).toThrow();
   expect(()=>schemas.body.parse({...input,version:-1})).toThrow();
   for(const source_type of ['report_workflow','report_delivery']) {
     expect(presentOperation({...row,source_type,event_id:'event'},false).action.href).toBe('/event/event/reports');
   }
 });
});
