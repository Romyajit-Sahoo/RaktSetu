/**
 * Large tappable choice card with icon, label, optional description, and badge.
 */
export function OptionCard({
  icon,
  label,
  description,
  badge,
  selected = false,
  highlighted = false,
  onClick,
  className = '',
  ...rest
}) {
  const borderClass = selected
    ? 'border-brand-red bg-brand-red/10 ring-2 ring-brand-red/30'
    : highlighted
      ? 'border-brand-red/60 bg-surface-card hover:bg-brand-red/5'
      : 'border-ink/15 bg-surface-card hover:bg-black/5';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full min-h-[64px] rounded-btn border p-4 text-left flex items-center justify-between gap-3 transition-colors ${borderClass} ${className}`}
      {...rest}
    >
      <span className="flex items-center gap-3 min-w-0">
        {icon && (
          <span aria-hidden="true" className="text-3xl shrink-0">
            {icon}
          </span>
        )}
        <span className="flex flex-col min-w-0">
          <span className="text-btn text-ink leading-snug">{label}</span>
          {description && <span className="text-helper text-ink-secondary">{description}</span>}
        </span>
      </span>
      {badge && (
        <span className="shrink-0 rounded-full bg-status-warning/30 text-ink px-3 py-1 text-sm font-semibold">
          {badge}
        </span>
      )}
    </button>
  );
}

export default OptionCard;
