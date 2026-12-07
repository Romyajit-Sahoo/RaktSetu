import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * Fallback page for unmatched routes.
 */
export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <section className="space-y-4 text-center">
      <h1 className="text-title text-ink">{t('routes.notFound.title')}</h1>
      <p className="text-body text-ink-secondary">{t('routes.notFound.message')}</p>
      <Link
        to="/"
        className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn inline-flex items-center justify-center px-4 no-underline"
      >
        {t('routes.notFound.goHome')}
      </Link>
    </section>
  );
}

export default NotFoundPage;
