import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CommissionPaymentsPage from './CommissionPaymentsPage';
import api from '../services/api';
vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => null }));
describe('commission organization selector', () => {
  it('uses the actual paginated organizations contract and permits searching beyond the first page', async () => {
    api.get.mockImplementation(async (_url, { params }) => ({ data: { data: {
      organizations: [{ id: `org-${params.page}`, name: `Organización página ${params.page}` }],
      pagination: { total: params.search ? 1 : 30, page: params.page },
    } } }));
    render(<MemoryRouter><CommissionPaymentsPage /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Organización página 1' });
    expect(screen.getByRole('button', { name: 'Siguiente' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByRole('button', { name: 'Organización página 2' });
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Buscar organización'), { target: { value: 'Lujaneta' } });
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/api/superadmin/organizations',
      expect.objectContaining({ params: { search: 'Lujaneta', page: 1, limit: 25 } })));
  });
});
