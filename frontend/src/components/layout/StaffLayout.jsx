import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import { logoutUser } from '../../services/auth.service';

const CONNECTION_BADGES = {
  connected: {
    icon: '🟢',
    labelKey: 'staff.liveConnected',
    classes: 'bg-status-success/15 text-status-success border-status-success/30',
  },
  reconnecting: {
    icon: '🟠',
    labelKey: 'staff.liveReconnecting',
    classes: 'bg-status-offline/15 text-status-offline border-status-offline/30',
  },
  connecting: {
    icon: '⏳',
    labelKey: 'staff.liveConnecting',
    classes: 'bg-surface-card text-ink-secondary border-ink/15',
  },
  disconnected: {
    icon: '⚪',
    labelKey: 'staff.liveOffline',
    classes: 'bg-surface-card text-ink-secondary border-ink/15',
  },
};

/**
 * Responsive desktop-first staff shell (sidebar on desktop, bottom bar on mobile).
 */
export function StaffLayout({ title, navItems = [], connectionState = 'disconnected', children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const badge = CONNECTION_BADGES[connectionState] || CONNECTION_BADGES.disconnected;

  const handleSignOut = () => {
    logoutUser();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-surface text-ink pb-20 md:pb-0">
      <aside className="hidden md:flex md:w-60 md:flex-col border-r border-ink/10 bg-surface-card p-4 space-y-6 shrink-0">
        <Link to="/" className="inline-flex items-center gap-2 font-bold text-ink no-underline">
          <span aria-hidden="true" className="text-2xl">
            🩸
          </span>
          <span className="text-lg">{t('app.shortName')}</span>
        </Link>

        <nav aria-label={title} className="space-y-2 flex-1">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`min-h-touch rounded-btn px-3 flex items-center gap-2 font-semibold text-helper no-underline ${
                item.active
                  ? 'bg-brand-red text-white'
                  : 'text-ink hover:bg-black/5 bg-surface border border-ink/10'
              }`}
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleSignOut}
          className="min-h-btn w-full rounded-btn border border-ink/20 bg-surface hover:bg-black/5 text-ink font-semibold text-helper px-3"
        >
          {t('auth.signOut')}
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-ink/10 bg-surface sticky top-0 z-10">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-title text-ink truncate">{title}</h1>
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${badge.classes}`}
              >
                <span aria-hidden="true">{badge.icon}</span>
                <span>{t(badge.labelKey)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <button
                type="button"
                onClick={handleSignOut}
                className="md:hidden min-h-touch px-3 rounded-btn border border-ink/20 bg-surface-card text-ink font-semibold text-helper"
              >
                {t('auth.signOut')}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">{children}</main>
      </div>

      {navItems.length > 0 && (
        <nav
          aria-label={title}
          className="md:hidden fixed bottom-0 inset-x-0 border-t border-ink/15 bg-surface px-4 py-2 flex items-center justify-around gap-2 z-10"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex-1 min-h-touch rounded-btn px-3 flex items-center justify-center gap-2 font-semibold text-helper no-underline ${
                item.active ? 'bg-brand-red text-white' : 'bg-surface-card text-ink'
              }`}
            >
              {item.icon && <span aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

export default StaffLayout;
