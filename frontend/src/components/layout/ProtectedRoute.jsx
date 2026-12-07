import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getAuthSession } from '../../utils/authStorage';

/**
 * Route guard shell for role-protected dashboards (/donor, /coordinator, /bloodbank, /admin).
 * Redirects unauthenticated or unauthorized users to /login.
 */
export function ProtectedRoute({ allowedRoles = [] }) {
  const location = useLocation();
  const session = getAuthSession();

  if (!session?.accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
    return <Navigate to="/login" replace state={{ from: location, reason: 'forbidden' }} />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
