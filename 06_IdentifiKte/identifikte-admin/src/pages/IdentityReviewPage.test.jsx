import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import IdentityReviewPage from './IdentityReviewPage';
import api from '../services/api';
vi.mock('../services/api',()=>({default:{get:vi.fn(),patch:vi.fn(),post:vi.fn()}}));
vi.mock('../components/layout/Sidebar',()=>({Sidebar:()=>null}));
const group={id:'group',kind:'document_conflict',evidenceHash:'hash',canConfirmDistinct:false,entities:[{id:'a',profileId:'a',name:'Ana',cardDocument:'123',registrationCount:2,registrations:[{id:'reg',name:'Ana',document:'456',eventId:'event',eventName:'Prueba'}]}]};
const response=(items=[group],partial=false)=>({data:{data:{items,total:items.length,reviewedCount:0,partial}}});
const mount=()=>render(<MemoryRouter><IdentityReviewPage/></MemoryRouter>);
describe('identity review page',()=>{
 beforeEach(()=>vi.clearAllMocks());
 it('shows source documents and protected correction actions without merging profiles',async()=>{
   api.get.mockResolvedValue(response());mount();await screen.findByText('DNI distintos en un mismo perfil');
   expect(screen.getByRole('combobox',{name:'Casos',exact:true})).toBeInTheDocument();
   expect(screen.getByText(/emisión y la impresión quedan bloqueadas/)).toBeInTheDocument();
   expect(screen.getByRole('link',{name:'Ver perfil y datos del carnet'})).toHaveAttribute('href','/participants?profileId=a');
   expect(screen.queryByText('Revisé el caso: son personas distintas')).not.toBeInTheDocument();
 });
 it('requires confirmation and reason and sends the expected old document',async()=>{
   api.get.mockResolvedValue(response());api.patch.mockResolvedValue({data:{data:{updated:true}}});mount();await screen.findByText('DNI distintos en un mismo perfil');
   fireEvent.click(screen.getByRole('button',{name:'Corregir DNI'}));
   expect(screen.getByRole('button',{name:'Confirmar revisión'})).toBeDisabled();
   fireEvent.change(screen.getByLabelText('DNI correcto'),{target:{value:'123'}});
   fireEvent.change(screen.getByLabelText('Motivo de la revisión'),{target:{value:'Verificado con documento original'}});
   fireEvent.click(screen.getByRole('checkbox',{name:/Verifiqué la documentación/}));
   fireEvent.click(screen.getByRole('button',{name:'Confirmar revisión'}));
   await waitFor(()=>expect(api.patch).toHaveBeenCalledWith('/api/organization/identity-review/registrations/reg/document',{document:'123',expectedDocument:'456',reason:'Verificado con documento original'}));
   await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 });
 it('does not call a partial review clear or permit discarding the candidate',async()=>{
   api.get.mockResolvedValue(response([{...group,kind:'possible_duplicate',partial:true,canConfirmDistinct:false}],true));mount();
   await screen.findByText('Posible duplicado por documento');
   expect(screen.getByRole('alert')).toHaveTextContent('Revisión parcial');
   expect(screen.getByRole('button',{name:'Revisé el caso: son personas distintas'})).toBeDisabled();
 });
 it('clears the previous results after a failed refresh',async()=>{
   api.get.mockResolvedValueOnce(response()).mockRejectedValue(new Error('Network'));mount();await screen.findByText('DNI distintos en un mismo perfil');
   await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Actualizar revisión'})));
   await screen.findByRole('alert');expect(screen.queryByText('DNI distintos en un mismo perfil')).not.toBeInTheDocument();
 });
});
