import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { DropdownItem, DropdownMenu } from './DropdownMenu';

const renderMenu = (onSelect = vi.fn()) => render(
  <DropdownMenu trigger={<Button aria-label="Más acciones">Acciones</Button>}>
    <DropdownItem onClick={onSelect}>Importar participantes</DropdownItem>
    <DropdownItem onClick={onSelect}>Exportar participantes</DropdownItem>
  </DropdownMenu>,
);

describe('DropdownMenu keyboard and accessible behavior', () => {
  it('exposes menu state and item names, moves with arrows, and restores focus on Escape', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Más acciones' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const menu = await screen.findByRole('menu');
    const importItem = screen.getByRole('menuitem', { name: 'Importar participantes' });
    const exportItem = screen.getByRole('menuitem', { name: 'Exportar participantes' });
    await waitFor(() => expect(importItem).toHaveFocus());
    fireEvent.keyDown(importItem, { key: 'ArrowDown' });
    expect(exportItem).toHaveFocus();
    fireEvent.keyDown(exportItem, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(menu).toHaveAttribute('aria-orientation', 'vertical');
  });

  it('closes after selecting an action and keeps the action available', () => {
    const onSelect = vi.fn();
    renderMenu(onSelect);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Exportar participantes' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
