import { lazy, Suspense } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { FeatureGate } from './FeatureGate';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { PageLoader } from '../ui/PageLoader';

const OperationalMapPage = lazy(() => import('../../pages/OperationalMapPage'));

export default function LiveMapRoute() {
  const { eventId } = useParams();
  return (
    <FeatureGate eventId={eventId} feature={FEATURE_CODES.LIVE_MAP} title="Mapa en vivo"
      description="Visualizá en tiempo real la ubicación del staff, checkpoints y la operación de tus eventos con IdentifiKTe Pro." icon={MapPin}>
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-background"><PageLoader text="Cargando mapa..." /></div>}>
        <OperationalMapPage />
      </Suspense>
    </FeatureGate>
  );
}
