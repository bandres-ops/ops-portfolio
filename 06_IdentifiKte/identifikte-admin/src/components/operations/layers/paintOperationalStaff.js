import L from 'leaflet';
import { buildPopupHtml } from '../../../utils/mapUtils';
export function paintOperationalStaff({ visibleLayers, points, markerLayer, selectedStaffId, focusStaff }) {
  if (visibleLayers.staff)
    points.forEach((location) => {
      if (location.accuracy && location.accuracy <= 500) {
        L.circle([location.latitude, location.longitude], {
          radius: location.accuracy,
          color: location.is_online ? '#00E887' : '#929A9D',
          weight: 1,
          fillColor: location.is_online ? '#00E887' : '#929A9D',
          fillOpacity: 0.15,
        }).addTo(markerLayer);
      }

      const roleColor =
        location.role === 'coordinator' ? '#E55353' : location.role === 'lead' ? '#D99016' : '#00E887';
      const bgColor = location.is_online ? roleColor : '#303538';
      const opacityClass = location.is_online ? '' : 'opacity: 0.8; filter: grayscale(1);';
      const initials = (location.full_name || '??').substring(0, 2).toUpperCase();

      const selected = selectedStaffId === location.staff_id;
      const icon = L.divIcon({
        className: `staff-marker ${selected ? 'is-selected' : ''}`,
        html: `<div class="staff-marker__dot" style="background-color: ${bgColor}; ${opacityClass}">${initials}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([location.latitude, location.longitude], { icon });
      marker.bindPopup(buildPopupHtml(location), {
        closeButton: false,
        maxWidth: 260,
        className: 'rounded-xl overflow-hidden shadow-xl border-0 font-sans',
      });
      marker.on('click', () => focusStaff(location));
      markerLayer.addLayer(marker);
    });
}
