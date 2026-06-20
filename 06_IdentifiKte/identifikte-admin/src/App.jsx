import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SuperAdminPage from './pages/SuperAdminPage';
import AuditLogPage from './pages/AuditLogPage';
import EventDashboardPage from './pages/EventDashboardPage';
import FinancialDashboardPage from './pages/FinancialDashboardPage';
import EventFormBuilderPage from './pages/EventFormBuilderPage';
import StaffManagementPage from './pages/StaffManagementPage';
import OperationalMapPage from './pages/OperationalMapPage';
import StaffScannerPage from './pages/StaffScannerPage';
import PublicEventPage from './pages/PublicEventPage';
import { ToastProvider } from './context/ToastContext';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/public/event/:slug" element={<PublicEventPage />} />

      <Route path="/login" element={
        user
          ? <Navigate to={user.role === 'superadmin' ? '/superadmin' : `/event/${user.eventId}`} replace />
          : <LoginPage />
      } />

      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

      <Route path="/superadmin" element={
        <ProtectedRoute roles={['superadmin']}>
          <SuperAdminPage />
        </ProtectedRoute>
      } />
      <Route path="/superadmin/audit" element={
        <ProtectedRoute roles={['superadmin']}>
          <AuditLogPage />
        </ProtectedRoute>
      } />
      <Route path="/superadmin/reports" element={
        <ProtectedRoute roles={['superadmin']}>
          <FinancialDashboardPage />
        </ProtectedRoute>
      } />

      <Route path="/event/:eventId" element={
        <ProtectedRoute roles={['superadmin', 'admin', 'staff']}>
          <EventDashboardPage />
        </ProtectedRoute>
      } />
      <Route path="/event/:eventId/reports" element={
        <ProtectedRoute roles={['superadmin', 'admin', 'staff']}>
          <FinancialDashboardPage />
        </ProtectedRoute>
      } />

      <Route path="/event/:eventId/scanner" element={
        <ProtectedRoute roles={['staff']}>
          <StaffScannerPage />
        </ProtectedRoute>
      } />

      <Route path="/event/:eventId/forms" element={
        <ProtectedRoute roles={['superadmin', 'admin']}>
          <EventFormBuilderPage />
        </ProtectedRoute>
      } />
      
      <Route path="/event/:eventId/staff" element={
        <ProtectedRoute roles={['superadmin', 'admin', 'staff']}>
          <StaffManagementPage />
        </ProtectedRoute>
      } />

      <Route path="/event/:eventId/map" element={
        <ProtectedRoute roles={['superadmin', 'admin']}>
          <OperationalMapPage />
        </ProtectedRoute>
      } />

      <Route path="/" element={
        user
          ? (
            <Navigate
              to={user.role === 'superadmin'
                ? '/superadmin'
                : user.role === 'staff'
                  ? `/event/${user.eventId}/scanner`
                  : `/event/${user.eventId}`}
              replace
            />
          )
          : <Navigate to="/login" replace />
      } />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
