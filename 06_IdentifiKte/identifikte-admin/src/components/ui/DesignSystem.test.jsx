import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './Badge';
import { Button } from './Button';
import { Input } from './Input';
import { PageHeader } from './PageHeader';
import { StatStrip } from './StatStrip';

describe('IdentifiKte design system primitives', () => {
  it('keeps primary and destructive actions distinct and keyboard-focusable', () => {
    render(<><Button>Guardar</Button><Button variant="destructive">Eliminar</Button></>);

    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveClass('bg-brand-primary', 'focus-visible:ring-2');
    expect(screen.getByRole('button', { name: 'Eliminar' })).toHaveClass('bg-danger-action');
  });

  it('uses readable semantic badges and sentence-case labels', () => {
    render(<><Badge variant="success">Aprobado</Badge><Badge variant="info">Informativo</Badge></>);

    expect(screen.getByText('Aprobado')).toHaveClass('rounded-full', 'text-xs', 'text-success');
    expect(screen.getByText('Informativo')).toHaveClass('text-info');
  });

  it('presents form labels in sentence case with a consistent control height', () => {
    render(<Input label="Nombre del evento" />);

    expect(screen.getByLabelText('Nombre del evento')).toHaveClass('min-h-11', 'rounded-lg');
  });

  it('keeps page hierarchy semantic and metric values tabular', () => {
    const { container } = render(<><PageHeader title="Eventos" subtitle="Gestioná tus eventos" /><StatStrip items={[{ label: 'Inscripciones', value: '1.250' }]} /></>);

    expect(container.querySelector('header')).toHaveTextContent('Eventos');
    expect(screen.getByText('1.250')).toHaveClass('financial-value');
    expect(container.querySelector('[data-compact="false"]')).toBeInTheDocument();
  });
});
