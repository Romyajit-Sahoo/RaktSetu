import { useTranslation } from 'react-i18next';
import BigButton from './BigButton';

/**
 * Standardized error block with Retry and Get Help actions (UI_UX.md section 3 & S6).
 */
export function ErrorState({ message, onRetry, onHelp }) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="rounded-btn border border-status-danger bg-status-danger/10 p-5 space-y-4 text-center"
    >
      <p className="text-3xl" aria-hidden="true">
        ⚠️
      </p>
      <p className="text-body font-semibold text-ink">{message || t('errors.UNKNOWN_ERROR')}</p>
      <div className="space-y-2">
        {onRetry && <BigButton icon="🔁" label={t('common.retry')} onClick={onRetry} />}
        {onHelp && (
          <BigButton icon="❓" label={t('common.getHelp')} variant="secondary" onClick={onHelp} />
        )}
      </div>
    </div>
  );
}

export default ErrorState;
