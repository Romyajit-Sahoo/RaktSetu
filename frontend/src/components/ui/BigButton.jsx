const VARIANT_CLASSES = {
  primary: 'bg-brand-red hover:bg-brand-red-dark text-white border-transparent',
  secondary: 'bg-surface-card hover:bg-black/5 text-ink border-ink/15',
  success: 'bg-status-success hover:opacity-95 text-white border-transparent',
  outline: 'bg-surface hover:bg-surface-card text-ink border-ink/25',
};

/**
 * Full-width accessible action button (56px+ min height, 20px bold label, icon on left).
 */
export function BigButton({
  icon,
  label,
  sublabel,
  variant = 'primary',
  type = 'button',
  disabled = false,
  onClick,
  className = '',
  ...rest
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-btn rounded-btn border px-5 py-3 flex items-center justify-center gap-3 text-center transition-colors disabled:opacity-50 ${variantClass} ${className}`}
      {...rest}
    >
      {icon && (
        <span aria-hidden="true" className="text-2xl shrink-0">
          {icon}
        </span>
      )}
      <span className="flex flex-col items-center">
        <span className="text-btn leading-snug">{label}</span>
        {sublabel && <span className="text-helper font-normal opacity-90">{sublabel}</span>}
      </span>
    </button>
  );
}

export default BigButton;
