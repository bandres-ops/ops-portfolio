import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import RegistrationField from '../RegistrationField';

describe('RegistrationField entitlements', () => {
  it('does not render a functional file input when uploads are locked', () => {
    render(<RegistrationField field={{ id: 'proof', key: 'proof', type: 'file', label: 'Comprobante' }} value={null} onChange={vi.fn()} featureLocked />);
    expect(screen.getByText('Adjuntos no disponibles')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Haz clic/)).not.toBeInTheDocument();
  });
});
