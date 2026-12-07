import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getAuthSession, getRoleDashboardPath } from '../../utils/authStorage';

/**
 * Route guard shell for role-protected dashboards (/donor, /coordinator, /bloodbank, /admin).
 * Redirects unauthenticated users to /login and wrong-role users to their own dashboard.
 */
export function ProtectedRoute({ allowedRoles = [] }) {
  const location = useLocation();
  const session = getAuthSession();

  if (!session?.accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
    const ownDashboard = getRoleDashboardPath(session.role);
    const fallback = ownDashboard !== location.pathname ? ownDashboard : '/login';
    return <Navigate to={fallback} replace state={{ from: location, reason: 'forbidden' }} />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
