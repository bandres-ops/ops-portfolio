import { act,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach,describe,expect,it,vi } from 'vitest';
import PendingOperationsPage from './PendingOperationsPage';
import api from '../services/api';
vi.mock('../services/api',()=>({default:{get:vi.fn(),patch:vi.fn()}}));
vi.mock('../components/layout/Sidebar',()=>({Sidebar:()=>null}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({user:{accessScope:'admin'}})}));
const item={key:'reconciliation:id',type:'reconciliation',id:'id',title:'Conciliación de pago',organizationName:'Organización A',status:'retry',priority:'high',ageMinutes:1500,occurredAt:'2026-11-26T12:00:00Z',attempts:2,nextAttemptAt:'2026-11-27T12:00:00Z',assignedTo:null,version:0,action:{href:'/finance/payments',label:'Revisar conciliación'}};
const response={data:{data:{items:[item],total:1,checkedAt:'2026-11-27T12:00:00Z'}}};
const mount=()=>render(<MemoryRouter><PendingOperationsPage/></MemoryRouter>);
describe('pending operations inbox',()=>{
 beforeEach(()=>vi.clearAllMocks());
 it('shows age, priority, responsible party and the existing source action',async()=>{
   api.get.mockResolvedValue(response); mount(); await screen.findByText('Conciliación de pago');
   expect(screen.getByRole('combobox',{name:'Tipo',exact:true})).toBeInTheDocument();
   expect(screen.getByRole('combobox',{name:'Prioridad',exact:true})).toBeInTheDocument();
   expect(screen.getByRole('combobox',{name:'Responsable',exact:true})).toBeInTheDocument();
   expect(screen.getByText('1 día')).toBeInTheDocument(); expect(screen.getByText('Prioridad alta')).toBeInTheDocument();
   expect(screen.getByText('Sin asignar',{selector:'dd'})).toBeInTheDocument();
   expect(screen.getByRole('link',{name:'Revisar conciliación'})).toHaveAttribute('href','/finance/payments');
 });
 it('filters without performing any business mutation',async()=>{
   api.get.mockResolvedValue(response); mount(); await screen.findByText('Conciliación de pago');
   fireEvent.change(screen.getByLabelText('Responsable'),{target:{value:'me'}});
   await waitFor(()=>expect(api.get).toHaveBeenLastCalledWith('/api/organization/operations/pending',expect.objectContaining({params:{page:1,limit:25,assignee:'me'}})));
   expect(api.patch).not.toHaveBeenCalled();
 });
 it('assigns tracking with the version and refreshes the pending list',async()=>{
   api.get.mockImplementation(url=>Promise.resolve(url.endsWith('/assignees')?{data:{data:{items:[{id:'user',full_name:'Responsable A'}]}}}:response));
   api.patch.mockResolvedValue({data:{data:{version:1}}}); mount(); await screen.findByText('Conciliación de pago');
   fireEvent.click(screen.getByRole('button',{name:'Asignar responsable / prioridad'}));
   await screen.findByRole('option',{name:'Responsable A'});
   fireEvent.change(screen.getByLabelText('Responsable de seguimiento'),{target:{value:'user'}});
   fireEvent.click(screen.getByRole('button',{name:'Guardar seguimiento'}));
   await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/api/organization/operations/pending/reconciliation/id',{assignedTo:'user',priority:'high',version:0}));
   await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 });
 it('clears old results on failed refresh instead of claiming no pending operations',async()=>{
   api.get.mockResolvedValueOnce(response).mockRejectedValue(new Error('offline')); mount(); await screen.findByText('Conciliación de pago');
   await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Actualizar bandeja'})));
   expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo comprobar');
   expect(screen.queryByText('Conciliación de pago')).not.toBeInTheDocument();
   expect(screen.queryByText('No hay operaciones pendientes con estos filtros.')).not.toBeInTheDocument();
 });
});
