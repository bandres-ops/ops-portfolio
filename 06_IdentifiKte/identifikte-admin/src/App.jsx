import { BrowserRouter, Routes, Route, Navigate, useParams, useLocation, useNavigate } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SessionTimeout } from './components/layout/SessionTimeout';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { canAccessScanner, getLandingRoute, hasAllPermissions, canUseCashless } from './utils/access';
import { PageLoader } from './components/ui/PageLoader';
import { FeatureGate } from './components/entitlements/FeatureGate';
import { FEATURE_CODES } from './services/featureEntitlementService';
import { registerPushNotifications, setPushNavigationHandler } from './services/pushNotifications';
import { NotificationProvider } from './context/NotificationContext';
import LegacyEventFormRedirect from './components/events/LegacyEventFormRedirect';
import { legacyAttendanceControlsPath } from './components/layout/navigation';

const CHUNK_LOAD_RETRY_KEY = 'identifikte:chunk-load-retry';
const lazyWithRetry = (loadModule) => lazy(async () => {
  try {
    const module = await loadModule();
    try { sessionStorage.removeItem(CHUNK_LOAD_RETRY_KEY); } catch { /* storage may be unavailable */ }
    return module;
  } catch (error) {
    const message = String(error?.message || error);
    const isChunkLoadError = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror/i.test(message);
    if (isChunkLoadError) {
      try {
        if (!sessionStorage.getItem(CHUNK_LOAD_RETRY_KEY)) {
          sessionStorage.setItem(CHUNK_LOAD_RETRY_KEY, '1');
          window.location.reload();
          return new Promise(() => {});
        }
        sessionStorage.removeItem(CHUNK_LOAD_RETRY_KEY);
      } catch { /* preserve the original error if storage is unavailable */ }
    }
    throw error;
  }
});
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage'));
const ForgotPasswordPage = lazyWithRetry(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazyWithRetry(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazyWithRetry(() => import('./pages/VerifyEmailPage'));
const CancelEmailChangePage = lazyWithRetry(() => import('./pages/CancelEmailChangePage'));
const SuperAdminPage = lazyWithRetry(() => import('./pages/SuperAdminPage'));
const SuperAdminEventsPage = lazyWithRetry(() => import('./pages/SuperAdminEventsPage'));
const AuditLogPage = lazyWithRetry(() => import('./pages/AuditLogPage'));
const AdminsPage = lazyWithRetry(() => import('./pages/AdminsPage'));
const SaaSSuperAdminPage = lazyWithRetry(() => import('./pages/SaaSSuperAdminPage'));
const SaaSSuperAdminConfigurationPage = lazyWithRetry(() => import('./pages/SaaSSuperAdminConfigurationPage'));
const EventDashboardPage = lazyWithRetry(() => import('./pages/EventDashboardPage'));
const FinancialDashboardPage = lazyWithRetry(() => import('./pages/FinancialDashboardPage'));
const OrganizationFinancePage = lazyWithRetry(() => import('./pages/OrganizationFinancePage'));
const SuperadminFinancialIncidentsPage = lazyWithRetry(() => import('./pages/SuperadminFinancialIncidentsPage'));
const CommissionPaymentsPage = lazyWithRetry(() => import('./pages/CommissionPaymentsPage'));
const StaffManagementPage = lazyWithRetry(() => import('./pages/StaffManagementPage'));
const StaffScannerPage = lazyWithRetry(() => import('./pages/StaffScannerPage'));
const AttendanceControlsPage = lazyWithRetry(() => import('./pages/AttendanceControlsPage'));
const StaffAttendanceScannerPage = lazyWithRetry(() => import('./pages/StaffAttendanceScannerPage'));
const PublicEventPage = lazyWithRetry(() => import('./pages/PublicEventPage'));
const PublicEventPageAdmin = lazyWithRetry(() => import('./pages/PublicEventPageAdmin'));
const ConfigurationPage = lazyWithRetry(() => import('./pages/ConfigurationPage'));
const SuperadminPlatformDashboardPage = lazyWithRetry(() => import('./pages/SuperadminPlatformDashboardPage'));
const CashlessRoute = lazyWithRetry(() => import('./components/entitlements/CashlessRoute'));
const EventAuditLogsPage = lazyWithRetry(() => import('./pages/EventAuditLogsPage'));
const EventAutomationsPage = lazyWithRetry(() => import('./pages/EventAutomationsPage'));
const LiveOperationsPage = lazyWithRetry(() => import('./pages/LiveOperationsPage'));
const ParticipantsPage = lazyWithRetry(() => import('./pages/ParticipantsPage'));
const EventReadinessPage = lazyWithRetry(() => import('./pages/EventReadinessPage'));
const PendingOperationsPage = lazyWithRetry(() => import('./pages/PendingOperationsPage'));
const IdentityReviewPage = lazyWithRetry(() => import('./pages/IdentityReviewPage'));
const CardPrintHistoryPage = lazyWithRetry(() => import('./pages/CardPrintHistoryPage'));
const CardTemplatesPage = lazyWithRetry(() => import('./pages/CardTemplatesPage'));

function LegacyAdvancedAnalyticsRedirect() {
  const { eventId } = useParams();
  return <Navigate to={`/event/${eventId}/reports?tab=operations`} replace />;
}

function LegacyLiveMapRedirect() {
  const { eventId } = useParams();
  return <Navigate to={`/event/${eventId}/operations/map`} replace />;
}

function LegacyAttendanceControlsRedirect() {
  const { eventId } = useParams();
  const location = useLocation();
  return <Navigate to={legacyAttendanceControlsPath(eventId, location.search)} replace />;
}

function LegacyPublicEventPageRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/public/event/${encodeURIComponent(slug)}`} replace />;
}

const SaaSSettingsLayout = lazyWithRetry(() => import('./components/layout/SaaSSettingsLayout'));
const OrgBillingSection = lazyWithRetry(() => import('./pages/settings/OrgBillingSection'));
const OrgIdentitySection = lazyWithRetry(() => import('./pages/settings/OrgIdentitySection'));
const OrgDomainSection = lazyWithRetry(() => import('./pages/settings/OrgDomainSection'));
const OrgIntegrationsSection = lazyWithRetry(() => import('./pages/settings/OrgIntegrationsSection'));
const OrganizationAutomationsSection = lazyWithRetry(() => import('./pages/settings/OrganizationAutomationsSection'));
const WorkspaceSecurityPage = lazyWithRetry(() => import('./pages/settings/WorkspaceSecurityPage'));
const MercadoPagoCallbackPage = lazyWithRetry(() => import('./pages/settings/MercadoPagoCallbackPage'));
const SecurityProfilePage = lazyWithRetry(() => import('./pages/settings/SecurityProfilePage'));
const NotificationsPage = lazyWithRetry(() => import('./pages/NotificationsPage'));
const OrganizationSupportWidget = lazyWithRetry(() => import('./components/layout/OrganizationSupportWidget'));

// Legal and Help Pages
const PrivacyPolicyPage = lazyWithRetry(() => import('./pages/legal/PrivacyPolicyPage'));
const TermsAndConditionsPage = lazyWithRetry(() => import('./pages/legal/TermsAndConditionsPage'));
const OrganizerContractTemplate = lazyWithRetry(() => import('./pages/legal/OrganizerContractTemplate'));
const OrganizerGuidePage = lazyWithRetry(() => import('./pages/help/OrganizerGuidePage'));
const StaffGuidePage = lazyWithRetry(() => import('./pages/help/StaffGuidePage'));
import { TermsAcceptanceModal } from './components/TermsAcceptanceModal';

function LoadingScreen() {
  return <PageLoader text="Verificando sesión…" detail="Estamos preparando tu espacio de trabajo." fullScreen />;
}

function ProtectedRoute({ children, scope, permissions = [], requireStaffSession = false, requireCashless = false }) {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  
  if (scope) {
    const scopes = Array.isArray(scope) ? scope : [scope];
    if (!scopes.includes(user.accessScope)) {
      return <Navigate to={getLandingRoute(user)} replace />;
    }
  }
  
  if (requireStaffSession && !canAccessScanner(user)) return <Navigate to={getLandingRoute(user)} replace />;
  if (requireCashless && !canUseCashless(user)) return <Navigate to={getLandingRoute(user)} replace />;
  if (permissions.length > 0) {
    const isGlobalAdmin = user.accessScope === 'superadmin' || user.accessScope === 'admin';
    if (!isGlobalAdmin && !hasAllPermissions(user.permissions, permissions)) {
      return <Navigate to={getLandingRoute(user)} replace />;
    }
  }

  return children;
}

function LegacyCheckpointsRedirect() {
  const { eventId } = useParams();
  return <Navigate to={`/event/${eventId}/operations/map?panel=checkpoints`} replace />;
}

function PublicEventPageRoute() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  const canManageInformation = ['admin', 'owner', 'superadmin'].includes(user.accessScope);
  const canManageRegistration = canManageInformation || hasAllPermissions(user.permissions, ['event.form.manage']);
  if (!canManageRegistration) return <Navigate to={getLandingRoute(user)} replace />;
  return <PublicEventPageAdmin canManageInformation={canManageInformation} />;
}

function NoAccessScreen() {
  const { logout } = useAuth();
  return (
    <div style={{ padding: '4rem 2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
      <h2 style={{ color: '#1f2937', marginBottom: '1rem' }}>Sin acceso a eventos</h2>
      <p style={{ color: '#4b5563', marginBottom: '2rem' }}>
        Tu cuenta no tiene ningun evento asignado. Por favor, contacta al administrador del sistema.
      </p>
      <button 
        onClick={logout}
        style={{ 
          background: '#ef4444', color: 'white', border: 'none', 
          padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer',
          fontWeight: 500
        }}
      >
        Cerrar Sesion
      </button>
    </div>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <LoginPage />;

  const landingRoute = getLandingRoute(user);
  if (!landingRoute || landingRoute === '/login') {
    return <NoAccessScreen />;
  }

  return <Navigate to={landingRoute} replace />;
}

function RootRoute() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;

  const landingRoute = getLandingRoute(user);
  if (!landingRoute || landingRoute === '/login') {
    return <NoAccessScreen />;
  }

  return <Navigate to={landingRoute} replace />;
}

function EventRouteFallback() {
  const { user } = useAuth();
  const { eventId } = useParams();

  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getLandingRoute({ ...user, eventId })} replace />;
}

function AppRoutes() {
  const { loading, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const backgroundLocation = location.state?.backgroundLocation;

  useEffect(() => {
    setPushNavigationHandler(({ path }) => navigate(path));
    return () => setPushNavigationHandler(null);
  }, [navigate]);

  useEffect(() => {
    if (user) void registerPushNotifications(user).catch(() => {});
  }, [user]);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Suspense fallback={<PageLoader text="Cargando vista…" detail="Estamos preparando esta pantalla." fullScreen />}>
      <TermsAcceptanceModal />
      <Routes location={backgroundLocation || location}>
        <Route path="/public/event/:slug" element={<PublicEventPage />} />
        <Route path="/event-page/:slug" element={<LegacyPublicEventPageRedirect />} />

        <Route path="/login" element={<LoginRoute />} />

        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/cancel-email-change" element={<CancelEmailChangePage />} />

        <Route
          path="/profile/security"
          element={(
            <ProtectedRoute scope={['superadmin', 'admin', 'saas_owner', 'owner', 'staff']}>
              <SecurityProfilePage />
            </ProtectedRoute>
          )}
        />


        {/* Public Legal Routes */}
        <Route path="/legal/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/legal/terms" element={<TermsAndConditionsPage />} />

        <Route
          path="/dashboard"
          element={(
            <ProtectedRoute scope={['superadmin', 'admin']}>
              <SuperAdminPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/settings"
          element={(
            <ProtectedRoute scope={['superadmin', 'admin', 'owner']}>
              <SaaSSettingsLayout />
            </ProtectedRoute>
          )}
        >
          <Route index element={<Navigate to="billing" replace />} />
          <Route path="billing/mp-callback" element={<MercadoPagoCallbackPage />} />
          <Route path="billing" element={<OrgBillingSection />} />
          <Route path="identity" element={<OrgIdentitySection />} />
          <Route path="domain" element={<OrgDomainSection />} />
          <Route path="security" element={<WorkspaceSecurityPage />} />
          <Route path="emergency" element={<WorkspaceSecurityPage />} />
          <Route path="integrations" element={<OrgIntegrationsSection />} />
          <Route path="automations" element={<OrganizationAutomationsSection />} />
        </Route>
        <Route path="/participants" element={<ProtectedRoute scope={['admin', 'owner']}><ParticipantsPage /></ProtectedRoute>} />
        <Route path="/card-templates" element={<ProtectedRoute scope={['admin', 'owner']}><CardTemplatesPage /></ProtectedRoute>} />
        <Route
          path="/superadmin/users"
          element={(
            <ProtectedRoute scope="superadmin">
              <AdminsPage />
            </ProtectedRoute>
          )}
        />

        <Route
          path="/superadmin/events"
          element={(
            <ProtectedRoute scope="superadmin">
              <SuperAdminEventsPage />
            </ProtectedRoute>
          )}
        />

        <Route
          path="/superadmin/audit"
          element={(
            <ProtectedRoute scope="superadmin">
              <AuditLogPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/superadmin/saas"
          element={(
            <ProtectedRoute scope="superadmin">
              <SaaSSuperAdminPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/superadmin/organizations"
          element={(
            <ProtectedRoute scope="superadmin">
              <SaaSSuperAdminPage view="organizations" />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/superadmin/configuration"
          element={(
            <ProtectedRoute scope={['superadmin', 'saas_owner']}>
              <SaaSSuperAdminConfigurationPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/superadmin/reports"
          element={(
            <ProtectedRoute scope="superadmin">
              <SuperadminPlatformDashboardPage />
            </ProtectedRoute>
          )}
        />
        <Route path="/superadmin/finance/incidents" element={<ProtectedRoute scope="superadmin"><SuperadminFinancialIncidentsPage /></ProtectedRoute>} />
        <Route path="/superadmin/finance/commissions" element={<ProtectedRoute scope="superadmin"><CommissionPaymentsPage /></ProtectedRoute>} />
        <Route path="/card-print-history" element={<ProtectedRoute scope={['admin', 'owner']}><CardPrintHistoryPage /></ProtectedRoute>} />
        <Route path="/identity-review" element={<ProtectedRoute scope={['admin', 'owner']}><IdentityReviewPage /></ProtectedRoute>} />
        <Route path="/operations/pending" element={<ProtectedRoute scope={['admin', 'owner', 'superadmin']}><PendingOperationsPage /></ProtectedRoute>} />
        <Route path="/finance/payments" element={<ProtectedRoute scope={['admin', 'owner']}><OrganizationFinancePage /></ProtectedRoute>} />
        <Route
          path="/reports"
          element={(
            <ProtectedRoute scope={['admin', 'owner']}>
              <FinancialDashboardPage />
            </ProtectedRoute>
          )}
        />

        <Route
          path="/event/:eventId"
          element={(
            <ProtectedRoute permissions={['registrations.read']}>
              <EventDashboardPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/reports"
          element={(
            <ProtectedRoute permissions={['event.stats.read']}>
              <FinancialDashboardPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/notifications"
          element={<ProtectedRoute scope={['staff']}><NotificationsPage /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/advanced-analytics"
          element={<ProtectedRoute permissions={['event.stats.read']}><LegacyAdvancedAnalyticsRedirect /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/scanner"
          element={(
            <ProtectedRoute requireStaffSession permissions={['registrations.read']}>
              <StaffScannerPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/attendance-controls"
          element={<ProtectedRoute permissions={['registrations.read']}><LegacyAttendanceControlsRedirect /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/attendance-controls/:controlId/scanner"
          element={<ProtectedRoute requireStaffSession permissions={['registrations.read']}><StaffAttendanceScannerPage /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/forms"
          element={(
            <ProtectedRoute permissions={['event.form.manage']}>
              <LegacyEventFormRedirect />
            </ProtectedRoute>
          )}
        />
        <Route path="/event/:eventId/public-page" element={<PublicEventPageRoute />} />
        <Route
          path="/event/:eventId/cashless"
          element={(
          <ProtectedRoute requireCashless>
              <CashlessRoute />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/audit"
          element={(
            <ProtectedRoute permissions={['audit.read']}>
              <EventAuditLogsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/readiness"
          element={<ProtectedRoute scope={['owner', 'admin', 'superadmin']} permissions={['event.stats.read']}><EventReadinessPage /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/staff"
          element={(
            <ProtectedRoute permissions={['staff.read']}>
              <StaffManagementPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/map"
          element={<LegacyLiveMapRedirect />}
        />
        <Route
          path="/event/:eventId/operations/attendance"
          element={<ProtectedRoute permissions={['registrations.read']}><AttendanceControlsPage embedded /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/operations/*"
          element={(
            <ProtectedRoute>
              <FeatureGate feature={FEATURE_CODES.LIVE_OPERATIONS} title="Operación en vivo" description="Centro de operación en vivo para eventos."><LiveOperationsPage /></FeatureGate>
            </ProtectedRoute>
          )}
        />
        <Route
          path="/event/:eventId/automations"
          element={<ProtectedRoute scope={['admin', 'owner', 'superadmin']}><EventAutomationsPage /></ProtectedRoute>}
        />
        <Route
          path="/event/:eventId/checkpoints"
          element={<LegacyCheckpointsRedirect />}
        />
        <Route
          path="/event/:eventId/settings"
          element={(
            <ProtectedRoute scope={['admin', 'superadmin', 'owner']}>
              <ConfigurationPage />
            </ProtectedRoute>
          )}
        />

        {/* Protected Help/Legal Routes */}
        <Route path="/help/organizer-guide" element={<ProtectedRoute scope={['admin', 'superadmin', 'owner']}><OrganizerGuidePage /></ProtectedRoute>} />
        <Route path="/help/staff-guide" element={<ProtectedRoute><StaffGuidePage /></ProtectedRoute>} />
        <Route path="/legal/contract-template" element={<ProtectedRoute scope={['superadmin']}><OrganizerContractTemplate /></ProtectedRoute>} />

        <Route
          path="/"
          element={<RootRoute />}
        />

        <Route path="*" element={<EventRouteFallback />} />
      </Routes>
      {backgroundLocation && (
        <Routes>
          <Route
            path="/profile/security"
            element={(
              <ProtectedRoute scope={['superadmin', 'admin', 'saas_owner', 'owner', 'staff']}>
                <SecurityProfilePage onClose={() => navigate(-1)} />
              </ProtectedRoute>
            )}
          />
        </Routes>
      )}
      {user && ['admin', 'owner'].includes(user.accessScope) && <OrganizationSupportWidget />}
    </Suspense>
  );
}

import { HelmetProvider } from 'react-helmet-async';
import { OnboardingProvider } from './context/OnboardingContext';
import OnboardingWelcomeModal from './components/onboarding/OnboardingWelcomeModal';
import OnboardingOverlay from './components/onboarding/OnboardingOverlay';

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <OnboardingProvider>
            <ToastProvider>
              <ConfirmProvider>
                <SessionTimeout timeout={19 * 60 * 1000} />
                <NotificationProvider>
                  <AppRoutes />
                </NotificationProvider>
                <OnboardingWelcomeModal />
                <OnboardingOverlay />
              </ConfirmProvider>
            </ToastProvider>
          </OnboardingProvider>
        </AuthProvider>
      </BrowserRouter>
    </HelmetProvider>
  );
}
// Vite HMR Cache Bust: 2026-07-22
