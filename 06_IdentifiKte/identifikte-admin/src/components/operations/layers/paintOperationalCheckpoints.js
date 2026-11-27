import { getStaffInsideCheckpoint as getStaffInsideCheckpointData } from '../../../utils/mapUtils';
import L from 'leaflet';
import { buildCheckpointPopupHtml } from '../../../utils/mapUtils';
export function paintOperationalCheckpoints({
  visibleLayers,
  checkpoints,
  mappedStaff,
  selectedCheckpointId,
  checkpointLayer,
  setSelectedCheckpointId,
}) {
  if (visibleLayers.checkpoints)
    checkpoints.forEach((c) => {
      const activityCount = getStaffInsideCheckpointData(mappedStaff, c).length;
      const selected = selectedCheckpointId === c.id;
      const active = activityCount > 0;
      const color = active ? '#00E887' : '#7C8787';

      L.circle([c.lat, c.lng], {
        color,
        fillColor: color,
        fillOpacity: selected ? 0.24 : 0.12,
        weight: selected ? 3 : 2,
        dashArray: selected ? undefined : '5 5',
        radius: c.radius || 50,
      })
        .addTo(checkpointLayer)
        .bindPopup(buildCheckpointPopupHtml(c), { closeButton: false });

      L.marker([c.lat, c.lng], {
        icon: L.divIcon({
          className: `checkpoint-marker ${active ? 'is-active' : 'is-idle'} ${selected ? 'is-selected' : ''}`,
          html: `<div class="checkpoint-marker__halo" style="--checkpoint-color:${color}"><span class="checkpoint-marker__dot"></span></div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
      })
        .addTo(checkpointLayer)
        .on('click', () => setSelectedCheckpointId(c.id))
        .bindTooltip(c.name, { direction: 'top', offset: [0, -16] });
    });
}
