import { useTranslation } from 'react-i18next';

/**
 * Phase 1 route shell for live request tracking (/track and /track/:token).
 */
export function TrackPage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4">
      <h1 className="text-title text-ink">{t('routes.track.title')}</h1>
      <p className="text-body text-ink-secondary">{t('routes.track.subtitle')}</p>
      <div className="rounded-btn bg-surface-card p-4 border border-ink/10">
        <p className="text-helper text-ink-secondary">{t('routes.track.phaseNote')}</p>
      </div>
    </section>
  );
}

export default TrackPage;
