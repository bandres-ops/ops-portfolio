import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GuideModal } from './GuideModal';

function OpenGuide() {
  const [isOpen, setIsOpen] = useState(true);
  return <MemoryRouter><button type="button" onClick={() => setIsOpen(true)}>Abrir guía</button><GuideModal isOpen={isOpen} onClose={() => setIsOpen(false)} /></MemoryRouter>;
}

describe('GuideModal', () => {
  it('closes from its visible X and restores the previous scroll state', () => {
    document.body.style.overflow = 'auto';
    render(<OpenGuide />);

    expect(screen.getByRole('dialog', { name: 'Guía para organizar tu evento' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar guía para organizar tu evento' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('closes with Escape without leaving the guide open', () => {
    render(<OpenGuide />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
