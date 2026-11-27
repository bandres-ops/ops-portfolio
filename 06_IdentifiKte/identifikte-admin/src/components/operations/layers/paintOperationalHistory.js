import L from 'leaflet';
export function paintOperationalHistory({ visibleLayers, historyEnabled, routeGroups, routeLayer }) {
  if (visibleLayers.routes && historyEnabled) {
    routeGroups.forEach((group) => {
      const routeColor = group.latest?.is_online ? '#00E887' : '#6B8CFF';
      const routePath = group.points.map((point) => [point.latitude, point.longitude]);

      if (routePath.length > 1) {
        L.polyline(routePath, { color: '#07110D', weight: 7, opacity: 0.45 }).addTo(routeLayer);
        L.polyline(routePath, {
          color: routeColor,
          weight: 4,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(routeLayer);
      }
      if (routePath.length > 0) {
        L.circleMarker(routePath[0], {
          radius: 5,
          color: '#07110D',
          fillColor: '#6B8CFF',
          fillOpacity: 1,
          weight: 2,
        })
          .addTo(routeLayer)
          .bindTooltip('Inicio', { direction: 'top' });
        L.circleMarker(routePath[routePath.length - 1], {
          radius: 7,
          color: '#07110D',
          fillColor: routeColor,
          fillOpacity: 1,
          weight: 2,
        })
          .addTo(routeLayer)
          .bindTooltip('Última ubicación', { direction: 'top' });
      }
      group.points.forEach((point, index) => {
        L.circleMarker([point.latitude, point.longitude], {
          radius: index === group.points.length - 1 ? 5 : 3,
          color: routeColor,
          weight: 1,
          fillColor: routeColor,
          fillOpacity: index === group.points.length - 1 ? 0.95 : 0.45,
        }).addTo(routeLayer);
      });
    });
  }
}
