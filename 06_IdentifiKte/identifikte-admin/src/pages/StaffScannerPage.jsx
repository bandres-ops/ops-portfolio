import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import StaffScannerView from '../components/scanner/StaffScannerView.jsx';
import { useStaffScannerController } from '../hooks/scanner/useStaffScannerController.js';
function StaffScannerSession() {
  const model = useStaffScannerController();
  return <StaffScannerView {...model} />;
}
export default function StaffScannerPage() {
  const { user } = useAuth();
  const { eventId } = useParams();
  return <StaffScannerSession key={JSON.stringify([user?.organizationId, user?.id, eventId])} />;
}
