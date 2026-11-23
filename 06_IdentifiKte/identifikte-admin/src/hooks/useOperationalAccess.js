import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useFeatureEntitlement } from './useFeatureEntitlement';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { hasPermission } from '../utils/access';
export function useOperationalAccess({ navigatorMode }) {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPanel = searchParams.get('panel') || searchParams.get('tab');
  const resolvedNavigatorMode = navigatorMode || (requestedPanel === 'checkpoints' ? 'checkpoints' : 'all');
  const showNavigator = resolvedNavigatorMode !== 'none';
  const toast = useToast();
  const { user } = useAuth();
  const {
    status: checkpointsStatus,
    allowed: checkpointsAllowed,
    retry: retryCheckpoints,
  } = useFeatureEntitlement(eventId, FEATURE_CODES.CHECKPOINTS);
  const { status: vehiclesStatus, allowed: vehiclesAllowed } = useFeatureEntitlement(
    eventId,
    FEATURE_CODES.VEHICLE_TRACKING
  );
  const canUpdateCheckpoints = hasPermission(user?.permissions, 'location.update');
  const canReadLocations = hasPermission(user?.permissions, 'location.read');
  const canManageRoutes = ['owner', 'admin'].includes(user?.accessScope || user?.role);
  return {
    eventId,
    navigate,
    searchParams,
    setSearchParams,
    requestedPanel,
    resolvedNavigatorMode,
    showNavigator,
    toast,
    checkpointsStatus,
    checkpointsAllowed,
    retryCheckpoints,
    vehiclesStatus,
    vehiclesAllowed,
    canUpdateCheckpoints,
    canReadLocations,
    canManageRoutes,
  };
}
