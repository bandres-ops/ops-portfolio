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
  it('uses the unified point list and keeps route-stop order for recalculation', () => {
    const onCalculate = vi.fn().mockResolvedValue({ distanceMeters: 1200, durationSeconds: 600 });
    render(<PublicRouteEditor route={null} points={[
      { id: 'start', name: 'Salida', address: 'Plaza A', type: 'departure', lat: -34.7, lng: -58.5, visible: true },
      { id: 'stop', name: 'Parada existente', address: 'Plaza B', type: 'route_stop', lat: -34.65, lng: -58.45, visible: true },
      { id: 'info', name: 'Punto informativo', address: 'Plaza C', type: 'information', lat: -34.63, lng: -58.43, visible: true },
      { id: 'end', name: 'Llegada', address: 'Plaza D', type: 'arrival', lat: -34.6, lng: -58.4, visible: true },
    ]} onCalculate={onCalculate} />);

    expect(screen.getByText(/lista de arriba elegí el tipo/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Calcular recorrido' }));
    expect(onCalculate).toHaveBeenCalledWith(expect.objectContaining({
      origin: 'Plaza A', destination: 'Plaza D', waypoints: [expect.objectContaining({ name: 'Parada existente', address: 'Plaza B', lat: -34.65, lng: -58.45 })],
    }));
  });

  it('requires one departure and one arrival from the unified point list', () => {
    render(<PublicRouteEditor route={null} points={[]} onCalculate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Calcular recorrido' }).disabled).toBe(true);
    expect(screen.getByText(/Agregá y completá un punto de tipo Salida/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar parada' })).not.toBeInTheDocument();
  });
});
