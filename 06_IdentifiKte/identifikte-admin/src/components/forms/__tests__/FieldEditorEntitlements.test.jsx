import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
});
