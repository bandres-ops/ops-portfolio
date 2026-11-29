import {describe,it,expect} from 'vitest';
const {buildPrintDocumentIndex}=require('../../src/services/cards/buildPrintDocumentIndex');
const {effectiveStatus}=require('../../src/services/cards/printHistoryService');
const {escaped}=require('../../src/repositories/cards/printHistoryRepository');
const {listQuery}=require('../../src/routes/cardPrintHistory');
const {corsOptions}=require('../../src/config/env');
const {pdfFromSvgs}=require('../../src/services/cardPrintRenderer');
const item=(number)=>({id:'item-'+number,participant_profile_id:'person-'+number,credential_id:'credential-'+number,
 full_name:'Persona '+number,card_number:number,card_data:{_revision:'rev'},personal_data:{document_number:'12.345'},qrPayload:'PRIVATE_QR'});
describe('durable card print document index',()=>{
 it.each([true,false])('maps exactly 25 people with back=%s without changing input order or storing QR material',hasBack=>{
  const items=Array.from({length:25},(_,index)=>item(index+1));
  const result=buildPrintDocumentIndex({items,hasBack,pdf:Buffer.from('PDF'),pageCount:25*(hasBack?2:1)});
  expect(result.entries[0]).toMatchObject({profileId:'person-1',frontPage:1,backPage:hasBack?2:null,cardNumber:'000001',documentNormalized:'12345'});
  expect(result.entries[24]).toMatchObject({profileId:'person-25',frontPage:hasBack?49:25,backPage:hasBack?50:null});
  expect(JSON.stringify(result)).not.toContain('PRIVATE_QR');expect(result.pdfSha256).toHaveLength(64);
 });
 it('keeps a printed-name snapshot after the live person data changes',()=>{
  const person=item(1),index=buildPrintDocumentIndex({items:[person],hasBack:false,pdf:Buffer.from('PDF'),pageCount:1});
  person.full_name='Nombre corregido';person.personal_data.document_number='456';
  expect(index.entries[0]).toMatchObject({fullName:'Persona 1',documentNumber:'12.345'});
 });
 it('fails closed when the page count or document bytes do not agree',()=>{
  expect(()=>buildPrintDocumentIndex({items:[item(1)],hasBack:true,pdf:Buffer.from('PDF'),pageCount:1})).toThrow();
  expect(()=>buildPrintDocumentIndex({items:[],hasBack:false,pdf:Buffer.from('PDF'),pageCount:0})).toThrow();
  expect(()=>buildPrintDocumentIndex({items:[item(1)],hasBack:false,pdf:Buffer.alloc(0),pageCount:1})).toThrow();
 });
 it('agrees with the real PDF renderer page count',async()=>{
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="white"/></svg>';
  const pdf=await pdfFromSvgs([svg,svg,svg,svg],{widthMm:53.98,heightMm:85.6});
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(4);
  expect(buildPrintDocumentIndex({items:[item(1),item(2)],hasBack:true,pdf,pageCount:4}).entries[1].backPage).toBe(4);
 });
 it('reports expired material without mutating the stored job state',()=>{
  const job={status:'COMPLETED',expires_at:'2026-01-01T00:00:00Z'};
  expect(effectiveStatus(job,Date.parse('2026-11-27T00:00:00Z'))).toBe('EXPIRED');expect(job.status).toBe('COMPLETED');
 });
 it('validates pagination and dates, and treats search wildcards literally',()=>{
  expect(listQuery.parse({})).toMatchObject({page:1,search:''});
  expect(()=>listQuery.parse({page:0})).toThrow();expect(()=>listQuery.parse({from:'2026-02-30'})).toThrow();
  expect(()=>listQuery.parse({from:'2026-11-27',to:'2026-11-01'})).toThrow();
  expect(escaped('a_%')).toBe('a\\_\\%');
  expect(corsOptions.exposedHeaders).toContain('X-Card-Print-Document-Sequence');
 });
});
