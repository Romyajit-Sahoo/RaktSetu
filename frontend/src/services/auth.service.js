import api from './api';
import { clearAuthSession, setAuthSession } from '../utils/authStorage';

/**
 * Signs in a donor or staff user and persists tokens + non-PII metadata.
 * @param {{ phone: string, password: string }} credentials
 * @returns {Promise<{ accessToken: string, refreshToken?: string, role: string, user?: object }>}
 */
export async function loginUser({ phone, password }) {
  const data = await api.post(
    '/auth/login',
    { phone: phone.trim(), password },
    { skipAuthRefresh: true }
  );

  const role = data.role || data.user?.role;
  setAuthSession({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    role,
    user: data.user,
  });

  return { ...data, role };
}

/**
 * Registers a donor or pending staff account.
 * @param {{ name: string, phone: string, password: string, role: 'donor' | 'coordinator' | 'bloodbank' }} payload
 * @returns {Promise<{ userId: string, role: string, status: string }>}
 */
export async function registerUser({ name, phone, password, role }) {
  return api.post(
    '/auth/register',
    {
      name: name.trim(),
      phone: phone.trim(),
      password,
      role,
    },
    { skipAuthRefresh: true }
  );
}

/**
 * Signs out the current user by clearing persisted session tokens.
 */
export function logoutUser() {
  clearAuthSession();
}
