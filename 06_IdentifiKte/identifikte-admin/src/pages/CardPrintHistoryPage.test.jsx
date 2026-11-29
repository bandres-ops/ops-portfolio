import {act,fireEvent,render,screen} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import CardPrintHistoryPage from './CardPrintHistoryPage';
import api from '../services/api';
import {parsePrintSelection,printPdfFilename} from '../features/cards/printHistoryLinks';
vi.mock('../services/api',()=>({default:{get:vi.fn(),post:vi.fn()}}));
vi.mock('../components/layout/Sidebar',()=>({Sidebar:()=>null}));
const id='00000000-0000-4000-8000-000000000001',person='00000000-0000-4000-8000-000000000002';
const job={id,template_name:'Plantilla clara',actor_name:'Admin',effective_status:'EXPIRED',material_available:false,created_at:'2026-11-27T12:00:00Z',document_count:1,participant_count:1,width_mm:53.98,height_mm:85.6};
const detail={job,participants:[{item_id:'item',participant_profile_id:person,full_name:'Andrés',status:'EXPIRED',operational_status:'ISSUED'}],documents:[{id:'document',sequence:1,page_count:2,generated_at:job.created_at,pdf_sha256:'hash',entries:[{position:1,full_name:'Jesica',current_name:'Andrés',document_number:'123',participant_profile_id:person,card_number:'000001',front_page:1,back_page:2,credential_status:'active',data_current:false}]}]};
const response=data=>({data:{data}});
const mount=()=>render(<MemoryRouter><Routes><Route path="/" element={<CardPrintHistoryPage/>}/><Route path="/participants" element={<p>Selección lista para revisar</p>}/></Routes></MemoryRouter>);
describe('card print batch history',()=>{
 beforeEach(()=>{vi.clearAllMocks();api.get.mockImplementation(url=>Promise.resolve(response(url.endsWith(id)?detail:{items:[job],total:1})));});
 it('shows the preserved PDF name and pages after a correction and expiration',async()=>{
  mount();fireEvent.click(await screen.findByRole('button',{name:'Ver personas y páginas del lote'}));
  await screen.findByText('PDF v1 · 2 páginas');
  expect(screen.getByText('Jesica')).toBeInTheDocument();expect(screen.getByText('Nombre actual: Andrés')).toBeInTheDocument();
  expect(screen.getByRole('cell',{name:'1'})).toBeInTheDocument();expect(screen.getByRole('cell',{name:'2'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Descargar PDF actual del lote'})).toBeDisabled();
  expect(screen.getByRole('link',{name:'Abrir el lote existente'})).toHaveAttribute('href','/participants?printJobId='+id);
 });
 it('hands off only selected people without issuing a credential',async()=>{
  mount();fireEvent.click(await screen.findByRole('button',{name:'Ver personas y páginas del lote'}));
  fireEvent.click(await screen.findByRole('checkbox',{name:'Andrés'}));
  fireEvent.click(screen.getByRole('button',{name:'Continuar con 1 personas seleccionadas'}));
  await screen.findByText('Selección lista para revisar');expect(api.post).not.toHaveBeenCalled();
 });
 it('does not invent page positions for older unindexed PDFs',async()=>{
  api.get.mockImplementation(url=>Promise.resolve(response(url.endsWith(id)?{...detail,job:{...job,document_count:0},documents:[]}:{items:[job],total:1})));
  mount();fireEvent.click(await screen.findByRole('button',{name:'Ver personas y páginas del lote'}));
  expect(await screen.findByText(/Este lote no tiene un índice de páginas conservado/)).toBeInTheDocument();
  expect(screen.queryByRole('columnheader',{name:'Frente'})).not.toBeInTheDocument();
 });
 it('removes old search results after a failed refresh',async()=>{
  api.get.mockResolvedValueOnce(response({items:[job],total:1})).mockRejectedValue(new Error('offline'));
  mount();await screen.findByRole('button',{name:'Ver personas y páginas del lote'});
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Actualizar historial'})));
  await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'Ver personas y páginas del lote'})).not.toBeInTheDocument();
 });
 it('validates a bounded explicit selection and PDF filenames by generated sequence',()=>{
  expect(parsePrintSelection(person)).toEqual([person]);expect(parsePrintSelection(person+','+person)).toEqual([]);
  expect(parsePrintSelection('bad')).toEqual([]);expect(printPdfFilename(id,{'x-card-print-document-sequence':'2'})).toContain('-v2.pdf');
  expect(printPdfFilename(id,undefined)).toBe('identifikte-cards-'+id+'.pdf');
 });
});
