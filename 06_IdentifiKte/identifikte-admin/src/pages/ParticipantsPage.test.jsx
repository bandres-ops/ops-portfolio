import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ParticipantsPage from './ParticipantsPage';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'owner', organizationId: 'org-1', organizationName: 'Organización' } }) }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));

describe('ParticipantsPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    api.get.mockReset().mockImplementation((url) => {
      if (url === '/api/organization/participants') return Promise.resolve({ data: { data: { participants: [{ id: 'profile-1', full_name: 'Ada Participante', email: 'ada@example.test', card_number: '000123', card_status: 'ISSUED' }], total: 1 } } });
      if (url === '/api/organization/participants/profile-1/print-readiness') return Promise.resolve({data:{data:{canPrint:true,participant:{id:'profile-1',full_name:'Ada Participante',document_number:'12345678',card_data:{_revision:'verified-revision'}}}}});
      if (url === '/api/organization/participants/profile-1') return Promise.resolve({ data: { data: {
        participant: { id: 'profile-1', full_name: 'Ada Participante', email: 'ada@example.test' },
        card: { card_number: '000123', operational_status: 'ISSUED' },
        activeCredential: { id: 'credential-1', credential_type: 'physical', status: 'active', issued_at: '2026-10-20T12:00:00Z' },
        credentials: [{ id: 'credential-1', credential_type: 'physical', status: 'active', issued_at: '2026-10-20T12:00:00Z' }],
        history: [{ id: 'history-1', action: 'ISSUED', occurred_at: '2026-10-20T12:00:00Z' }],
        events: [{ registration_id: 'registration-1', event_id: 'event-1', event_name: 'Caminata de prueba', ticket_type: 'General', payment_status: 'paid', checked_in: true, created_at: '2026-10-20T12:00:00Z' }],
      } } });
      if (url === '/api/organization/branding') return Promise.resolve({ data: { data: { branding: null } } });
      if (url === '/api/organization/card-templates/active') return Promise.resolve({ data: { data: null } });
      return Promise.resolve({ data: { data: {} } });
    });
  });

  it('reopens an explicitly requested history job without resuming another saved job or issuing credentials', async () => {
    const requested='00000000-0000-4000-8000-000000000010';
    sessionStorage.setItem('card-print-job-resume',JSON.stringify({organizationId:'org-1',jobId:'saved-other-job',profileIds:['profile-1']}));
    api.post.mockReset();
    const original=api.get.getMockImplementation();
    api.get.mockImplementation((url,...args)=>url.endsWith('/'+requested)?Promise.resolve({data:{data:{id:requested,status:'READY',items:[{status:'READY'}]}}}):original(url,...args));
    render(<MemoryRouter initialEntries={['/participants?printJobId='+requested]}><ParticipantsPage/></MemoryRouter>);
    await screen.findByRole('button',{name:'Descargar PDF'});
    expect(api.get.mock.calls.some(([url])=>url.includes('saved-other-job'))).toBe(false);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('analyzes only the affected people handed off by history, without preparing a new job automatically', async () => {
    const profile='00000000-0000-4000-8000-000000000020';
    const original=api.get.getMockImplementation();
    api.get.mockImplementation((url,...args)=>url==='/api/organization/card-templates'?Promise.resolve({data:{data:{templates:[{id:'template',name:'Publicada',status:'ACTIVE',active_version_id:'version',active_version_number:1}]}}}):original(url,...args));
    api.post.mockReset().mockResolvedValue({data:{data:{total:1,counts:{NEEDS_ISSUE:1}}}});
    render(<MemoryRouter initialEntries={['/participants?profileIds='+profile]}><ParticipantsPage/></MemoryRouter>);
    await screen.findByText('1/25 seleccionados');expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Generar carnets'}));
    await screen.findByRole('option',{name:/Publicada/});
    fireEvent.click(screen.getByRole('button',{name:'Analizar operaciones'}));
    await waitFor(()=>expect(api.post).toHaveBeenCalledWith('/api/organization/card-print-jobs/preflight',{profileIds:[profile],templateId:'template',templateVersionId:'version'}));
    expect(api.post.mock.calls.every(([url])=>url.endsWith('/preflight'))).toBe(true);
  });

  it('translates carnet states and connects the person to linked event, payment, and attendance', async () => {
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);

    expect(screen.getByRole('textbox', { name: 'Buscar participantes por nombre, correo o teléfono' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver participante Ada Participante' }));

    expect(await screen.findByText('Estado físico: Emitido')).toBeInTheDocument();
    expect(screen.getByText('Credencial: Activa')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Caminata de prueba' })).toHaveAttribute('href', '/event/event-1');
    expect(screen.getByText('Pago: Pagada')).toBeInTheDocument();
    expect(screen.getByText('Asistencia registrada')).toBeInTheDocument();
    expect(screen.queryByText('ISSUED')).toBeNull();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/organization/participants/profile-1'));
  });
  it('shows PDF download and physical printing as separate persisted states', async () => {
    const original = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) => url === '/api/organization/participants'
      ? Promise.resolve({ data: { data: { participants: [{ id: 'profile-1', full_name: 'Ada Participante', card_number: '000123', card_status: 'ISSUED', pdf_downloaded_at: '2026-11-16T12:00:00Z', physically_printed_at: null }], total: 1 } } })
      : original(url, ...args));
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    expect(await screen.findByText('PDF descargado')).toBeInTheDocument();
    expect(screen.getByText('Impresión sin confirmar')).toBeInTheDocument();
    expect(screen.queryByText('Carnet impreso')).toBeNull();
  });

  it('requires physical printing confirmation and refreshes the list after recording it', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    api.post.mockReset().mockResolvedValue({ data: { data: { recorded: true } } });
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver participante Ada Participante' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar carnet impreso' }));
    expect(api.post).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    const before = api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length;
    fireEvent.click(screen.getByRole('button', { name: 'Marcar carnet impreso' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/organization/participants/profile-1/card/printed', {}));
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length).toBeGreaterThan(before));
    confirm.mockRestore();
  });

  it('refreshes the list when a downloaded batch is completed', async () => {
    const original = api.get.getMockImplementation();
    api.get.mockImplementation((url, ...args) => {
      if (url === '/api/organization/card-templates') return Promise.resolve({ data: { data: { templates: [{ id: 'template', name: 'Publicada', status: 'ACTIVE', active_version_id: 'version', active_version_number: 1 }] } } });
      if (url.endsWith('/download')) return Promise.resolve({ data: new Blob(['pdf'], { type: 'application/pdf' }) });
      return original(url, ...args);
    });
    api.post.mockReset().mockImplementation(async (url) => ({ data: { data: url.endsWith('/preflight') ? { total: 1, counts: { NEEDS_ISSUE: 1 } } : { id: 'job', status: url.endsWith('/complete') ? 'COMPLETED' : url.endsWith('/prepare') ? 'READY' : 'DRAFT', items: [{ status: 'READY' }] } } }));
    URL.createObjectURL = vi.fn(() => 'blob:pdf'); URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar Ada Participante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generar carnets' }));
    await screen.findByRole('option', { name: 'Publicada · v1' });
    fireEvent.click(screen.getByRole('button', { name: 'Analizar operaciones' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y preparar' }));
    const download = await screen.findByRole('button', { name: 'Descargar PDF' });
    const beforeDownload = api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length;
    fireEvent.click(download);
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length).toBeGreaterThan(beforeDownload));
    const finish = await screen.findByRole('button', { name: 'Finalizar lote descargado' });
    await waitFor(() => expect(finish).toBeEnabled());
    const before = api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length;
    fireEvent.click(finish);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === '/api/organization/participants').length).toBeGreaterThan(before));
    click.mockRestore();
  });

  it('does not record physical printing when opening the print or save PDF dialog', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(screen.getByLabelText('Documento / DNI')).toHaveValue('12345678');
    });
    api.post.mockReset().mockResolvedValue({ data: { data: { card: { card_number: '000123' }, credential: { id: 'credential' }, qrPayload: 'sample-qr', participant: { fullName: 'Ada' } } } });
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver participante Ada Participante' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reemplazar / reemitir' }));
    const button = await screen.findByRole('button', { name: 'Imprimir / guardar PDF' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(api.get).toHaveBeenCalledWith('/api/organization/participants/profile-1/print-readiness');
    expect(api.post.mock.calls.some(([url]) => url.endsWith('/printed'))).toBe(false);
    print.mockRestore();
  });

  it('refuses to open printing when the identity check finds conflicting documents', async () => {
    const print=vi.spyOn(window,'print').mockImplementation(()=>{});
    const original=api.get.getMockImplementation();
    api.get.mockImplementation((url,...args)=>url.endsWith('/print-readiness')
      ?Promise.reject({response:{data:{error:{message:'DNI distintos en el perfil.'}}}}):original(url,...args));
    api.post.mockReset().mockResolvedValue({data:{data:{card:{card_number:'000123'},credential:{id:'credential'},qrPayload:'sample',participant:{fullName:'Ada'}}}});
    render(<MemoryRouter><ParticipantsPage/></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button',{name:'Ver participante Ada Participante'}));
    fireEvent.click(await screen.findByRole('button',{name:'Reemplazar / reemitir'}));
    const button=await screen.findByRole('button',{name:'Imprimir / guardar PDF'});
    await waitFor(()=>expect(button).toBeEnabled());fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('DNI distintos en el perfil.');
    expect(print).not.toHaveBeenCalled();print.mockRestore();
  });

  it('filters by the chosen event, resets pagination and clears the previous selection', async () => {
    const original = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) => url === '/api/organization/participant-events' ? Promise.resolve({ data: { data: { events: [{ id: 'event-1', name: 'Peregrinación' }] } } }) : original(url, config));
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar Ada Participante' }));
    expect(screen.getByText('1/25 seleccionados')).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Peregrinación' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrar por evento' }), { target: { value: 'event-1' } });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/organization/participants', { params: { search: '', page: 1, limit: 25, eventId: 'event-1' } }));
    expect(screen.getByText('0/25 seleccionados')).toBeInTheDocument();
    expect(screen.getByText(/Mostrando inscritos en este evento/)).toBeInTheDocument();
  });

  it('reopens the existing downloaded batch without issuing or replacing a credential', async () => {
    const original = api.get.getMockImplementation(); api.post.mockReset();
    api.get.mockImplementation(async (url, config) => {
      if (url === '/api/organization/card-print-jobs/job-existing') return { data: { data: { id: 'job-existing', status: 'READY', items: [{ status: 'READY' }] } } };
      const response = await original(url, config);
      if (url === '/api/organization/participants/profile-1') response.data.data.history = [{ id: 'download', action: 'PRINTED', occurred_at: '2026-11-16T12:00:00Z', metadata: { stage: 'PDF_DOWNLOADED', job_id: 'job-existing', credential_id: response.data.data.activeCredential.id } }];
      return response;
    });
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver participante Ada Participante' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a descargar PDF del lote' }));
    expect(await screen.findByRole('button', { name: 'Descargar PDF' })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

it('explains an open print job and resumes it instead of creating a duplicate', async () => {
    const original = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) => {
      if (url === '/api/organization/card-templates') return Promise.resolve({ data: { data: { templates: [{ id: 'template', name: 'Publicada', status: 'ACTIVE', active_version_id: 'version', active_version_number: 1 }] } } });
      if (url === '/api/organization/card-print-jobs/job-open') return Promise.resolve({ data: { data: { id: 'job-open', status: 'READY', items: [{ status: 'READY' }] } } });
      return original(url, config);
    });
    api.post.mockReset().mockResolvedValue({ data: { data: { total: 1, counts: { BLOCKED_INVALID: 1 }, participants: [{ profileId: 'profile-1', fullName: 'Ada Participante', operation: null, classification: 'BLOCKED_INVALID', openJobId: 'job-open' }] } } });
    render(<MemoryRouter><ParticipantsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar Ada Participante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generar carnets' }));
    await screen.findByRole('option', { name: 'Publicada · v1' });
    fireEvent.click(screen.getByRole('button', { name: 'Analizar operaciones' }));
    const resume = await screen.findByRole('button', { name: 'Abrir lote existente' });
    expect(screen.getByRole('button', { name: 'Confirmar y preparar' })).toBeDisabled();
    fireEvent.click(resume);
    expect(await screen.findByRole('button', { name: 'Descargar PDF' })).toBeInTheDocument();
    expect(api.post.mock.calls.every(([url]) => url.endsWith('/preflight'))).toBe(true);
  });

});
