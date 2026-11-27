import L from 'leaflet';
import { escapeHtml } from '../../../utils/mapUtils';
import { formatTime } from '../../../utils/mapUtils';
export function paintOperationalVehicles({ visibleLayers, vehiclePositions, selectVehicle, vehicleLayer }) {
  if (visibleLayers.vehicles)
    vehiclePositions
      .filter(
        (vehicle) =>
          vehicle.status !== 'INACTIVE' &&
          vehicle.tracking?.position &&
          ['LIVE', 'STALE', 'OFFLINE'].includes(vehicle.tracking.state)
      )
      .forEach((vehicle) => {
        const current = vehicle.tracking.position;
        const stale = vehicle.tracking.state !== 'LIVE';
        const marker = L.marker([current.lat, current.lng], {
          icon: L.divIcon({
            className: `vehicle-marker ${stale ? 'is-stale' : ''}`,
            html: `<div style="width:32px;height:32px;border-radius:9px;background:${
              stale ? '#6B7280' : '#2563EB'
            };border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:white;font-size:16px">▣</div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        });
        marker.bindPopup(
          `<div style="min-width:190px"><strong>${escapeHtml(
            vehicle.name || 'Vehículo'
          )}</strong><div style="font-size:12px;margin-top:5px">${escapeHtml(vehicle.type || 'OTHER')}${
            vehicle.identifier ? ` · ${escapeHtml(vehicle.identifier)}` : ''
          }</div><div style="font-size:12px;margin-top:4px">${
            stale ? 'STALE · última posición conocida' : 'LIVE'
          }</div><div style="font-size:12px;margin-top:4px">Última señal: ${formatTime(
            vehicle.tracking.lastSeen
          )}</div></div>`,
          { closeButton: false }
        );
        marker.on('click', () => selectVehicle(vehicle));
        vehicleLayer.addLayer(marker);
      });
}
