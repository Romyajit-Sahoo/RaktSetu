import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { loginUser, registerUser } from '../services/auth.service';
import { getRoleDashboardPath } from '../utils/authStorage';
import { getErrorMessage, normalizeApiError } from '../utils/errorHandler';

const REGISTER_ROLES = ['donor', 'coordinator', 'bloodbank'];

/**
 * Staff and donor login + registration page (/login).
 * Patients do not need an account to request or track blood.
 */
export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('donor');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    location.state?.reason === 'session_expired' ? t('auth.sessionExpired') : ''
  );
  const [statusMessage, setStatusMessage] = useState('');

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const trimmedPhone = phone.trim();
    if (trimmedPhone.length < 6) {
      setErrorMessage(t('auth.validationPhone'));
      return;
    }
    if (!password) {
      setErrorMessage(t('auth.validationPassword'));
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginUser({ phone: trimmedPhone, password });
      const targetPath = getRoleDashboardPath(result.role);
      navigate(targetPath, { replace: true });
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'FORBIDDEN') {
        setErrorMessage(t('auth.loginForbidden'));
      } else {
        setErrorMessage(getErrorMessage(normalized, t));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMessage(t('auth.validationName'));
      return;
    }
    if (trimmedPhone.length < 10) {
      setErrorMessage(t('auth.validationPhone'));
      return;
    }
    if (password.length < 8) {
      setErrorMessage(t('auth.validationPasswordMin'));
      return;
    }

    setSubmitting(true);
    try {
      const created = await registerUser({
        name: trimmedName,
        phone: trimmedPhone,
        password,
        role,
      });
      setMode('login');
      setPassword('');
      setStatusMessage(
        created?.status === 'pending'
          ? t('auth.registerPendingSuccess')
          : t('auth.registerDonorSuccess')
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-title text-ink">{t('routes.login.title')}</h1>
        <p className="text-body text-ink-secondary">{t('routes.login.subtitle')}</p>
      </div>

      <div className="rounded-btn bg-surface-card p-3 border border-ink/15">
        <p className="text-helper font-semibold text-ink">{t('routes.login.roleNotice')}</p>
      </div>

      <div
        role="tablist"
        aria-label={t('routes.login.title')}
        className="grid grid-cols-2 gap-2 rounded-btn bg-surface-card p-1 border border-ink/15"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => switchMode('login')}
          className={`min-h-touch rounded-lg font-semibold text-body transition-colors ${
            mode === 'login' ? 'bg-brand-red text-white' : 'text-ink hover:bg-black/5'
          }`}
        >
          {t('auth.signInTab')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => switchMode('register')}
          className={`min-h-touch rounded-lg font-semibold text-body transition-colors ${
            mode === 'register' ? 'bg-brand-red text-white' : 'text-ink hover:bg-black/5'
          }`}
        >
          {t('auth.registerTab')}
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-btn border border-status-success bg-status-success/10 p-4 text-body text-ink"
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
        >
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={mode === 'login' ? handleLoginSubmit : handleRegisterSubmit}
        noValidate
        className="space-y-4"
      >
        {mode === 'register' && (
          <>
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="block text-body font-semibold text-ink">
                {t('auth.nameLabel')}
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('auth.namePlaceholder')}
                className="w-full min-h-btn rounded-btn border border-ink/30 bg-surface px-4 text-body text-ink"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-role" className="block text-body font-semibold text-ink">
                {t('auth.roleLabel')}
              </label>
              <select
                id="auth-role"
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full min-h-btn rounded-btn border border-ink/30 bg-surface px-4 text-body text-ink"
              >
                {REGISTER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`auth.roles.${r}`)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <label htmlFor="auth-phone" className="block text-body font-semibold text-ink">
            {t('auth.phoneLabel')}
          </label>
          <input
            id="auth-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('auth.phonePlaceholder')}
            className="w-full min-h-btn rounded-btn border border-ink/30 bg-surface px-4 text-body text-ink"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="auth-password" className="block text-body font-semibold text-ink">
            {t('auth.passwordLabel')}
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('auth.passwordPlaceholder')}
            className="w-full min-h-btn rounded-btn border border-ink/30 bg-surface px-4 text-body text-ink"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark disabled:opacity-60 text-white text-btn px-5 transition-colors"
        >
          {mode === 'login'
            ? submitting
              ? t('auth.signingIn')
              : t('auth.signInButton')
            : submitting
              ? t('auth.registering')
              : t('auth.registerButton')}
        </button>
      </form>
    </section>
  );
}

export default LoginPage;
