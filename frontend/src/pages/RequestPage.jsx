import { useTranslation } from 'react-i18next';

/**
 * Phase 1 route shell for patient blood request flow (/request).
 */
export function RequestPage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4">
      <h1 className="text-title text-ink">{t('routes.request.title')}</h1>
      <p className="text-body text-ink-secondary">{t('routes.request.subtitle')}</p>
      <div className="rounded-btn bg-surface-card p-4 border border-ink/10">
        <p className="text-helper text-ink-secondary">{t('routes.request.phaseNote')}</p>
      </div>
    </section>
  );
}

export default RequestPage;
