import { useTranslation } from 'react-i18next';
import BigButton from './BigButton';

/**
 * Accessible Yes/No confirmation modal for critical actions.
 */
export function ConfirmDialog({ open, title, message, onConfirm, onCancel }) {
  const { t } = useTranslation();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 px-4"
    >
      <div className="w-full max-w-[440px] rounded-btn bg-surface p-6 shadow-lg border border-ink/15 space-y-4">
        <h2 id="confirm-dialog-title" className="text-title text-ink">
          {title}
        </h2>
        {message && <p className="text-body text-ink-secondary">{message}</p>}
        <div className="space-y-2">
          <BigButton icon="✅" label={t('common.yes')} onClick={onConfirm} />
          <BigButton icon="✖" label={t('common.no')} variant="secondary" onClick={onCancel} />
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
