import { useTranslation } from 'react-i18next';

const BADGE_CONFIG = {
  green: {
    icon: '🟢',
    labelKey: 'banks.badgeGreen',
    classes: 'bg-status-success/15 text-status-success border-status-success/40',
  },
  yellow: {
    icon: '🟡',
    labelKey: 'banks.badgeYellow',
    classes: 'bg-status-warning/35 text-ink border-status-warning',
  },
  red: {
    icon: '🔴',
    labelKey: 'banks.badgeRed',
    classes: 'bg-status-danger/15 text-status-danger border-status-danger/40',
  },
};

function formatUpdatedTime(lastUpdated, locale, t) {
  if (!lastUpdated) {
    return t('banks.unknownTime');
  }
  const date = new Date(lastUpdated);
  if (Number.isNaN(date.getTime())) {
    return t('banks.unknownTime');
  }
  const diffMinutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (diffMinutes < 60) {
    return t('banks.minutesAgo', { count: diffMinutes });
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 48) {
    return t('banks.hoursAgo', { count: diffHours });
  }
  return date.toLocaleDateString(locale || 'en-IN');
}

/**
 * Displays reported blood-bank stock freshness and count with icon, text, and high-contrast badge.
 */
export function StockBadge({ badge = 'red', reportedUnits, lastUpdated }) {
  const { t, i18n } = useTranslation();
  const cfg = BADGE_CONFIG[badge] || BADGE_CONFIG.red;
  const timeText = formatUpdatedTime(lastUpdated, i18n.resolvedLanguage, t);

  return (
    <div className="space-y-1">
      <div
        className={`inline-flex items-center gap-2 rounded-btn border px-3 py-1.5 text-helper font-semibold ${cfg.classes}`}
      >
        <span aria-hidden="true">{cfg.icon}</span>
        <span>{t(cfg.labelKey)}</span>
        {typeof reportedUnits === 'number' && (
          <span>· {t('banks.unitsCount', { count: reportedUnits })}</span>
        )}
      </div>
      <p className="text-helper text-ink-secondary">
        <span aria-hidden="true">🕒 </span>
        {t('banks.updatedLabel')}: {timeText}
      </p>
    </div>
  );
}

export default StockBadge;
