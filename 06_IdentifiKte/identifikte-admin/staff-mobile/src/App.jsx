import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LocationProvider } from './context/LocationContext';
import { NotificationProvider } from './context/NotificationContext';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ScannerPage = lazy(() => import('./pages/ScannerPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const StaffMapPage = lazy(() => import('./pages/StaffMapPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const IncidentsPage = lazy(() => import('./pages/IncidentsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="boot-screen">Cargando...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'staff') {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Suspense fallback={<div className="boot-screen">Cargando...</div>}>
      <Routes>
        <Route
          path="/login"
          element={user?.role === 'staff' ? <Navigate to={`/event/${user.eventId}`} replace /> : <LoginPage />}
        />
        <Route
          path="/event/:eventId"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/event/:eventId/scanner"
          element={
            <ProtectedRoute>
              <ScannerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/event/:eventId/search"
          element={
            <ProtectedRoute>
              <SearchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/event/:eventId/history"
          element={
            <ProtectedRoute>
              <HistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/event/:eventId/map"
          element={
            <ProtectedRoute>
              <StaffMapPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/event/:eventId/incidents"
          element={
            <ProtectedRoute>
              <IncidentsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/event/:eventId/incidents/:incidentId" element={<ProtectedRoute><IncidentsPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/"
          element={<Navigate to={user?.role === 'staff' ? `/event/${user.eventId}` : '/login'} replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <LocationProvider>
            <NotificationProvider>
              <AppRoutes />
            </NotificationProvider>
          </LocationProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
