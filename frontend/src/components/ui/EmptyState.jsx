import BigButton from './BigButton';

/**
 * Empty state card with icon, one short sentence, and optional next action button.
 */
export function EmptyState({ icon = '🔎', message, actionLabel, onAction }) {
  return (
    <div className="rounded-btn border border-ink/15 bg-surface-card p-6 space-y-4 text-center">
      <p className="text-3xl" aria-hidden="true">
        {icon}
      </p>
      <p className="text-body text-ink-secondary">{message}</p>
      {actionLabel && onAction && (
        <BigButton label={actionLabel} variant="secondary" onClick={onAction} />
      )}
    </div>
  );
}

export default EmptyState;
