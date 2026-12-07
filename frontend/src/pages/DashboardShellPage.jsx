import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/ui/LanguageSwitcher';
import { logoutUser } from '../services/auth.service';
import { getAuthSession } from '../utils/authStorage';

/**
 * Shared protected dashboard shell for /donor, /coordinator, /bloodbank, and /admin.
 */
export function DashboardShellPage({ roleKey }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = getAuthSession();

  const handleSignOut = () => {
    logoutUser();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="border-b border-ink/10 bg-surface">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 font-bold text-ink no-underline">
            <span aria-hidden="true" className="text-2xl">
              🩸
            </span>
            <span>{t('app.shortName')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-touch px-4 rounded-btn border border-ink/20 bg-surface-card hover:bg-black/5 text-ink font-semibold text-helper"
            >
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block rounded-full bg-status-info/10 text-status-info px-3 py-1 text-helper font-semibold">
            {t('common.protectedNotice')}
          </span>
          {session?.role && (
            <span className="inline-block rounded-full bg-surface-card border border-ink/15 text-ink px-3 py-1 text-helper font-semibold">
              {t('auth.signedInRole')}: {t(`auth.roles.${session.role}`)}
            </span>
          )}
        </div>
        <h1 className="text-title text-ink">{t(`routes.${roleKey}.title`)}</h1>
        <p className="text-body text-ink-secondary">{t(`routes.${roleKey}.subtitle`)}</p>
        <Link
          to="/"
          className="inline-flex items-center justify-center min-h-btn px-5 rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold border border-ink/15 no-underline"
        >
          {t('routes.notFound.goHome')}
        </Link>
      </main>
    </div>
  );
}

export default DashboardShellPage;
