import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SidebarNavigationGroup from './SidebarNavigationGroup';
import { buildOrganizationNavigation } from './navigation';

const item = buildOrganizationNavigation().find(({ type }) => type === 'group');
const setup = (isCollapsed = false) => render(<MemoryRouter initialEntries={['/participants']}><SidebarNavigationGroup item={item} isCollapsed={isCollapsed} /></MemoryRouter>);

describe('Identity navigation disclosure', () => {
  it('opens outside the scroll container, highlights the destination and restores focus on Escape', () => {
    const { container } = setup();
    const trigger = screen.getByRole('button', { name: 'Identidad' });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    fireEvent.click(trigger);
    const panel = screen.getByRole('navigation', { name: 'Opciones de Identidad' });
    expect(container.contains(panel)).toBe(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Participantes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Participantes' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps all destinations available when collapsed and closes after navigation', () => {
    setup(true);
    fireEvent.click(screen.getByRole('button', { name: 'Identidad' }));
    expect(screen.getAllByRole('link')).toHaveLength(4);
    const history = screen.getByRole('link', { name: 'Carnets y lotes' });
    expect(history).toHaveAttribute('href', '/card-print-history');
    fireEvent.click(history);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('dismisses on outside interaction and stays within a mobile viewport', () => {
    const previousWidth = window.innerWidth;
    window.innerWidth = 360;
    setup();
    const trigger = screen.getByRole('button', { name: 'Identidad' });
    fireEvent.click(trigger);
    const panel = screen.getByRole('navigation');
    expect(parseFloat(panel.style.left) + parseFloat(panel.style.width)).toBeLessThanOrEqual(348);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    window.innerWidth = previousWidth;
  });
});
