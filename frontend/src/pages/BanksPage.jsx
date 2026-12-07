import { useTranslation } from 'react-i18next';

/**
 * Phase 1 route shell for public blood-bank search (/banks).
 */
export function BanksPage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4">
      <h1 className="text-title text-ink">{t('routes.banks.title')}</h1>
      <p className="text-body text-ink-secondary">{t('routes.banks.subtitle')}</p>
      <div className="rounded-btn bg-status-warning/20 p-4 border border-status-warning text-ink">
        <p className="text-helper font-semibold">{t('routes.banks.reportedNote')}</p>
      </div>
      <div className="rounded-btn bg-surface-card p-4 border border-ink/10">
        <p className="text-helper text-ink-secondary">{t('routes.banks.phaseNote')}</p>
      </div>
    </section>
  );
}

export default BanksPage;
