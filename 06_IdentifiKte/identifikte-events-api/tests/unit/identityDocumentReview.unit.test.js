import {describe,it,expect} from 'vitest';
const {normalizeDocument,documentConflict}=require('../../src/services/identity/documentIdentity');
const {buildIdentityReview}=require('../../src/services/identity/buildIdentityReview');
const {assertCompatibleDocumentLink,applyDocumentBlocks}=require('../../src/services/identity/profileDocumentChecks');
const {loadPersonalData}=require('../../src/services/cardDataService');
const cards=require('../../src/services/participantCardService');
const profile=(id,name='Ana')=>({id,full_name:name,card_data:{}});
const registration=(id,profileId,document,name='Ana')=>({id,participant_profile_id:profileId,event_id:'event',event_name:'Evento',full_name:name,additional_data:{document_number:document,medical_condition:'SECRET'}});
describe('document identity checks and duplicate review',()=>{
 it('normalizes formatting while preserving document letters and leading zeros',()=>{
   expect(normalizeDocument('29.277.293')).toBe(normalizeDocument('29 277 293'));
   expect(normalizeDocument('ab-001')).toBe('AB001');
   expect(normalizeDocument('001')).not.toBe(normalizeDocument('1'));
 });
 it('does not use shared names or emails as identity and does not flag repeated registrations of one profile',()=>{
   const a=profile('a'),b=profile('b');a.email=b.email='family@example.test';
   expect(buildIdentityReview({profiles:[a,b],registrations:[registration('1','a','123'),registration('2','b','456'),registration('3','a','123')],partial:false})).toEqual([]);
 });
 it('finds distinct linked documents and cannot hide them with a card correction',async()=>{
   const rows=[registration('1','a','123'),registration('2','a','456')];
   expect(documentConflict(rows)).toBe(true);
   const client={query:async()=>({rows})};
   await expect(loadPersonalData({client,organizationId:'org',profiles:[{...profile('a'),card_data:{document_number:'123',_name_override:true}}],requireConsistentName:true})).rejects.toMatchObject({code:'CARD_PRINT_PARTICIPANT_DOCUMENT_CONFLICT'});
   const groups=buildIdentityReview({profiles:[profile('a')],registrations:rows,partial:false});
   expect(groups[0].kind).toBe('document_conflict');expect(groups[0].canConfirmDistinct).toBe(false);
 });
 it('shows same document across separate profiles as a review candidate, not a merge',()=>{
   const data={profiles:[profile('a'),profile('b','María')],registrations:[registration('1','a','12.345'),registration('2','b','12345','María')],partial:false};
   const group=buildIdentityReview(data)[0];
   expect(group.kind).toBe('possible_duplicate');expect(group.entityCount).toBe(2);expect(group.canConfirmDistinct).toBe(true);
   expect(JSON.stringify(group)).not.toContain('SECRET');
   const oldHash=group.evidenceHash;data.registrations[1].full_name='Otra persona';
   expect(buildIdentityReview(data)[0].evidenceHash).not.toBe(oldHash);
 });
 it('keeps the existing name guard and explicit administrative name corrections',async()=>{
   const client={query:async()=>({rows:[registration('1','a','123','María')]})};
   await expect(loadPersonalData({client,organizationId:'org',profiles:[profile('a')],requireConsistentName:true})).rejects.toMatchObject({code:'CARD_PRINT_PARTICIPANT_NAME_MISMATCH'});
   const result=await loadPersonalData({client,organizationId:'org',profiles:[{...profile('a'),card_data:{_name_override:true}}],requireConsistentName:true});
   expect(result.get('a').document_number).toBe('123');
 });
 it('does not permit dismissing incomplete or oversized comparisons',()=>{
   const data={profiles:[profile('a'),profile('b')],registrations:[registration('1','a','1'),registration('2','b','1')],partial:true};
   expect(buildIdentityReview(data)[0].canConfirmDistinct).toBe(false);
   data.partial=false;for(let i=3;i<15;i++)data.registrations.push(registration(String(i),'a','1'));
   expect(buildIdentityReview(data)[0].canConfirmDistinct).toBe(false);
 });
 it('detects profiles with only a card document and distinct unlinked registrations',()=>{
   const a=profile('a');a.card_data.document_number='123';
   const groups=buildIdentityReview({profiles:[a],registrations:[registration('1',null,'123'),registration('2',null,'123')],partial:false});
   expect(groups[0].entityCount).toBe(3);
 });
 it('blocks contradictory links before writing and permits equivalent formatting',async()=>{
   const client={query:async(sql)=>{expect(sql).toMatch(/^SELECT/);return{rows:[registration('1','a','12.345')]};}};
   await expect(assertCompatibleDocumentLink(client,'org',profile('a'),registration('2',null,'999'))).rejects.toMatchObject({code:'REGISTRATION_PROFILE_DOCUMENT_CONFLICT'});
   await expect(assertCompatibleDocumentLink(client,'org',profile('a'),registration('2',null,'12345'))).resolves.toBeUndefined();
 });
 it('blocks an affected preflight item without blocking unrelated participants',async()=>{
   const client={query:async()=>({rows:[registration('1','a','123'),registration('2','a','456')]})};
   const items=await applyDocumentBlocks(client,'org',[{profileId:'a',operation:'REPLACE'},{profileId:'b',operation:'ISSUE'}]);
   expect(items[0]).toMatchObject({classification:'BLOCKED_IDENTITY_DOCUMENT',operation:null});
   expect(items[1].operation).toBe('ISSUE');
 });
 it.each(['issueCard','replaceCard','checkPrint'])('prevents %s from touching credentials when documents conflict',async method=>{
   const trace=[];const client={query:async sql=>{trace.push(sql);return{rows:sql.includes('SELECT id, full_name, email')?[profile('a')]:[registration('1','a','123'),registration('2','a','456')]};}};
   await expect(cards[method]({client,organizationId:'org',profileId:'a',actor:{id:'admin'}})).rejects.toMatchObject({code:'CARD_PRINT_PARTICIPANT_DOCUMENT_CONFLICT'});
   expect(trace).toHaveLength(2);expect(trace.every(sql=>sql.trim().startsWith('SELECT'))).toBe(true);
 });
});
