import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { checkHealth } from '../services/api';
import { hasSavedLanguage, SUPPORTED_LANGUAGES } from '../i18n';
import { usePatientFrame } from '../hooks/usePatientFrame';

/**
 * Home screen (A1 + first-time A2 language prompt in UI_UX.md).
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const [healthState, setHealthState] = useState('checking');
  const [showLanguagePrompt, setShowLanguagePrompt] = useState(() => !hasSavedLanguage());

  usePatientFrame(`${t('home.question')} ${t('home.needBlood')}`);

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

  const handleFirstLanguagePick = (code) => {
    i18n.changeLanguage(code);
    setShowLanguagePrompt(false);
  };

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
      {showLanguagePrompt && (
        <div
          role="region"
          aria-label={t('home.chooseLanguageTitle')}
          className="rounded-btn border border-ink/20 bg-surface-card p-4 space-y-3"
        >
          <p className="text-body font-bold text-ink text-center">
            {t('home.chooseLanguageTitle')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                lang={lang.code}
                onClick={() => handleFirstLanguagePick(lang.code)}
                className="min-h-btn rounded-btn border border-ink/20 bg-surface hover:bg-brand-red hover:text-white text-ink font-bold text-body px-2 transition-colors"
              >
                {lang.nativeName}
              </button>
            ))}
          </div>
        </div>
      )}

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
