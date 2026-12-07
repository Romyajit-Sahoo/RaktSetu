const AUTH_STORAGE_KEY = 'raktasetu_auth';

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
 * Persists the authentication session to localStorage.
 * @param {{ accessToken: string, refreshToken?: string, role: string, user?: object }} session
 */
export function setAuthSession(session) {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

/**
 * Clears the stored authentication session.
 */
export function clearAuthSession() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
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
 * Returns the active user role, or null if not signed in.
 * @returns {string | null}
 */
export function getUserRole() {
  const session = getAuthSession();
  return session?.role || null;
}
