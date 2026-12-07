import { useTranslation } from 'react-i18next';

/**
 * Confirmation card displaying a selected field, optional low-confidence check highlight,
 * and a Change/Fill action button.
 */
export function InfoCard({
  icon,
  label,
  value,
  isMissing = false,
  lowConfidence = false,
  onChange,
}) {
  const { t } = useTranslation();
  const highlightAmber = isMissing || lowConfidence;

  return (
    <div
      className={`rounded-btn border p-4 flex items-center justify-between gap-3 ${
        highlightAmber
          ? 'border-status-warning bg-status-warning/15'
          : 'border-ink/15 bg-surface-card'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <span aria-hidden="true" className="text-2xl shrink-0">
            {icon}
          </span>
        )}
        <div className="min-w-0 space-y-0.5">
          <p className="text-helper text-ink-secondary">{label}</p>
          <p className="text-btn text-ink break-words">
            {isMissing ? `⚠️ ${t('confirm.notProvided')}` : value}
          </p>
          {!isMissing && lowConfidence && (
            <p className="text-helper font-semibold text-ink">
              <span aria-hidden="true">⚠️</span> {t('confirm.pleaseCheck')}
            </p>
          )}
        </div>
      </div>
      {onChange && (
        <button
          type="button"
          onClick={onChange}
          className="min-h-touch px-4 rounded-btn border border-ink/20 bg-surface hover:bg-black/5 text-ink font-semibold text-helper shrink-0"
        >
          {isMissing ? t('confirm.fill') : t('confirm.change')}
        </button>
      )}
    </div>
  );
}

export default InfoCard;
