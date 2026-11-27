const staff = [
  { staff_id: 'staff-1', full_name: 'Una persona', latitude: -34.6, longitude: -58.4, is_online: true, role: 'coordinator', accuracy: 20 },
  { staff_id: 'staff-2', full_name: 'Otra persona', latitude: -34.7, longitude: -58.3, is_online: false, role: 'lead' },
];

export const operationalScenarios = {
  full: {
    mappedStaff: staff,
    selectedStaffId: 'staff-1',
    checkpoints: [{ id: 'cp-1', name: 'Punto', lat: -34.6, lng: -58.4, radius: 50 }],
    selectedCheckpointId: 'cp-1',
    incidents: [{ id: 'incident-1', status: 'OPEN', latitude: -34.6, longitude: -58.4, type: 'OTHER', description: 'Ejemplo' }],
    vehiclePositions: [{ id: 'vehicle-1', name: 'Vehículo', status: 'ACTIVE', type: 'OTHER', tracking: { state: 'LIVE', position: { lat: -34.6, lng: -58.4 }, lastSeen: 'fixed-time' } }],
    vehicleTrail: [{ lat: -34.6, lng: -58.4 }, { lat: -34.7, lng: -58.3 }],
    routes: [{ id: 'route-1', name: 'Ruta', status: 'ACTIVE', geometry: { type: 'LineString', coordinates: [[-58.4, -34.6], [-58.3, -34.7]] } }],
    selectedRouteId: 'route-1',
    historyEnabled: true,
    routeGroups: [{ latest: staff[0], points: staff }],
  },
  hidden: {
    mappedStaff: staff,
    visibleLayers: { staff: false, checkpoints: false, routes: false, incidents: false, vehicles: false },
  },
  preview: { pendingLocation: { lat: -34.6, lng: -58.4, radius: 80 } },
};
