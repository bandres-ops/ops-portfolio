import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapSearch } from '../MapSearch';

const place = {
  place_id: 42,
  display_name: 'Moro, Buenos Aires, Argentina',
  lat: '-34.6',
  lon: '-58.4',
};

describe('MapSearch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [place],
    }));
    vi.spyOn(HTMLInputElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 320,
      y: 40,
      top: 40,
      right: 620,
      bottom: 80,
      left: 320,
      width: 300,
      height: 40,
      toJSON: () => ({}),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('portals results outside a horizontally scrollable toolbar and selects a result', async () => {
    const onSelectLocation = vi.fn();
    const onInvalidateSelection = vi.fn();
    const { container } = render(
      <div data-testid="map-toolbar" className="overflow-x-auto">
        <MapSearch onSelectLocation={onSelectLocation} onInvalidateSelection={onInvalidateSelection} />
      </div>
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar dirección o ciudad en el mapa' }), {
      target: { value: 'Moro' },
    });

    await act(async () => new Promise((resolve) => setTimeout(resolve, 550)));
    const option = screen.getByText(place.display_name);
    const dropdown = option.closest('ul').parentElement;
    const toolbar = screen.getByTestId('map-toolbar');

    expect(container).toContainElement(toolbar);
    expect(toolbar).not.toContainElement(dropdown);
    expect(document.body).toContainElement(dropdown);
    expect(dropdown).toHaveClass('fixed', 'z-map-dropdown', 'overflow-y-auto');
    const dropdownStyle = getComputedStyle(dropdown);
    expect(Number.parseFloat(dropdownStyle.top)).toBeGreaterThan(80);
    expect(Math.abs(Number.parseFloat(dropdownStyle.left) - 320)).toBeLessThanOrEqual(8);
    expect(Number.parseFloat(dropdownStyle.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(dropdownStyle.maxHeight)).toBeLessThanOrEqual(240);
    expect(Number.parseFloat(dropdownStyle.maxHeight)).toBeLessThan(window.innerHeight);

    fireEvent.mouseDown(option);
    fireEvent.click(option);
    expect(onSelectLocation).toHaveBeenCalledWith(-34.6, -58.4, place.display_name);
    expect(screen.queryByText(place.display_name)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Buscar dirección o ciudad en el mapa' })).toHaveValue(place.display_name);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 550)));
    expect(screen.queryByText(place.display_name)).not.toBeInTheDocument();
  });

  it('invalidates a selected location when the query is edited or cleared', async () => {
    const onSelectLocation = vi.fn();
    const onInvalidateSelection = vi.fn();
    render(<MapSearch onSelectLocation={onSelectLocation} onInvalidateSelection={onInvalidateSelection} />);
    const input = screen.getByRole('textbox', { name: 'Buscar dirección o ciudad en el mapa' });

    fireEvent.change(input, { target: { value: 'Moro' } });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 550)));
    fireEvent.click(screen.getByText(place.display_name));
    expect(onSelectLocation).toHaveBeenCalledWith(-34.6, -58.4, place.display_name);
    onInvalidateSelection.mockClear();

    fireEvent.change(input, { target: { value: 'Luján' } });
    expect(onInvalidateSelection).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button'));
    expect(onInvalidateSelection).toHaveBeenCalledTimes(2);
    expect(input).toHaveValue('');
  });
});
