import { useTranslation } from 'react-i18next';

/**
 * Phase 1 route shell for donor and staff login (/login).
 */
export function LoginPage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4">
      <h1 className="text-title text-ink">{t('routes.login.title')}</h1>
      <p className="text-body text-ink-secondary">{t('routes.login.subtitle')}</p>
      <div className="rounded-btn bg-surface-card p-4 border border-ink/10 space-y-2">
        <p className="text-helper font-semibold text-ink">{t('routes.login.roleNotice')}</p>
        <p className="text-helper text-ink-secondary">{t('routes.login.phaseNote')}</p>
      </div>
    </section>
  );
}

export default LoginPage;
