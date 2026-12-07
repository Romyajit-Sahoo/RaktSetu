import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import hi from './hi.json';
import or from './or.json';

export const LANG_STORAGE_KEY = 'raktasetu_lang';

export const SUPPORTED_LANGUAGES = [
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', a11yKey: 'nav.switchToOdia' },
  { code: 'hi', nativeName: 'हिन्दी', a11yKey: 'nav.switchToHindi' },
  { code: 'en', nativeName: 'English', a11yKey: 'nav.switchToEnglish' },
];

const SUPPORTED_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

/**
 * Returns true if the user has already chosen/saved a supported language in localStorage.
 * @returns {boolean}
 */
export function hasSavedLanguage() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return Boolean(saved && SUPPORTED_CODES.has(saved));
  } catch {
    return false;
  }
}

export function getSavedLanguage() {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_CODES.has(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'en';
}

function applyLanguageMetadata(lng) {
  const safeLng = SUPPORTED_CODES.has(lng) ? lng : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = safeLng;
  }
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, safeLng);
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

const initialLanguage = getSavedLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
    or: { translation: or },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

i18n.on('languageChanged', (lng) => {
  applyLanguageMetadata(lng);
});

export default i18n;
