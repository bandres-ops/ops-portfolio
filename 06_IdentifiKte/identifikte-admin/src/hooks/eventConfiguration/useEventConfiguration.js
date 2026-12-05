import { useEventTicketSettings } from './useEventTicketSettings.js';
import { useEventConfigurationSaving } from './useEventConfigurationSaving.js';
import { useEventConfigurationLoading } from './useEventConfigurationLoading.js';
import { useEventScannerSettings } from './useEventScannerSettings.js';
import { useParams } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { useState } from 'react';
import { TABS } from '../../utils/eventConfiguration/TABS.js';
import { empty } from '../../utils/eventConfiguration/empty.js';
import { usePricingContext } from '../usePricingContext';

import { useEffect } from 'react';
import { useFeatureEntitlement } from '../useFeatureEntitlement';
import { FEATURE_CODES } from '../../services/featureEntitlementService';

export function useEventConfiguration() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [tab, setTab] = useState(() => {
    const requestedTab = new URLSearchParams(location.search).get('tab');
    return TABS.some(([id]) => id === requestedTab) ? requestedTab : 'general';
  });
  const [event, setEvent] = useState(null);
  const [settings, setSettings] = useState(empty);

  const pricing = usePricingContext({ eventId, enabled: Boolean(eventId) });

  const [loading, setLoading] = useState(true);
  const { saving, save, updatePayment } = useEventConfigurationSaving({
    settings,
    eventId,
    setSettings,
    toast,
  });
  const { ticketTypes, setTicketTypes, ticketConfigBaseline, saveTicketTypes, cancelTicketChanges } =
    useEventTicketSettings({ settings, toast, save, setSettings });
  const {
    scannerSettingsOpen,
    setScannerSettingsOpen,
    scannerFacingMode,
    setScannerFacingMode,
    saveScannerSettings,
  } = useEventScannerSettings({ eventId, toast });

  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get('tab');
    if (requestedTab === 'identity') {
      navigate(`/event/${eventId}/public-page?section=appearance`, { replace: true });
      return;
    }
    if (TABS.some(([id]) => id === requestedTab)) setTab(requestedTab);
    else if (!requestedTab && eventId) navigate(`/event/${eventId}/settings?tab=general`, { replace: true });
  }, [eventId, location.search, navigate]);
  const {
    status: integrationStatus,
    allowed: integrationsAllowed,
    retry: retryIntegrations,
  } = useFeatureEntitlement(eventId, FEATURE_CODES.CUSTOM_INTEGRATIONS);
  useEventConfigurationLoading({
    eventId,
    setEvent,
    setTicketTypes,
    ticketConfigBaseline,
    setSettings,
    toast,
    setLoading,
  });

  return {
    eventId,
    navigate,
    toast,
    tab,
    setTab,
    event,
    settings,
    setSettings,
    ticketTypes,
    setTicketTypes,
    pricing,
    loading,
    saving,
    scannerSettingsOpen,
    setScannerSettingsOpen,
    scannerFacingMode,
    setScannerFacingMode,
    integrationStatus,
    integrationsAllowed,
    retryIntegrations,
    save,
    saveScannerSettings,
    updatePayment,
    saveTicketTypes,
    cancelTicketChanges,
  };
}
