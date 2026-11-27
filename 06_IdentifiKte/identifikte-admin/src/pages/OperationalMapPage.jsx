import OperationalMapView from '../components/operations/view/OperationalMapView.jsx';
import { useOperationalMapController } from '../hooks/useOperationalMapController.js';

const EMPTY_ITEMS = Object.freeze([]);

export default function OperationalMapPage({
  embedded = false,
  incidents = EMPTY_ITEMS,
  routes = EMPTY_ITEMS,
  selectedRouteId = null,
  onIncidentSelect,
  onRouteSelect,
  onCreateRoute,
  onAlertStaff,
  onSnapshotChange,
  staffCommand,
  navigatorMode,
}) {
  const model = useOperationalMapController({
    navigatorMode,
    routes,
    embedded,
    staffCommand,
    onSnapshotChange,
    onCreateRoute,
  });
  return (
    <OperationalMapView
      {...model}
      embedded={embedded}
      incidents={incidents}
      routes={routes}
      selectedRouteId={selectedRouteId}
      onIncidentSelect={onIncidentSelect}
      onRouteSelect={onRouteSelect}
      onAlertStaff={onAlertStaff}
    />
  );
}
