import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AUTH_STATUS } from './context/authStatus';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { NetworkStatus } from './components/ui/NetworkStatus';

const Splash = lazy(() => import('./pages/Splash'));
const Login = lazy(() => import('./pages/Login'));
const MagicLogin = lazy(() => import('./pages/MagicLogin'));
const Registro = lazy(() => import('./pages/Registro'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const Home = lazy(() => import('./pages/Home'));
const Wallet = lazy(() => import('./pages/Wallet'));
const EventDetail = lazy(() => import('./pages/EventDetail'));
const Payments = lazy(() => import('./pages/Payments'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const Help = lazy(() => import('./pages/Help'));
const Notifications = lazy(() => import('./pages/Notifications'));
const TransferAccept = lazy(() => import('./pages/TransferAccept'));
const OfflineWallet = lazy(() => import('./pages/OfflineWallet'));
const Cards = lazy(() => import('./pages/Cards'));
const IdentityLink = lazy(() => import('./pages/IdentityLink'));
const ExploreEvents = lazy(() => import('./pages/ExploreEvents'));

export function ProtectedRoute({ children }) {
  const { user, status } = useAuth();
  
  if (status === AUTH_STATUS.INITIALIZING) {
    return <Splash />;
  }
  
  if (status !== AUTH_STATUS.AUTHENTICATED || !user) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
}

function AppRoutes() {
  const { user, status } = useAuth();
  const initializing = status === AUTH_STATUS.INITIALIZING;
  const authenticated = status === AUTH_STATUS.AUTHENTICATED && Boolean(user);

  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/splash" element={<Splash />} />
        <Route path="/login" element={initializing ? <Splash /> : authenticated ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/forgot-password" element={initializing ? <Splash /> : authenticated ? <Navigate to="/" replace /> : <ForgotPassword />} />
        <Route path="/magic-login" element={<MagicLogin />} />
        <Route path="/identity-link" element={<IdentityLink />} />
        <Route path="/explore" element={<ExploreEvents />} />
        <Route path="/registro" element={initializing ? <Splash /> : authenticated ? <Navigate to="/" replace /> : <Registro />} />
        <Route path="/wallet/offline" element={<ProtectedRoute><OfflineWallet /></ProtectedRoute>} />
        {/* Public — no auth required, recipient accepts transfer link */}
        <Route path="/transfer/accept" element={<TransferAccept />} />
        
        <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
        <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
        <Route path="/cards" element={<ProtectedRoute><Cards /></ProtectedRoute>} />
        
        <Route path="/events/:id" element={<ProtectedRoute><EventDetail /></ProtectedRoute>} />
        
        <Route path="/payments" element={<ProtectedRoute><Payments /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/help" element={<ProtectedRoute><Help /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <NetworkStatus />
      <HelmetProvider>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </HelmetProvider>
    </ErrorBoundary>
  );
}

export default App;
