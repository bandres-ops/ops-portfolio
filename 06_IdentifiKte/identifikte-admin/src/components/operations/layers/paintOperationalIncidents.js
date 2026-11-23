import L from 'leaflet';
import { escapeHtml } from '../../../utils/mapUtils';
export function paintOperationalIncidents({ visibleLayers, incidents, onIncidentSelect, incidentLayer }) {
  if (visibleLayers.incidents)
    incidents
      .filter((incident) => incident.status === 'OPEN' || incident.status === 'IN_PROGRESS')
      .filter((incident) => incident.latitude != null && incident.longitude != null)
      .forEach((incident) => {
        const severityColor =
          incident.severity === 'CRITICAL' ? '#E55353' : incident.severity === 'HIGH' ? '#D99016' : '#6B8CFF';
        const marker = L.marker([Number(incident.latitude), Number(incident.longitude)], {
          icon: L.divIcon({
            className: 'incident-marker',
            html: `<div style="width:32px;height:32px;border-radius:10px 10px 10px 3px;transform:rotate(-45deg);background:${severityColor};border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center"><span style="color:white;font-weight:900;font-size:14px;transform:rotate(45deg)">!</span></div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 30],
          }),
        });
        marker.bindPopup(
          `<div style="min-width:190px"><strong>${escapeHtml(
            incident.title
          )}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(
            incident.type || 'OTHER'
          )} · ${escapeHtml(
            incident.severity || 'MEDIUM'
          )}</div><div style="font-size:12px;margin-top:4px">${escapeHtml(
            incident.status || 'OPEN'
          )}</div></div>`,
          { closeButton: false }
        );
        marker.on('click', () => onIncidentSelect?.(incident));
        incidentLayer.addLayer(marker);
      });
}
