import { useParams } from 'react-router-dom';
import { FeatureGate } from './FeatureGate';
import { Store } from 'lucide-react';
import CashlessVendorsPage from '../../pages/CashlessVendorsPage';

export default function CashlessRoute() {
  const { eventId } = useParams();
  return (
    <FeatureGate
      eventId={eventId}
      feature="OPERATION_GROUPS"
      title="Operación cashless"
      description="Administrá comercios y operaciones cashless de tus eventos con una función premium."
      icon={Store}
    >
      <CashlessVendorsPage />
    </FeatureGate>
  );
}
