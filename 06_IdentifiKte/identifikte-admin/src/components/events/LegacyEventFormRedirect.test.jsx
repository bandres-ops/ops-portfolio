import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LegacyEventFormRedirect from './LegacyEventFormRedirect';

function CurrentLocation() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

describe('LegacyEventFormRedirect', () => {
  it('keeps the event context and opens the unified registration tab', async () => {
    render(<MemoryRouter initialEntries={['/event/event-52/forms']}><Routes>
      <Route path="/event/:eventId/forms" element={<LegacyEventFormRedirect />} />
      <Route path="/event/:eventId/public-page" element={<CurrentLocation />} />
    </Routes></MemoryRouter>);

    expect(await screen.findByTestId('location')).toHaveTextContent('/event/event-52/public-page?tab=registration');
  });
});
