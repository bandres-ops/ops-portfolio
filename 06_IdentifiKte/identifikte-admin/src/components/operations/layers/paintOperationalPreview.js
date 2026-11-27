import L from 'leaflet';
export function paintOperationalPreview({ pendingLocation, selectedSearchLocation, checkpointLayer }) {
  const previewLocation = pendingLocation || selectedSearchLocation;
  if (previewLocation && Number.isFinite(previewLocation.lat) && Number.isFinite(previewLocation.lng)) {
    const previewRadius = Number(previewLocation.radius) || 50;
    L.circle([previewLocation.lat, previewLocation.lng], {
      color: '#00E887',
      fillColor: '#00E887',
      fillOpacity: 0.12,
      weight: 2,
      dashArray: '6 5',
      radius: previewRadius,
    }).addTo(checkpointLayer);

    L.marker([previewLocation.lat, previewLocation.lng], {
      icon: L.divIcon({
        className: 'checkpoint-preview-icon',
        html: '<div style="width:18px;height:18px;border-radius:50% 50% 50% 0;background:#00E887;border:3px solid white;box-shadow:0 3px 8px rgba(0,0,0,.35);transform:rotate(-45deg)"><span style="display:block;width:5px;height:5px;border-radius:50%;background:#12302A;margin:4px auto"></span></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 18],
      }),
    })
      .addTo(checkpointLayer)
      .bindTooltip('Ubicación seleccionada', { direction: 'top', offset: [0, -12] });
  }
}
