import { BrowserRouter, Route, Routes } from 'react-router-dom';
import PatientLayout from './components/layout/PatientLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import HomePage from './pages/HomePage';
import RequestPage from './pages/RequestPage';
import TrackPage from './pages/TrackPage';
import BanksPage from './pages/BanksPage';
import LoginPage from './pages/LoginPage';
import DashboardShellPage from './pages/DashboardShellPage';
import NotFoundPage from './pages/NotFoundPage';

/**
 * Application route tree separating public patient routes and role-protected dashboards.
 */
export function AppRoutes() {
  return (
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
        <Route path="/donor" element={<DashboardShellPage roleKey="donor" />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['coordinator']} />}>
        <Route path="/coordinator" element={<DashboardShellPage roleKey="coordinator" />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['bloodbank']} />}>
        <Route path="/bloodbank" element={<DashboardShellPage roleKey="bloodbank" />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin" element={<DashboardShellPage roleKey="admin" />} />
      </Route>
    </Routes>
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
