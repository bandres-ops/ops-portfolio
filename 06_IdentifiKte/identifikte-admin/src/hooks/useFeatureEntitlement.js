import { useCallback, useEffect, useState } from 'react';
import { getEventFeatureEntitlements, hasFeatureFromLimits } from '../services/featureEntitlementService';

export function useFeatureEntitlement(eventId, feature) {
  const [state, setState] = useState({ status: 'loading', allowed: false, error: null });

  const load = useCallback(async () => {
    setState({ status: 'loading', allowed: false, error: null });
    try {
      const limits = await getEventFeatureEntitlements(eventId);
      setState({ status: 'ready', allowed: hasFeatureFromLimits(limits, feature), error: null });
    } catch (error) {
      setState({ status: 'error', allowed: false, error });
    }
  }, [eventId, feature]);

  useEffect(() => { void load(); }, [load]);

  return { ...state, retry: load };
}
