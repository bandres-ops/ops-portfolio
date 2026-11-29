import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import ParticipantCardAuditHistory from './ParticipantCardAuditHistory';
import api from '../../services/api';
vi.mock('../../services/api',()=>({default:{get:vi.fn(),post:vi.fn()}}));
const entry={id:'change',actor_name:'Administradora',actor_role:'admin',fields:['document_number'],occurred_at:'2026-11-27T12:00:00Z',values_available:true};
const data={items:[entry],total:1,page:1};
const values={changes:[{field:'document_number',before:{value:'PRIVATE_OLD',source:'registration'},after:{value:'PRIVATE_NEW',source:'correction'}}]};
async function openHistory(){
 const summary=screen.getByText('Historial de correcciones del carnet');
 const details=summary.closest('details');details.open=true;fireEvent(details,new Event('toggle'));
 await screen.findByText('Administradora');
}
describe('privacy of card correction history',()=>{
 beforeEach(()=>{vi.clearAllMocks();api.get.mockResolvedValue({data:{data}});api.post.mockResolvedValue({data:{data:values}});});
 it('loads metadata only after opening and does not reveal values without an explicit request',async()=>{
  render(<ParticipantCardAuditHistory profileId="profile"/>);
  expect(api.get).not.toHaveBeenCalled();await openHistory();
  expect(screen.getByText('Documento / DNI')).toBeInTheDocument();expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Ver detalle protegido'}));
  expect(screen.queryByText('PRIVATE_OLD')).not.toBeInTheDocument();expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Consultar valores anteriores y nuevos'}));
  expect(await screen.findByText('PRIVATE_OLD')).toBeInTheDocument();expect(screen.getByText('PRIVATE_NEW')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledWith('/api/organization/participants/profile/card-data-history/change/reveal',{purpose:'verify_correction'},expect.objectContaining({signal:expect.any(AbortSignal)}));
  fireEvent.click(screen.getByRole('button',{name:'Cerrar'}));
  expect(screen.queryByText('PRIVATE_OLD')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Ver detalle protegido'}));
  expect(screen.queryByText('PRIVATE_NEW')).not.toBeInTheDocument();
 });
 it('marks old records as unavailable rather than inventing old values',async()=>{
  api.get.mockResolvedValue({data:{data:{...data,items:[{...entry,values_available:false}]}}});
  render(<ParticipantCardAuditHistory profileId="profile"/>);await openHistory();
  expect(screen.getByText(/Este registro antiguo no conserva valores/)).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Ver detalle protegido'})).not.toBeInTheDocument();
 });
 it('clears protected values when the current profile revision changes',async()=>{
  const result=render(<ParticipantCardAuditHistory profileId="profile" revision="old"/>);await openHistory();
  fireEvent.click(screen.getByRole('button',{name:'Ver detalle protegido'}));fireEvent.click(screen.getByRole('button',{name:'Consultar valores anteriores y nuevos'}));
  await screen.findByText('PRIVATE_OLD');
  result.rerender(<ParticipantCardAuditHistory profileId="profile" revision="new"/>);
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.queryByText('PRIVATE_OLD')).not.toBeInTheDocument();
 });
});
