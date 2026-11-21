import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  RefreshCw,
  Wifi,
  WifiOff,
  Clock3,
  Users,
  Navigation,
  Route,
  Flag,
  Trash2,
  Edit3,
  Plus,
  Layers,
  ChevronDown,
  ChevronUp,
  LockKeyhole,
} from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/access';
import { useFeatureEntitlement } from '../hooks/useFeatureEntitlement';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { MapSearch } from '../components/ui/MapSearch';
import { PageHeader } from '../components/ui/PageHeader';
import { StatStrip } from '../components/ui/StatStrip';
import UpgradeCard from '../components/entitlements/UpgradeCard';
import { useMapSearchLocation } from '../hooks/useMapSearchLocation';
import { useMapViewport } from '../hooks/useMapViewport';
import {
  HISTORY_WINDOW_HOURS,
  formatTime,
  groupHistoryByStaff,
  getLatestLocationTimestamp,
  getStaffInsideCheckpoint as getStaffInsideCheckpointData,
} from '../utils/mapUtils';
import { useOperationalLocations } from '../hooks/useOperationalLocations';
import { useOperationalCheckpoints } from '../hooks/useOperationalCheckpoints';
import { useOperationalSelection } from '../hooks/useOperationalSelection';
import OperationalMapCanvas from '../components/operations/OperationalMapCanvas';
import CheckpointEditor from '../components/operations/CheckpointEditor';
import StaffLocationPanel from '../components/operations/StaffLocationPanel';
import MapPopover from '../components/operations/MapPopover';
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

  const mapInstanceRef = useRef(null);
  const layersButtonRef = useRef(null);
  const checkpointButtonRef = useRef(null);
  const teamButtonRef = useRef(null);
  const { selectedSearchLocation, selectSearchLocation, clearSearchLocation } =
    useMapSearchLocation(mapInstanceRef);
  const { applyInitialViewport, markViewportControlled } = useMapViewport(eventId);

  const checkpointData = useOperationalCheckpoints({
    eventId,
    checkpointsStatus,
    checkpointsAllowed,
    canManageRoutes,
    canUpdateCheckpoints,
    routes,
    toast,
  });
  const {
    checkpoints,
    attendanceControls,
    editor,
    setEditor,
    routeGuard,
    setRouteGuard,
    routeBusy,
    savingCheckpoints,
    checkpointError,
    setCheckpointError,
    loadCheckpointSnapshot,
    applyCheckpointSnapshot,
    deleteCheckpoint,
    deleteRoutesAndCheckpoint,
    replaceCheckpointAndDelete,
    submitCheckpoint,
  } = checkpointData;
  const {
    vehiclePositions,
    vehicleTrail,
    routePoints,
    historyEnabled,
    setHistoryEnabled,
    loading,
    refreshing,
    error,
    historyError,
    connected,
    viewLocations,
    fetchLocations,
    selectVehicle,
  } = useOperationalLocations({
    eventId,
    embedded,
    vehiclesAllowed,
    canReadLocations,
    toast,
    loadCheckpointSnapshot,
    applyCheckpointSnapshot,
    setCheckpointError,
  });
  const {
    selectedStaffId,
    setSelectedStaffId,
    selectedCheckpointId,
    setSelectedCheckpointId,
    locationSelectionMode,
    setLocationSelectionMode,
    pendingLocation,
    setPendingLocation,
    selectionDraft,
    setSelectionDraft,
    startNewCheckpoint,
    cancelLocationSelection,
    changeCheckpointLocation,
    focusCheckpoint,
    focusStaff,
    clearCheckpointSelection,
  } = useOperationalSelection({
    eventId,
    mapInstanceRef,
    markViewportControlled,
    selectedSearchLocation,
    clearSearchLocation,
    searchParams,
    setSearchParams,
    checkpointsAllowed,
    canUpdateCheckpoints,
    editor,
    setEditor,
    viewLocations,
    checkpoints,
    staffCommand,
    setHistoryEnabled,
  });
  const handleCheckpointSubmit = useCallback(
    (event) => {
      event.preventDefault();
      return submitCheckpoint(editor, clearCheckpointSelection);
    },
    [submitCheckpoint, editor, clearCheckpointSelection]
  );

  const [expandedCheckpointHistoryId, setExpandedCheckpointHistoryId] = useState(null);
  const [expandedCheckpointDetailsId, setExpandedCheckpointDetailsId] = useState(null);

  const [activeTab, setActiveTab] = useState(
    resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints' ? 'checkpoints' : 'staff'
  );

  const [openMapMenu, setOpenMapMenu] = useState(null);
  const [visibleLayers, setVisibleLayers] = useState({
    staff: true,
    checkpoints: true,
    routes: true,
    incidents: true,
    vehicles: true,
  });

  const navigatorVisible = showNavigator && activeTab === 'checkpoints' && openMapMenu === 'checkpoints';
  const closeMapMenu = useCallback(() => setOpenMapMenu(null), []);

  useEffect(() => {
    const shouldOpenCheckpoints = resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints';
    setActiveTab(shouldOpenCheckpoints ? 'checkpoints' : 'staff');
    if (shouldOpenCheckpoints) setOpenMapMenu('checkpoints');
    else setOpenMapMenu((current) => (current === 'checkpoints' ? null : current));
  }, [requestedPanel, resolvedNavigatorMode]);

  const selectTab = useCallback(
    (tab) => {
      setActiveTab(tab);
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (tab === 'checkpoints') next.set('panel', 'checkpoints');
          else {
            next.delete('panel');
            next.delete('tab');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const openCheckpointPanel = useCallback(() => selectTab('checkpoints'), [selectTab]);

  const closeCheckpointPanel = useCallback(() => {
    setOpenMapMenu((current) => (current === 'checkpoints' ? null : current));
    setActiveTab('staff');
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('panel');
        next.delete('tab');
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const toggleCheckpointPanel = useCallback(() => {
    if (navigatorVisible) closeCheckpointPanel();
    else openCheckpointPanel();
  }, [navigatorVisible, closeCheckpointPanel, openCheckpointPanel]);

  const handleMapSearch = useCallback(
    (lat, lon, displayName) => {
      const selected = selectSearchLocation(lat, lon, displayName);
      if (selected) markViewportControlled();
    },
    [markViewportControlled, selectSearchLocation]
  );

  const visibleStaff = viewLocations;
  const mappedStaff = viewLocations;

  const routeGroups = useMemo(() => {
    if (!historyEnabled) return [];
    const visiblePoints = selectedStaffId
      ? routePoints.filter((point) => point.staff_id === selectedStaffId)
      : routePoints;
    return groupHistoryByStaff(visiblePoints);
  }, [historyEnabled, routePoints, selectedStaffId]);

  const activeCount = viewLocations.length;
  const onlineCount = viewLocations.filter((location) => location.is_online).length;
  const knownLocationCount = viewLocations.filter(
    (location) => location.latitude != null && location.longitude != null
  ).length;
  const lastUpdate = getLatestLocationTimestamp(viewLocations);

  useEffect(() => {
    onSnapshotChange?.({
      locations: viewLocations,
      checkpoints,
      activeCount,
      onlineCount,
      lastUpdate,
      connected,
      loading,
    });
  }, [
    activeCount,
    checkpoints,
    connected,
    lastUpdate,
    loading,
    onSnapshotChange,
    onlineCount,
    viewLocations,
  ]);

  const toggleLayer = (layer) => {
    setVisibleLayers((current) => ({ ...current, [layer]: !current[layer] }));
  };

  const createRoute = () => {
    if (!vehiclesAllowed) {
      navigate(`/event/${eventId}/operations/routes`);
      return;
    }
    if (onCreateRoute) onCreateRoute();
    else navigate(`/event/${eventId}/operations/routes?action=create`);
  };

  const getStaffInsideCheckpoint = (checkpoint) => {
    return getStaffInsideCheckpointData(viewLocations, checkpoint);
  };

  return (
    <div
      className={`flex ${
        embedded ? 'h-full min-h-0' : 'h-screen'
      } bg-background relative page-transition-enter overflow-hidden`}
    >
      {!embedded && <Sidebar eventId={eventId} />}
      <main
        className={`flex-1 min-w-0 ${
          embedded ? 'flex h-full min-h-0 flex-col p-0' : 'p-4 sm:p-5 lg:p-8 overflow-y-auto'
        } relative z-10 custom-scrollbar`}
      >
        {/* Header */}
        {!embedded && (
          <PageHeader
            title="Mapa Operativo"
            subtitle="Seguimiento en tiempo real del staff activo del evento."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border ${
                    connected
                      ? 'bg-semantic-success/10 text-success border-semantic-success/20'
                      : 'bg-input-background text-text-muted border-border'
                  }`}
                >
                  {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
                  {connected ? 'En vivo' : 'Reconectando'}
                </span>
                {canReadLocations && (
                  <button
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border transition-colors ${
                      historyEnabled
                        ? 'bg-brand-green/10 text-brand-primary border-brand-green/30'
                        : 'bg-surface text-text-secondary border-border hover:text-text-primary'
                    }`}
                    onClick={() => {
                      setHistoryEnabled((value) => !value);
                      if (historyEnabled) setSelectedStaffId(null);
                    }}
                  >
                    <Route size={14} />
                    {historyEnabled ? 'Historial activo' : 'Ver historial'}
                  </button>
                )}
                {checkpointsAllowed && canUpdateCheckpoints && activeTab === 'checkpoints' && (
                  <Button variant="primary" size="compact" onClick={startNewCheckpoint}>
                    <Plus size={14} />
                    Nuevo checkpoint
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => fetchLocations(false)}
                  disabled={refreshing}
                >
                  <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                </Button>
              </div>
            }
          />
        )}

        <PageErrorBanner
          message={error}
          onRetry={() => fetchLocations(true, historyEnabled)}
          className="mb-6"
        />
        {historyEnabled && historyError && (
          <PageErrorBanner
            message={historyError}
            onRetry={() => fetchLocations(false, true)}
            className="mb-6"
          />
        )}
        {false && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-primary/30 bg-brand-primary/5 px-4 py-3 text-sm">
            <span>El mapa en vivo y el GPS están disponibles con Pro.</span>
            <Button variant="outline" onClick={() => {}}>
              Ver Pro
            </Button>
          </div>
        )}

        {/* Stats */}
        {!embedded && (
          <StatStrip
            className="mb-8"
            items={[
              { label: 'Staff Activos', value: activeCount, icon: Users, color: 'default' },
              { label: 'Ubicación reciente', value: onlineCount, icon: MapPin, color: 'success' },
              { label: 'Puntos de control', value: checkpoints.length, icon: Flag, color: 'warning' },
              { label: 'Última actualización', value: formatTime(lastUpdate), icon: Clock3, color: 'metric' },
            ]}
          />
        )}

        {false && embedded && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-2.5 sm:px-4">
            <p className="min-w-0 text-[11px] text-text-secondary sm:text-xs">
              <span className="font-semibold text-text-primary">{activeCount} staff</span>
              <span className="mx-1.5 text-text-muted">·</span>
              {onlineCount} online
              <span className="mx-1.5 text-text-muted">·</span>
              {checkpoints.length} checkpoints
              <span className="mx-1.5 text-text-muted">·</span>Actualizado{' '}
              {lastUpdate ? formatTime(lastUpdate) : '--:--'}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                  connected ? 'bg-semantic-success/10 text-success' : 'bg-semantic-warning/10 text-warning'
                }`}
              >
                {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
                {connected ? 'En vivo' : 'Reconectando'}
              </span>
              {canReadLocations && (
                <Button
                  variant={historyEnabled ? 'primary' : 'ghost'}
                  size="compact"
                  onClick={() => {
                    setHistoryEnabled((value) => !value);
                    if (historyEnabled) setSelectedStaffId(null);
                  }}
                >
                  <Route size={13} />
                  {historyEnabled ? 'Historial activo' : 'Historial'}
                </Button>
              )}
              {checkpointsAllowed && (
                <Button
                  variant={showNavigator && resolvedNavigatorMode === 'checkpoints' ? 'secondary' : 'ghost'}
                  size="compact"
                  onClick={toggleCheckpointPanel}
                >
                  <Flag size={13} />
                  Checkpoints
                </Button>
              )}
              {checkpointsAllowed && canUpdateCheckpoints && (
                <Button variant="primary" size="compact" onClick={startNewCheckpoint}>
                  <Plus size={13} />
                  Checkpoint
                </Button>
              )}
              <Button
                variant="ghost"
                size="compact"
                aria-label="Actualizar mapa"
                onClick={() => fetchLocations(false)}
                disabled={refreshing}
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              </Button>
            </div>
          </div>
        )}

        {/* Map Layout */}
        <div
          className={`relative min-h-0 flex-1 overflow-hidden bg-surface ${
            embedded ? '' : 'rounded-2xl border border-border shadow-sm'
          }`}
        >
          {/* Map Canvas */}
          <div
            className={`relative z-0 flex min-w-0 flex-col overflow-hidden bg-surface ${
              embedded ? 'h-full' : 'h-full rounded-xl border border-border shadow-sm'
            }`}
          >
            {/* Map Action Bar */}
            <div className="pointer-events-auto absolute left-5 right-5 top-5 z-[400] flex min-h-14 items-center gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[#07110D]/95 p-2 shadow-[0_18px_45px_rgba(0,0,0,.34)] backdrop-blur-xl custom-scrollbar">
              <div className="flex min-w-max flex-1 items-center gap-2 xl:min-w-0">
                <button
                  ref={layersButtonRef}
                  type="button"
                  aria-expanded={openMapMenu === 'layers'}
                  onClick={() => setOpenMapMenu((current) => (current === 'layers' ? null : 'layers'))}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[.035] px-3 text-xs font-semibold text-white transition hover:border-brand-primary/60 hover:bg-white/[.07]"
                >
                  <Layers size={15} />
                  Capas
                  <ChevronDown size={13} />
                </button>
                {showNavigator && (
                  <button
                    ref={checkpointButtonRef}
                    type="button"
                    aria-expanded={navigatorVisible}
                    aria-label="Mostrar checkpoints"
                    onClick={toggleCheckpointPanel}
                    className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                      navigatorVisible
                        ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
                        : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'
                    }`}
                  >
                    <MapPin size={15} />
                    Checkpoints{' '}
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">
                      {checkpoints.length}
                    </span>
                    <ChevronDown size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHistoryEnabled((value) => !value);
                    if (historyEnabled) setSelectedStaffId(null);
                  }}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                    historyEnabled
                      ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
                      : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'
                  }`}
                >
                  <Route size={15} />
                  Rutas
                  <ChevronDown size={13} />
                </button>
                <div className="min-w-[12rem] flex-1">
                  <MapSearch onSelectLocation={handleMapSearch} onInvalidateSelection={clearSearchLocation} />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {canUpdateCheckpoints && (
                  <button
                    type="button"
                    onClick={checkpointsAllowed ? startNewCheckpoint : () => selectTab('checkpoints')}
                    disabled={checkpointsStatus === 'loading'}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-brand-primary bg-brand-primary px-3.5 text-xs font-bold text-[#07110D] shadow-[0_0_18px_rgba(0,232,135,.22)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
                  >
                    <Plus size={15} />
                    Nuevo checkpoint
                  </button>
                )}
                {canManageRoutes && (
                  <button
                    type="button"
                    onClick={createRoute}
                    disabled={vehiclesStatus === 'loading'}
                    title={
                      vehiclesStatus === 'ready' && !vehiclesAllowed
                        ? 'Disponible con Enterprise'
                        : 'Crear una ruta'
                    }
                    className={`flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60 ${
                      vehiclesAllowed
                        ? 'border-brand-primary/70 bg-white/[.035] text-white hover:bg-brand-primary/10'
                        : 'border-white/15 bg-white/[.035] text-text-secondary hover:border-brand-primary/40'
                    }`}
                  >
                    {vehiclesAllowed ? <Plus size={15} /> : <LockKeyhole size={14} />}Nueva ruta
                  </button>
                )}
                {showNavigator && (
                  <button
                    ref={teamButtonRef}
                    type="button"
                    aria-expanded={openMapMenu === 'team'}
                    onClick={() => setOpenMapMenu((current) => (current === 'team' ? null : 'team'))}
                    className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                      openMapMenu === 'team'
                        ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
                        : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60'
                    }`}
                    aria-label="Mostrar equipo en campo"
                  >
                    <Users size={15} />
                    Equipo en campo{' '}
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">
                      {viewLocations.length}
                    </span>
                    <ChevronDown size={13} />
                  </button>
                )}
              </div>
            </div>

            <MapPopover
              open={openMapMenu === 'layers'}
              anchorRef={layersButtonRef}
              onClose={closeMapMenu}
              label="Capas visibles"
              className="w-48"
            >
              <div className="px-2 pb-1.5 pt-1 text-[11px] font-bold text-text-muted">MOSTRAR EN EL MAPA</div>
              {[
                ['staff', 'Equipo'],
                ['checkpoints', 'Checkpoints'],
                ['routes', 'Rutas'],
                ['incidents', 'Incidentes'],
                ['vehicles', 'Vehículos'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={visibleLayers[id]}
                  onClick={() => toggleLayer(id)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-text-secondary transition hover:bg-white/[.07] hover:text-white"
                >
                  <span>{label}</span>
                  <span
                    className={`grid h-4 w-4 place-items-center rounded-full border ${
                      visibleLayers[id]
                        ? 'border-brand-primary bg-brand-primary shadow-[0_0_8px_rgba(0,232,135,.35)]'
                        : 'border-white/25'
                    }`}
                  >
                    {visibleLayers[id] && <span className="h-1.5 w-1.5 rounded-full bg-[#07110D]" />}
                  </span>
                </button>
              ))}
            </MapPopover>

            <MapPopover
              open={navigatorVisible}
              anchorRef={checkpointButtonRef}
              onClose={closeCheckpointPanel}
              label="Checkpoints"
              className="w-[min(24rem,calc(100vw-1.5rem))]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-white/10 px-3 py-2.5">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Checkpoints{' '}
                    <span className="ml-1 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-text-secondary">
                      {checkpoints.length}
                    </span>
                  </h2>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    Seleccioná un punto para centrarlo en el mapa.
                  </p>
                </div>
                {canUpdateCheckpoints && (
                  <button
                    type="button"
                    onClick={() => {
                      closeCheckpointPanel();
                      startNewCheckpoint();
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-primary px-2.5 text-xs font-bold text-[#07110D] hover:brightness-110"
                  >
                    <Plus size={14} />
                    Nuevo
                  </button>
                )}
              </div>
              {loading || checkpointsStatus === 'loading' ? (
                <div className="px-3 py-5 text-center text-sm text-text-secondary">Cargando checkpoints…</div>
              ) : checkpointsStatus === 'error' ? (
                <div className="p-3">
                  <PageErrorBanner
                    message="No pudimos verificar el acceso a checkpoints."
                    onRetry={retryCheckpoints}
                  />
                </div>
              ) : !checkpointsAllowed ? (
                <div className="p-3">
                  <UpgradeCard
                    compact
                    title="Checkpoints"
                    description="Definí puntos de control geográficos para supervisar la operación de tu evento."
                    icon={Flag}
                  />
                </div>
              ) : checkpointError ? (
                <div className="p-3">
                  <PageErrorBanner
                    message={checkpointError}
                    onRetry={() => fetchLocations(false, historyEnabled)}
                  />
                </div>
              ) : checkpoints.length === 0 ? (
                <div className="px-3 py-5 text-center text-sm text-text-secondary">
                  Todavía no hay checkpoints configurados para este evento.
                </div>
              ) : (
                <div className="py-1">
                  {checkpoints.map((checkpoint) => {
                    const staffInside = getStaffInsideCheckpoint(checkpoint);
                    const crossings = checkpoint.crossings || [];
                    const expanded = expandedCheckpointDetailsId === checkpoint.id;
                    const showAllCrossings = expandedCheckpointHistoryId === checkpoint.id;
                    const visibleCrossings = showAllCrossings ? crossings : crossings.slice(0, 3);
                    const checkpointRoutes = routes.filter((route) =>
                      (route.checkpoint_items || route.checkpoints || []).some(
                        (item) => String(item.id || item.checkpoint_id) === String(checkpoint.id)
                      )
                    );
                    return (
                      <div
                        key={checkpoint.id}
                        className={`mx-1 rounded-xl transition ${
                          selectedCheckpointId === checkpoint.id
                            ? 'bg-brand-primary/[.09]'
                            : 'hover:bg-white/[.045]'
                        }`}
                      >
                        <div className="flex items-center gap-2 px-2 py-2">
                          <button
                            type="button"
                            onClick={() => {
                              focusCheckpoint(checkpoint);
                              closeCheckpointPanel();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left"
                            aria-label={`Ver ${checkpoint.name} en mapa`}
                          >
                            <span
                              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border ${
                                selectedCheckpointId === checkpoint.id
                                  ? 'border-brand-primary text-brand-primary'
                                  : 'border-white/15 text-white'
                              }`}
                            >
                              <MapPin size={17} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-white">
                                {checkpoint.name}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-text-secondary">
                                Radio {checkpoint.radius} m · {staffInside.length} dentro · {crossings.length}{' '}
                                cruzaron
                              </span>
                              {checkpoint.attendanceSummary && (
                                <span className="mt-0.5 block truncate text-xs text-text-muted">
                                  Asistencia {checkpoint.attendanceSummary.present}/
                                  {checkpoint.attendanceSummary.expected} ·{' '}
                                  {checkpoint.attendanceSummary.pending} pendientes
                                </span>
                              )}
                            </span>
                            <Navigation size={15} className="shrink-0 text-text-muted" />
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            {canUpdateCheckpoints && (
                              <button
                                type="button"
                                aria-label={`Editar ${checkpoint.name}`}
                                title="Editar checkpoint"
                                onClick={() => {
                                  closeCheckpointPanel();
                                  setEditor({
                                    ...checkpoint,
                                    lat: String(checkpoint.lat),
                                    lng: String(checkpoint.lng),
                                    radius: String(checkpoint.radius),
                                  });
                                }}
                                className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-brand-primary/50 hover:text-brand-primary"
                              >
                                <Edit3 size={15} />
                              </button>
                            )}
                            {canUpdateCheckpoints && (
                              <button
                                type="button"
                                aria-label={`Eliminar ${checkpoint.name}`}
                                title="Eliminar checkpoint"
                                onClick={() => {
                                  closeCheckpointPanel();
                                  deleteCheckpoint(checkpoint.id);
                                }}
                                className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-danger/50 hover:text-danger"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`${expanded ? 'Ocultar' : 'Ver'} actividad de ${checkpoint.name}`}
                              aria-expanded={expanded}
                              onClick={() => setExpandedCheckpointDetailsId(expanded ? null : checkpoint.id)}
                              className="grid h-9 w-8 place-items-center rounded-lg text-text-muted hover:bg-white/[.07] hover:text-white"
                            >
                              <ChevronDown
                                size={15}
                                className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
                              />
                            </button>
                          </div>
                        </div>
                        {expanded && (
                          <div className="mx-3 mb-2 border-t border-white/10 py-2 text-xs text-text-secondary">
                            <p className="font-semibold text-white">Staff adentro: {staffInside.length}</p>
                            {staffInside.length > 0 && (
                              <p className="mt-1 leading-5">
                                {staffInside.map((staff) => staff.full_name).join(', ')}
                              </p>
                            )}
                            <p className="mt-2 font-semibold text-white">Cruzaron: {crossings.length}</p>
                            {visibleCrossings.length > 0 && (
                              <ul className="mt-1 space-y-1">
                                {visibleCrossings.map((crossing) => (
                                  <li
                                    key={crossing.staffId}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <span className="min-w-0 truncate">
                                      {crossing.staffName}
                                      {crossing.crossingCount > 1
                                        ? ` · ${crossing.crossingCount} cruces`
                                        : ''}
                                    </span>
                                    <time className="shrink-0">{formatTime(crossing.lastCrossedAt)}</time>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {crossings.length > 3 && (
                              <button
                                type="button"
                                className="mt-1 font-semibold text-brand-primary"
                                onClick={() =>
                                  setExpandedCheckpointHistoryId(showAllCrossings ? null : checkpoint.id)
                                }
                              >
                                {showAllCrossings ? 'Ver menos' : 'Ver todos los cruces'}
                              </button>
                            )}
                            {checkpointRoutes.length > 0 && (
                              <p className="mt-2">
                                Rutas: {checkpointRoutes.map((route) => route.name).join(', ')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </MapPopover>

            <StaffLocationPanel
              openMapMenu={openMapMenu}
              teamButtonRef={teamButtonRef}
              closeMapMenu={closeMapMenu}
              visibleStaff={visibleStaff}
              knownLocationCount={knownLocationCount}
              onlineCount={onlineCount}
              loading={loading}
              selectedStaffId={selectedStaffId}
              focusStaff={focusStaff}
              canReadLocations={canReadLocations}
              setSelectedStaffId={setSelectedStaffId}
              setHistoryEnabled={setHistoryEnabled}
              onAlertStaff={onAlertStaff}
            />

            <OperationalMapCanvas
              mapInstanceRef={mapInstanceRef}
              markViewportControlled={markViewportControlled}
              navigatorVisible={navigatorVisible}
              locationSelectionMode={locationSelectionMode}
              selectionDraft={selectionDraft}
              setPendingLocation={setPendingLocation}
              setSelectionDraft={setSelectionDraft}
              setLocationSelectionMode={setLocationSelectionMode}
              setEditor={setEditor}
              pendingLocation={pendingLocation}
              selectedSearchLocation={selectedSearchLocation}
              visibleLayers={visibleLayers}
              checkpoints={checkpoints}
              mappedStaff={mappedStaff}
              selectedCheckpointId={selectedCheckpointId}
              setSelectedCheckpointId={setSelectedCheckpointId}
              incidents={incidents}
              onIncidentSelect={onIncidentSelect}
              vehiclePositions={vehiclePositions}
              selectVehicle={selectVehicle}
              vehicleTrail={vehicleTrail}
              routes={routes}
              selectedRouteId={selectedRouteId}
              onRouteSelect={onRouteSelect}
              historyEnabled={historyEnabled}
              routeGroups={routeGroups}
              selectedStaffId={selectedStaffId}
              focusStaff={focusStaff}
              applyInitialViewport={applyInitialViewport}
              embedded={embedded}
              cancelLocationSelection={cancelLocationSelection}
            />
            {embedded && (
              <button
                type="button"
                onClick={() => navigate(`/event/${eventId}/operations/incidents`)}
                className="absolute bottom-5 left-5 z-[400] inline-flex h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-[#07110D]/95 px-4 text-xs font-semibold text-white shadow-[0_14px_35px_rgba(0,0,0,.32)] backdrop-blur-xl transition hover:border-brand-primary/50"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    (incidents || []).some((item) => item.severity === 'CRITICAL')
                      ? 'bg-danger'
                      : 'bg-brand-primary'
                  }`}
                />
                {(incidents || []).some((item) => item.severity === 'CRITICAL')
                  ? `${
                      (incidents || []).filter((item) => item.severity === 'CRITICAL').length
                    } incidentes críticos`
                  : 'Sin incidentes críticos'}
                <ChevronUp size={14} className="ml-1 text-text-muted" />
              </button>
            )}

            {historyEnabled && (
              <div className="p-3 bg-background border-t border-border text-xs font-medium text-text-secondary">
                Mostrando trayectoria generada con pings de las últimas{' '}
                <span className="font-bold text-text-primary">{HISTORY_WINDOW_HOURS} horas</span>.
              </div>
            )}
          </div>
        </div>
        <CheckpointEditor
          editor={editor}
          canManageRoutes={canManageRoutes}
          attendanceControls={attendanceControls}
          checkpoints={checkpoints}
          selectedSearchLocation={selectedSearchLocation}
          savingCheckpoints={savingCheckpoints}
          setEditor={setEditor}
          setPendingLocation={setPendingLocation}
          pendingLocation={pendingLocation}
          changeCheckpointLocation={changeCheckpointLocation}
          handleCheckpointSubmit={handleCheckpointSubmit}
          routeGuard={routeGuard}
          routeBusy={routeBusy}
          setRouteGuard={setRouteGuard}
          deleteRoutesAndCheckpoint={deleteRoutesAndCheckpoint}
          replaceCheckpointAndDelete={replaceCheckpointAndDelete}
        />
      </main>
    </div>
  );
}
