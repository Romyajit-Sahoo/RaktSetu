import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { checkHealth } from '../services/api';

/**
 * Home screen shell (A1 in UI_UX.md): one prominent "I need blood" action and simple secondary routes.
 */
export function HomePage() {
  const { t } = useTranslation();
  const [healthState, setHealthState] = useState('checking');

  useEffect(() => {
    let active = true;
    checkHealth()
      .then(() => {
        if (active) setHealthState('online');
      })
      .catch(() => {
        if (active) setHealthState('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const statusText =
    healthState === 'checking'
      ? t('home.checkingStatus')
      : healthState === 'online'
        ? t('home.backendOnline')
        : t('home.backendOffline');

  const statusColorClass =
    healthState === 'online'
      ? 'bg-status-success/10 text-status-success border-status-success/30'
      : healthState === 'offline'
        ? 'bg-status-offline/10 text-status-offline border-status-offline/30'
        : 'bg-surface-card text-ink-secondary border-ink/15';

  return (
    <section className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-title text-ink">{t('home.question')}</h1>
      </div>

      <Link
        to="/request"
        className="w-full min-h-[96px] rounded-btn bg-brand-red hover:bg-brand-red-dark text-white px-5 py-4 flex flex-col items-center justify-center gap-1 text-center shadow-sm transition-colors no-underline"
      >
        <span className="inline-flex items-center gap-3 text-btn">
          <span aria-hidden="true" className="text-3xl">
            🩸
          </span>
          <span>{t('home.needBlood')}</span>
        </span>
        <span className="text-helper font-normal text-white/90">{t('home.needBloodSub')}</span>
      </Link>

      <nav aria-label={t('app.tagline')} className="space-y-3">
        <Link
          to="/banks"
          className="w-full min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-body px-4 flex items-center gap-3 border border-ink/15 no-underline"
        >
          <span aria-hidden="true" className="text-2xl">
            🔎
          </span>
          <span>{t('home.findBanks')}</span>
        </Link>

        <Link
          to="/track"
          className="w-full min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-body px-4 flex items-center gap-3 border border-ink/15 no-underline"
        >
          <span aria-hidden="true" className="text-2xl">
            📍
          </span>
          <span>{t('home.trackRequest')}</span>
        </Link>

        <Link
          to="/donor"
          className="w-full min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-body px-4 flex items-center gap-3 border border-ink/15 no-underline"
        >
          <span aria-hidden="true" className="text-2xl">
            ❤️
          </span>
          <span>{t('home.becomeDonor')}</span>
        </Link>
      </nav>

      <div className="pt-2 flex flex-col items-center gap-3">
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-helper ${statusColorClass}`}
        >
          <span aria-hidden="true">
            {healthState === 'online' ? '🟢' : healthState === 'offline' ? '🟠' : '⏳'}
          </span>
          <span>
            {t('home.systemStatus')}: {statusText}
          </span>
        </div>

        <Link
          to="/login"
          className="text-helper text-status-info underline min-h-touch inline-flex items-center"
        >
          {t('nav.staffLogin')}
        </Link>
      </div>
    </section>
  );
}

export default HomePage;
