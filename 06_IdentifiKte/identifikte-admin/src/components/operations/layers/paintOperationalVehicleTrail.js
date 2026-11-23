import L from 'leaflet';
export function paintOperationalVehicleTrail({ visibleLayers, vehicleTrail, routeLayer }) {
  if (visibleLayers.routes && vehicleTrail.length > 1) {
    const trailPath = vehicleTrail.map((point) => [point.lat, point.lng]);
    L.polyline(trailPath, {
      color: '#111827',
      weight: 7,
      opacity: 0.42,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(routeLayer);
    L.polyline(trailPath, {
      color: '#F97316',
      weight: 4,
      opacity: 0.95,
      dashArray: '2 7',
      lineCap: 'round',
      lineJoin: 'round',
    })
      .addTo(routeLayer)
      .bindTooltip('Recorrido real del vehículo', { sticky: true });
  }
}
