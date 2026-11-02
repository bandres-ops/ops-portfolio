import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicEventInfoContent } from './PublicEventInfoPage';

const minimalPage = (event = {}) => ({
  event: { name: 'Encuentro', organizationName: 'La Lujaneta', ...event },
  announcements: [], schedule: [], route: null, points: [], contacts: [],
});

describe('PublicEventInfoContent vertical spacing', () => {
  it('does not render an empty content band when the event has no optional sections', () => {
    const { container } = render(<PublicEventInfoContent page={minimalPage()} embedded />);
    expect(screen.getByRole('heading', { name: 'Encuentro' })).toBeInTheDocument();
    expect(container.querySelector('.max-w-3xl.space-y-5')).not.toBeInTheDocument();
  });

  it('keeps the cover hero and renders content spacing when an event has a cover and schedule', () => {
    const { container } = render(<PublicEventInfoContent page={{ ...minimalPage({ coverImage: 'https://images.example.test/cover.jpg' }), schedule: [{ label: 'Apertura', time: '09:00' }] }} embedded />);
    expect(container.querySelector('[style*="background-image"]')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Horarios importantes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Horarios importantes' }).closest('section')).toHaveClass('pt-6');
  });
});
