import { fireEvent, render, screen, within } from '@testing-library/react';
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
    fireEvent.click(within(menu).getByRole('button', { name: 'Exportar participantes' }));
    expect(fileClick).toHaveBeenCalledOnce();
    expect(onExport).toHaveBeenCalledOnce();
  });

  it('respects permissions and provides no secondary actions when none are available', () => {
    render(<RegistrationHeaderActions canCreateManualRegistration={false} canUpdateRegistrations={false} canReadRegistrations={false} />);
    expect(screen.queryByRole('button', { name: 'Registrar asistente' })).not.toBeInTheDocument();
    expect(screen.queryByText('Más acciones')).not.toBeInTheDocument();
  });
});
