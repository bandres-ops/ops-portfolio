import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FilterDrawer } from './FilterDrawer';

describe('FilterDrawer responsive dialog', () => {
  it('keeps the actions available, traps keyboard focus, and closes with Escape', async () => {
    vi.stubGlobal('requestAnimationFrame', (callback) => { callback(); return 1; });
    const onClose = vi.fn();
    const { unmount } = render(
      <>
        <button type="button">Abrir filtros</button>
        <FilterDrawer isOpen onClose={onClose} onApply={vi.fn()} onClear={vi.fn()}>
          <label>Evento<input aria-label="Evento" /></label>
        </FilterDrawer>
      </>
    );

    const dialog = screen.getByRole('dialog', { name: 'Filtros' });
    const close = screen.getByRole('button', { name: 'Cerrar' });
    const apply = screen.getByRole('button', { name: 'Aplicar filtros' });
    expect(dialog).toHaveClass('h-dvh', 'overflow-hidden');
    expect(apply.parentElement).toHaveClass('shrink-0');
    expect(close).toHaveFocus();

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(apply).toHaveFocus();
    fireEvent.keyDown(apply, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    await waitFor(() => expect(document.body.style.overflow).not.toBe('hidden'));
    vi.unstubAllGlobals();
  });
});
