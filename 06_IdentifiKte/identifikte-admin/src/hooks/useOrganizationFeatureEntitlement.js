import { useCallback, useEffect, useState } from 'react';
import { getOrganizationFeatureEntitlements, hasFeatureFromLimits } from '../services/featureEntitlementService';

export function useOrganizationFeatureEntitlement(feature) {
  const [state, setState] = useState({ status: 'loading', allowed: false, error: null });

  const load = useCallback(async () => {
    setState({ status: 'loading', allowed: false, error: null });
    try {
      const limits = await getOrganizationFeatureEntitlements();
      setState({ status: 'ready', allowed: hasFeatureFromLimits(limits, feature), error: null });
    } catch (error) {
      setState({ status: 'error', allowed: false, error });
    }
  }, [feature]);

  useEffect(() => { void load(); }, [load]);

  return { ...state, retry: load };
}
