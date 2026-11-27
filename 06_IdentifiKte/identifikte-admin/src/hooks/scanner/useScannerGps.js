import { useRef } from 'react';
import { useStaffLocation } from '../useStaffLocation';
import { useFeatureEntitlement } from '../useFeatureEntitlement';
import { FEATURE_CODES } from '../../services/featureEntitlementService';
import { useEffect } from 'react';
export function useScannerGps({ eventId }) {
  const gpsAutoStartRef = useRef(false);
  const { locationStatus, startGPS } = useStaffLocation(eventId, true);
  const { status: gpsEntitlementStatus, allowed: gpsAllowed } = useFeatureEntitlement(
    eventId,
    FEATURE_CODES.GPS_TRACKING
  );
  useEffect(() => {
    gpsAutoStartRef.current = false;
  }, [eventId]);
  useEffect(() => {
    if (gpsEntitlementStatus !== 'ready' || !gpsAllowed || gpsAutoStartRef.current) return;
    gpsAutoStartRef.current = true;
    startGPS().catch(() => {});
  }, [gpsEntitlementStatus, gpsAllowed, startGPS]);
  return { locationStatus, startGPS, gpsEntitlementStatus, gpsAllowed };
}
