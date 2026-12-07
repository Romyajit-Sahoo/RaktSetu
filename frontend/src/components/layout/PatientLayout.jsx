import { useCallback, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import AudioButton from '../voice/AudioButton';
import { PatientFrameContext } from '../../hooks/usePatientFrame';

/**
 * Global mobile-first screen frame for patient and public screens (UI_UX.md section 4).
 */
export function PatientLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [showHelp, setShowHelp] = useState(false);
  const [screenAudioText, setScreenAudioText] = useState('');

  const isHome = location.pathname === '/';
  const defaultAudioText = isHome
    ? `${t('home.question')} ${t('home.needBlood')}`
    : t('app.tagline');

  const openHelp = useCallback(() => setShowHelp(true), []);

  const frameValue = useMemo(
    () => ({
      setScreenAudioText,
      openHelp,
    }),
    [openHelp]
  );

  return (
    <PatientFrameContext.Provider value={frameValue}>
      <div className="min-h-screen flex flex-col bg-surface text-ink">
        <header className="border-b border-ink/10 bg-surface sticky top-0 z-10">
          <div className="max-w-[480px] mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {!isHome && (
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  aria-label={t('nav.back')}
                  className="min-h-touch min-w-touch inline-flex items-center justify-center rounded-btn bg-surface-card text-ink font-bold hover:bg-black/10"
                >
                  <span aria-hidden="true">←</span>
                </button>
              )}
              <Link
                to="/"
                className="inline-flex items-center gap-2 font-bold text-ink no-underline min-h-touch"
              >
                <span aria-hidden="true" className="text-2xl">
                  🩸
                </span>
                <span className="text-lg truncate">{t('app.shortName')}</span>
              </Link>
            </div>
            <LanguageSwitcher />
          </div>
        </header>

        <main className="flex-1 w-full max-w-[480px] mx-auto px-4 py-6">
          <Outlet />
        </main>

        {showHelp && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-dialog-title"
            className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 px-4"
          >
            <div className="w-full max-w-[440px] rounded-btn bg-surface p-6 shadow-lg border border-ink/10 space-y-4">
              <h2 id="help-dialog-title" className="text-title text-ink">
                {t('common.helpTitle')}
              </h2>
              <p className="text-body text-ink-secondary">{t('common.helpMessage')}</p>
              <a
                href="tel:104"
                className="w-full min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink text-btn border border-ink/20 inline-flex items-center justify-center gap-2 no-underline px-4"
              >
                <span aria-hidden="true">📞</span>
                <span>{t('common.callHelpline')}</span>
              </a>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn px-4"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}

        <footer className="border-t border-ink/10 bg-surface">
          <div className="max-w-[480px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <AudioButton
              text={screenAudioText || defaultAudioText}
              label={t('nav.listen')}
              className="flex-1"
            />
            <button
              type="button"
              onClick={openHelp}
              className="flex-1 min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-body inline-flex items-center justify-center gap-2 border border-ink/15"
            >
              <span aria-hidden="true">❓</span>
              <span>{t('nav.help')}</span>
            </button>
          </div>
        </footer>
      </div>
    </PatientFrameContext.Provider>
  );
}

export default PatientLayout;
