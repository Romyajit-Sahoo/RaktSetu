const AUTH_STORAGE_KEY = 'raktasetu_auth';
export const SESSION_EXPIRED_EVENT = 'raktasetu:session-expired';

export const ROLE_DASHBOARD_PATHS = {
  donor: '/donor',
  coordinator: '/coordinator',
  bloodbank: '/bloodbank',
  admin: '/admin',
};

/**
 * Returns the dashboard route path for a given user role.
 * @param {string | null | undefined} role
 * @returns {string}
 */
export function getRoleDashboardPath(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/login';
}

/**
 * Picks only non-PII metadata from a user object before storing client-side.
 * @param {object | null | undefined} user
 * @param {string | undefined} fallbackRole
 * @returns {{ id?: string, role?: string, hospitalId?: string | null, bloodBankId?: string | null }}
 */
function sanitizeUserMetadata(user, fallbackRole) {
  if (!user || typeof user !== 'object') {
    return fallbackRole ? { role: fallbackRole } : {};
  }
  return {
    id: user.id || user._id,
    role: user.role || fallbackRole,
    hospitalId: user.hospitalId ?? null,
    bloodBankId: user.bloodBankId ?? null,
  };
}

/**
 * Reads the persisted authentication session from localStorage.
 * @returns {{ accessToken?: string, refreshToken?: string, role?: string, user?: object } | null}
 */
export function getAuthSession() {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Persists the authentication session (tokens + non-PII user metadata) to localStorage.
 * @param {{ accessToken: string, refreshToken?: string, role: string, user?: object }} session
 */
export function setAuthSession(session) {
  const safeSession = {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken || null,
    role: session.role || session.user?.role || null,
    user: sanitizeUserMetadata(session.user, session.role),
  };
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(safeSession));
}

/**
 * Updates only the access token after a successful refresh.
 * @param {string} accessToken
 */
export function updateAccessToken(accessToken) {
  const current = getAuthSession();
  if (!current) return;
  window.localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      ...current,
      accessToken,
    })
  );
}

/**
 * Clears the stored authentication session.
 */
export function clearAuthSession() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}

/**
 * Dispatches a browser event so the router can redirect to /login on expired sessions.
 */
export function notifySessionExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }
}

/**
 * Returns the active JWT access token, or null if not signed in.
 * @returns {string | null}
 */
export function getAccessToken() {
  const session = getAuthSession();
  return session?.accessToken || null;
}

/**
 * Returns the active JWT refresh token, or null if unavailable.
 * @returns {string | null}
 */
export function getRefreshToken() {
  const session = getAuthSession();
  return session?.refreshToken || null;
}

/**
 * Returns the active user role, or null if not signed in.
 * @returns {string | null}
 */
export function getUserRole() {
  const session = getAuthSession();
  return session?.role || null;
}
