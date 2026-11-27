import L from 'leaflet';
export function paintOperationalRoutes({
  visibleLayers,
  routes,
  selectedRouteId,
  routeLayer,
  onRouteSelect,
}) {
  if (visibleLayers.routes)
    routes
      .filter((route) => route.geometry?.type === 'LineString' && route.geometry.coordinates?.length > 1)
      .forEach((route) => {
        const selected = route.id === selectedRouteId;
        const palette = ['#6B8CFF', '#00B8A9', '#D99016', '#A56BFF', '#E55353'];
        const color =
          palette[
            Math.abs(
              String(route.id)
                .split('')
                .reduce((sum, char) => sum + char.charCodeAt(0), 0)
            ) % palette.length
          ];
        const path = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        const line = L.polyline(path, {
          color,
          weight: selected ? 7 : 4,
          opacity: selected ? 1 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(routeLayer);
        line.bindTooltip(`${route.name} · ${route.status}`, { sticky: true });
        line.on('click', () => onRouteSelect?.(route));
      });
}
