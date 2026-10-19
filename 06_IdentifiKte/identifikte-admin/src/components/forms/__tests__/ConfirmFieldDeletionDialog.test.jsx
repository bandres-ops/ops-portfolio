import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ConfirmFieldDeletionDialog from '../ConfirmFieldDeletionDialog';

describe('ConfirmFieldDeletionDialog', () => {
  it('shows the custom field warning and cancellation leaves the caller in control', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmFieldDeletionDialog field={{ system: false }} onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('¿Eliminar este campo?');
    expect(screen.getByText(/respuestas de participantes existentes se conservarán/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('shows the system field warning and confirms removal on activation', () => {
    const onConfirm = vi.fn();
    render(<ConfirmFieldDeletionDialog field={{ system: true }} onCancel={vi.fn()} onConfirm={onConfirm} />);
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('¿Quitar este campo del formulario?');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar campo' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('cancels the system-field removal without confirming', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmFieldDeletionDialog field={{ system: true }} onCancel={onCancel} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
