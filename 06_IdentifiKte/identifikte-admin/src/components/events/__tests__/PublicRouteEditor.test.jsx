import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PublicRouteEditor from '../PublicRouteEditor';

vi.mock('leaflet', () => {
  const makeLayer = () => ({ addTo: () => makeLayer(), bindPopup: () => makeLayer() });
  return {
    default: {
      map: () => ({ setView: vi.fn(), remove: vi.fn(), fitBounds: vi.fn(), eachLayer: vi.fn() }),
      tileLayer: () => makeLayer(), layerGroup: () => ({ addTo: () => ({ clearLayers: vi.fn() }) }),
      polyline: () => makeLayer(), marker: () => makeLayer(), circleMarker: () => makeLayer(),
    },
  };
});

vi.mock('../../ui/MapSearch', () => ({
  MapSearch: ({ onSelectLocation }) => <button type="button" onClick={() => onSelectLocation(-34.6, -58.4, 'Lugar elegido')}>Seleccionar lugar</button>,
}));

describe('PublicRouteEditor', () => {
  it('loads a previously saved route and keeps its waypoint order for recalculation', () => {
    const onCalculate = vi.fn().mockResolvedValue({ distanceMeters: 1200, durationSeconds: 600 });
    render(<PublicRouteEditor route={{
      origin: 'Salida', destination: 'Llegada', waypoints: [
        { name: 'Salida', lat: -34.7, lng: -58.5 },
        { name: 'Parada existente', lat: -34.65, lng: -58.45 },
        { name: 'Llegada', lat: -34.6, lng: -58.4 },
      ],
    }} onCalculate={onCalculate} />);

    expect(screen.getByText(/SALIDA · Salida/)).toBeTruthy();
    expect(screen.getByText('Parada existente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Calcular recorrido' }));
    expect(onCalculate).toHaveBeenCalledWith(expect.objectContaining({
      origin: 'Salida', destination: 'Llegada', waypoints: [expect.objectContaining({ name: 'Parada existente', address: 'Parada existente', lat: -34.65, lng: -58.45 })],
    }));
  });

  it('requires locations chosen from search and supports adding and removing stops', () => {
    render(<PublicRouteEditor route={null} onCalculate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Calcular recorrido' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Agregar parada' }));
    expect(screen.getByText('Parada 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar parada 1' }));
    expect(screen.getByText('No agregaste paradas intermedias.')).toBeTruthy();
  });
});
