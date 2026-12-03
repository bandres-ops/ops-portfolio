import {act,fireEvent,render,screen,within,waitFor} from '@testing-library/react';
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
  mount();fireEvent.click(await screen.findByRole('button',{name:/Ver detalle de Lote/}));
  fireEvent.click(await screen.findByRole('tab',{name:'PDF y páginas'}));
  await screen.findByText('PDF v1 · 2 páginas');
  expect(screen.getByText('Jesica')).toBeInTheDocument();expect(screen.getByText('Nombre actual: Andrés')).toBeInTheDocument();
  const pdf=screen.getByRole('tabpanel');expect(within(pdf).getByRole('cell',{name:'1'})).toBeInTheDocument();expect(within(pdf).getByRole('cell',{name:'2'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Descargar PDF actual del lote'})).toBeDisabled();
  expect(screen.getByRole('link',{name:'Abrir el lote existente'})).toHaveAttribute('href','/participants?printJobId='+id);
 });
 it('hands off only selected people without issuing a credential',async()=>{
  mount();fireEvent.click(await screen.findByRole('button',{name:/Ver detalle de Lote/}));
  fireEvent.click(await screen.findByRole('checkbox',{name:'Andrés'}));
  fireEvent.click(screen.getByRole('button',{name:'Continuar con 1 personas seleccionadas'}));
  await screen.findByText('Selección lista para revisar');expect(api.post).not.toHaveBeenCalled();
 });
 it('does not invent page positions for older unindexed PDFs',async()=>{
  api.get.mockImplementation(url=>Promise.resolve(response(url.endsWith(id)?{...detail,job:{...job,document_count:0},documents:[]}:{items:[job],total:1})));
  mount();fireEvent.click(await screen.findByRole('button',{name:/Ver detalle de Lote/}));
  fireEvent.click(await screen.findByRole('tab',{name:'PDF y páginas'}));
  expect(await screen.findByText(/Este lote no tiene un índice de páginas conservado/)).toBeInTheDocument();
  expect(screen.queryByRole('columnheader',{name:'Frente'})).not.toBeInTheDocument();
 });
 it('removes old search results after a failed refresh',async()=>{
  api.get.mockResolvedValueOnce(response({items:[job],total:1})).mockRejectedValue(new Error('offline'));
  mount();await screen.findByRole('button',{name:/Ver detalle de Lote/});
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Actualizar'})));
  await screen.findByRole('alert');expect(screen.queryByRole('button',{name:/Ver detalle de Lote/})).not.toBeInTheDocument();
 });
 it('validates a bounded explicit selection and PDF filenames by generated sequence',()=>{
  expect(parsePrintSelection(person)).toEqual([person]);expect(parsePrintSelection(person+','+person)).toEqual([]);
  expect(parsePrintSelection('bad')).toEqual([]);expect(printPdfFilename(id,{'x-card-print-document-sequence':'2'})).toContain('-v2.pdf');
  expect(printPdfFilename(id,undefined)).toBe('identifikte-cards-'+id+'.pdf');
 });
 it('opens a focused drawer, filters people without losing selection and closes with Escape',async()=>{
  mount();const opener=await screen.findByRole('button',{name:/Ver detalle de Lote/});opener.focus();fireEvent.click(opener);
  const checkbox=await screen.findByRole('checkbox',{name:'Andrés'});fireEvent.click(checkbox);
  fireEvent.change(screen.getByRole('textbox',{name:'Buscar en este lote'}),{target:{value:'nadie'}});
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Continuar con 1 personas seleccionadas'})).toBeEnabled();
  fireEvent.change(screen.getByRole('textbox',{name:'Buscar en este lote'}),{target:{value:''}});
  expect(screen.getByRole('checkbox',{name:'Andrés'})).toBeChecked();
  expect(screen.getByRole('dialog',{name:'Detalle del lote'})).toBeInTheDocument();
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(opener).toHaveFocus();
  expect(api.post).not.toHaveBeenCalled();
 });
 it('keeps PDF details out of the main list and never invents an ordinal batch number',async()=>{
  mount();await screen.findByRole('button',{name:/Ver detalle de Lote/});
  expect(screen.getByText('Lote · 00000000')).toBeInTheDocument();
  expect(screen.queryByText(id)).not.toBeInTheDocument();
  expect(screen.getByText('El vencimiento del PDF no afecta la validez del carnet.')).toBeInTheDocument();
  expect(screen.getByRole('columnheader',{name:'Personas'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Ver detalle de Lote/}));
  await screen.findByRole('checkbox',{name:'Andrés'});
  expect(screen.queryByText('PDF v1 · 2 páginas')).not.toBeInTheDocument();
 });
 it('supports keyboard tabs and keeps a hidden selection when switching sections',async()=>{
  mount();fireEvent.click(await screen.findByRole('button',{name:/Ver detalle de Lote/}));
  fireEvent.click(await screen.findByRole('checkbox',{name:'Andrés'}));
  const people=screen.getByRole('tab',{name:'Personas'});people.focus();fireEvent.keyDown(people,{key:'ArrowRight'});
  expect(screen.getByRole('tab',{name:'PDF y páginas'})).toHaveFocus();
  expect(screen.getByText('PDF v1 · 2 páginas')).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('tab',{name:'PDF y páginas'}),{key:'Home'});
  expect(screen.getByRole('checkbox',{name:'Andrés'})).toBeChecked();
  expect(screen.getByRole('tab',{name:'Personas'})).toHaveAttribute('aria-selected','true');
 });
 it('downloads the current indexed PDF and refreshes without issuing a credential',async()=>{
  const create=vi.fn(()=> 'blob:test-pdf'),revoke=vi.fn();
  const RealURL=globalThis.URL;
  vi.stubGlobal('URL',class extends RealURL {static createObjectURL=create;static revokeObjectURL=revoke;});
  let filename;
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(){filename=this.download;});
  api.get.mockImplementation(url=>Promise.resolve(url.endsWith('/download')?{data:new Blob(['pdf']),headers:{'x-card-print-document-sequence':'2'}}:response(url.endsWith(id)?{...detail,job:{...job,effective_status:'READY',material_available:true}}:{items:[job],total:1})));
  try{
   mount();fireEvent.click(await screen.findByRole('button',{name:/Ver detalle de Lote/}));
   fireEvent.click(await screen.findByRole('checkbox',{name:'Andrés'}));
   fireEvent.click(screen.getByRole('button',{name:'Descargar PDF actual del lote'}));
   await waitFor(()=>expect(filename).toBe('identifikte-cards-'+id+'-v2.pdf'));
   await waitFor(()=>expect(screen.getByRole('button',{name:'Descargar PDF actual del lote'})).toBeEnabled());
   expect(screen.getByRole('checkbox',{name:'Andrés'})).toBeChecked();
   expect(revoke).toHaveBeenCalledWith('blob:test-pdf');expect(api.post).not.toHaveBeenCalled();
  }finally{click.mockRestore();vi.unstubAllGlobals();}
 });
});
