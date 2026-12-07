import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PatientLayout from './components/layout/PatientLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import HomePage from './pages/HomePage';
import RequestPage from './pages/RequestPage';
import TrackPage from './pages/TrackPage';
import BanksPage from './pages/BanksPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import { SESSION_EXPIRED_EVENT } from './utils/authStorage';

// Lazy-load staff & donor dashboards so public patient flows stay lightweight (UI_UX.md section 31).
const CoordinatorDashboard = lazy(() => import('./features/hospital/CoordinatorDashboard'));
const RequestDetailView = lazy(() => import('./features/hospital/RequestDetailView'));
const DonorDashboard = lazy(() => import('./features/donor/DonorDashboard'));
const BloodBankDashboard = lazy(() => import('./features/bloodbank/BloodBankDashboard'));
const AdminDashboard = lazy(() => import('./features/admin/AdminDashboard'));

function DashboardLoader() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="min-h-screen flex items-center justify-center bg-surface text-ink text-body"
    >
      {t('common.loading')}
    </div>
  );
}

function SessionExpiryListener() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleExpired = () => {
      navigate('/login', { replace: true, state: { reason: 'session_expired' } });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    };
  }, [navigate]);

  return null;
}

/**
 * Application route tree separating public patient routes and lazy-loaded role-protected dashboards.
 */
export function AppRoutes() {
  return (
    <>
      <SessionExpiryListener />
      <Routes>
        <Route element={<PatientLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/request" element={<RequestPage />} />
          <Route path="/track" element={<TrackPage />} />
          <Route path="/track/:token" element={<TrackPage />} />
          <Route path="/banks" element={<BanksPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['donor']} />}>
          <Route
            path="/donor"
            element={
              <Suspense fallback={<DashboardLoader />}>
                <DonorDashboard />
              </Suspense>
            }
          />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['coordinator']} />}>
          <Route
            path="/coordinator"
            element={
              <Suspense fallback={<DashboardLoader />}>
                <CoordinatorDashboard />
              </Suspense>
            }
          />
          <Route
            path="/coordinator/requests/:id"
            element={
              <Suspense fallback={<DashboardLoader />}>
                <RequestDetailView />
              </Suspense>
            }
          />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['bloodbank']} />}>
          <Route
            path="/bloodbank"
            element={
              <Suspense fallback={<DashboardLoader />}>
                <BloodBankDashboard />
              </Suspense>
            }
          />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route
            path="/admin"
            element={
              <Suspense fallback={<DashboardLoader />}>
                <AdminDashboard />
              </Suspense>
            }
          />
        </Route>
      </Routes>
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
