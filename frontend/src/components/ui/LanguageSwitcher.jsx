import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../../i18n';

/**
 * Persistent language selector in native scripts (Odia, Hindi, English).
 */
export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const currentLang = i18n.resolvedLanguage || i18n.language || 'en';

  return (
    <div
      role="group"
      aria-label={t('nav.languageLabel')}
      className="inline-flex items-center rounded-btn border border-ink/20 bg-surface-card p-1 gap-1"
    >
      {SUPPORTED_LANGUAGES.map((lang) => {
        const isActive = currentLang === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            lang={lang.code}
            aria-pressed={isActive}
            aria-label={t(lang.a11yKey)}
            onClick={() => i18n.changeLanguage(lang.code)}
            className={`min-h-touch px-3 py-2 rounded-lg text-helper font-semibold transition-colors ${
              isActive
                ? 'bg-brand-red text-white shadow-sm'
                : 'bg-transparent text-ink hover:bg-black/5'
            }`}
          >
            {lang.nativeName}
          </button>
        );
      })}
    </div>
  );
}

export default LanguageSwitcher;
