import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import PublicEventLinkPanel from './PublicEventLinkPanel';

function CurrentPath() {
  const location = useLocation();
  return <output data-testid="current-path">{location.pathname}</output>;
}

describe('PublicEventLinkPanel', () => {
  it('shows the canonical public URL after creation and offers explicit form setup', () => {
    render(<MemoryRouter initialEntries={['/event/event-1']}>
      <Routes>
        <Route path="/event/:eventId" element={<><PublicEventLinkPanel slug="la-lujaneta" status="active" registrationMode="custom" eventId="event-1" created /><CurrentPath /></>} />
        <Route path="/event/:eventId/public-page" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>);

    expect(screen.getByRole('heading', { name: '¡Evento creado! Compartí tu evento' })).toBeTruthy();
    expect(screen.getByText(`${window.location.origin}/public/event/la-lujaneta`)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir página pública/ }).href).toBe(`${window.location.origin}/public/event/la-lujaneta`);
    expect(screen.getByTestId('current-path').textContent).toBe('/event/event-1');

    fireEvent.click(screen.getByRole('button', { name: 'Configurar formulario' }));
    expect(screen.getByTestId('current-path').textContent).toBe('/event/event-1/public-page');
  });

  it.each(['quick', 'basic'])('shows a shareable public URL for %s registration without form setup', (registrationMode) => {
    render(<MemoryRouter initialEntries={['/event/event-1']}>
      <Routes>
        <Route path="/event/:eventId" element={<><PublicEventLinkPanel slug="la-lujaneta" status="active" registrationMode={registrationMode} eventId="event-1" created /><CurrentPath /></>} />
      </Routes>
    </MemoryRouter>);

    expect(screen.getByRole('heading', { name: '¡Evento creado! Compartí tu evento' })).toBeTruthy();
    expect(screen.getByText(`${window.location.origin}/public/event/la-lujaneta`)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir página pública/ }).href).toBe(`${window.location.origin}/public/event/la-lujaneta`);
    expect(screen.queryByRole('button', { name: 'Configurar formulario' })).toBeNull();
    expect(screen.getByTestId('current-path').textContent).toBe('/event/event-1');
  });

  it('keeps draft links from appearing shareable or opening a public 404', () => {
    render(<MemoryRouter><PublicEventLinkPanel slug="privado" status="draft" /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Copiar enlace' }).hasAttribute('disabled')).toBe(true);
    expect(document.querySelector('section[aria-label="Enlace público del evento"] a').hasAttribute('href')).toBe(false);
    expect(screen.getByText(/no estarán disponibles hasta que se publique/i)).toBeTruthy();
  });
});
