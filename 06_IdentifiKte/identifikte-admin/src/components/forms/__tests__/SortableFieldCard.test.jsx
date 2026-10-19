import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import SortableFieldCard from '../SortableFieldCard';

const renderCard = (field, onDelete, canDelete = true) => render(
  <DndContext>
    <SortableContext items={[field.id]} strategy={verticalListSortingStrategy}>
      <SortableFieldCard field={field} index={0} onEdit={vi.fn()} onDelete={onDelete} canDelete={canDelete} />
    </SortableContext>
  </DndContext>,
);

describe('SortableFieldCard field removal', () => {
  it('offers the trash action directly on a removable card', () => {
    const onDelete = vi.fn();
    renderCard({ id: 'custom-1', key: 'shirt', label: 'Talle de remera', type: 'text' }, onDelete);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar campo Talle de remera' }));
    expect(onDelete).toHaveBeenCalledWith(0);
  });

  it('keeps the trash action visible for a protected card so the caller can explain the restriction', () => {
    const onDelete = vi.fn();
    renderCard({ id: 'phone', key: 'phone', label: 'Teléfono', type: 'text', system: true }, onDelete, false);
    const button = screen.getByRole('button', { name: 'Eliminar campo Teléfono' });
    expect(button.title).toContain('No se puede eliminar');
    fireEvent.click(button);
    expect(onDelete).toHaveBeenCalledWith(0);
  });
});
