import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RegistrationHeaderActions } from './RegistrationHeaderActions';

describe('RegistrationHeaderActions', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps registration primary and offers import and export from the narrow layout menu', () => {
    const fileClick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    const fileInputRef = { current: null };
    const onExport = vi.fn();
    render(<RegistrationHeaderActions
      canCreateManualRegistration
      canUpdateRegistrations
      canReadRegistrations
      fileInputRef={fileInputRef}
      handleImport={vi.fn()}
      handleExportParticipants={onExport}
      onRegister={vi.fn()}
      exportingKey=""
    />);

    expect(screen.getByRole('button', { name: 'Registrar asistente' })).toBeVisible();
    fireEvent.click(screen.getByText('Más acciones'));
    const menu = screen.getByText('Más acciones').closest('details');
    fireEvent.click(within(menu).getByRole('button', { name: 'Importar' }));
    expect(menu).not.toHaveAttribute('open');
    fireEvent.click(screen.getByText('Más acciones'));
    fireEvent.click(within(menu).getByRole('button', { name: 'Exportar participantes' }));
    expect(fileClick).toHaveBeenCalledOnce();
    expect(onExport).toHaveBeenCalledOnce();
  });

  it('closes the disclosure with Escape and returns focus to its trigger', async () => {
    render(<RegistrationHeaderActions canCreateManualRegistration={false} canUpdateRegistrations canReadRegistrations fileInputRef={{ current: null }} />);
    const summary = screen.getByText('Más acciones').closest('summary');
    fireEvent.click(summary);
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    const importAction = within(summary.closest('details')).getByRole('button', { name: 'Importar' });
    importAction.focus();
    fireEvent.keyDown(importAction, { key: 'Escape' });
    expect(summary.closest('details')).not.toHaveAttribute('open');
    await waitFor(() => expect(summary).toHaveFocus());
    expect(summary).toHaveAttribute('aria-expanded', 'false');
  });

  it('respects permissions and provides no secondary actions when none are available', () => {
    render(<RegistrationHeaderActions canCreateManualRegistration={false} canUpdateRegistrations={false} canReadRegistrations={false} />);
    expect(screen.queryByRole('button', { name: 'Registrar asistente' })).not.toBeInTheDocument();
    expect(screen.queryByText('Más acciones')).not.toBeInTheDocument();
  });
});
