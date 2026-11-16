import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CardSettingsForm from './CardSettingsForm';
import ParticipantCardDataForm from './ParticipantCardDataForm';
import api from '../../services/api';
import cardData from '../../../../shared/cardData.cjs';
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), put: vi.fn(), patch: vi.fn() } }));
describe('card data forms', () => {
  beforeEach(() => { vi.clearAllMocks(); api.get.mockResolvedValue({ data: { data: structuredClone(cardData.defaultCardSettings) } }); });
  it('saves institutional contact details, default role and useful phones independently', async () => {
    const saved = vi.fn(); api.put.mockImplementation(async (_url, data) => ({ data: { data } }));
    render(<CardSettingsForm onSaved={saved} />);
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText('Mail de la organización'), { target: { value: 'org@example.test' } });
    fireEvent.change(screen.getByLabelText('Rol predeterminado del carnet'), { target: { value: 'VOLUNTARIO' } });
    fireEvent.click(screen.getByLabelText('Mostrar DNI en el carnet'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos institucionales' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/organization/card-settings', expect.objectContaining({ contact_email: 'org@example.test', default_role: 'VOLUNTARIO', show_document: false })));
    expect(await screen.findByRole('status')).toHaveTextContent('guardada');
  });
  it('sends only corrected personal fields and never sends a QR or overwrites unchanged form data', async () => {
    api.patch.mockResolvedValue({ data: { data: { updated: true } } }); const saved = vi.fn();
    render(<ParticipantCardDataForm participant={{ id: 'profile', full_name: 'Ada', document_number: '123', emergency_contact_name: 'Ana' }} onSaved={saved} />);
    fireEvent.change(screen.getByLabelText('Documento / DNI'), { target: { value: '456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos del carnet' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/organization/participants/profile/card-data', { document_number: '456' }));
    expect(saved).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText('QR')).toBeNull();
  });
});
