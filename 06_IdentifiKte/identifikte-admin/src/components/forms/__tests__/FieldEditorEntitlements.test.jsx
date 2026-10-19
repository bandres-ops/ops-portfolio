import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FieldEditorModal from '../FieldEditorModal';

const field = { id: 'field-1', key: 'document', label: 'Documento', type: 'text', logic: null, richText: null };

describe('FieldEditorModal entitlements', () => {
  it('does not allow configuring file uploads or conditional logic when locked', () => {
    render(<MemoryRouter><FieldEditorModal field={field} allInputFields={[]} onClose={vi.fn()} onSave={vi.fn()} fileUploadsAllowed={false} advancedFormsAllowed={false} /></MemoryRouter>);
    expect(screen.getByRole('option', { name: /Subir archivo.*PRO/ })).toBeDisabled();
    expect(screen.getByText('Campos de archivo')).toBeInTheDocument();
    expect(screen.getByText('Lógica condicional')).toBeInTheDocument();
  });

  it('offers a keyboard-accessible removal action for removable fields', () => {
    const onDelete = vi.fn();
    render(<MemoryRouter><FieldEditorModal field={field} allInputFields={[]} onClose={vi.fn()} onSave={vi.fn()} onDelete={onDelete} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Eliminar campo/ }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('explains why identity and account access fields cannot be removed', () => {
    render(<MemoryRouter><FieldEditorModal field={{ ...field, key: 'email', system: true }} allInputFields={[]} onClose={vi.fn()} onSave={vi.fn()} onDelete={vi.fn()} canDelete={false} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: /Eliminar campo/ })).not.toBeInTheDocument();
    expect(screen.getByText(/necesario para identificar la inscripción/i)).toBeInTheDocument();
  });
});
