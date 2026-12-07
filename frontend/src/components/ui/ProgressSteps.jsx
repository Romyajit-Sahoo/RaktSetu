import { useTranslation } from 'react-i18next';
import { TRACKING_STEPS_ORDER } from '../../utils/constants';

/**
 * 5-step progress indicator mapped strictly to backend tracking steps.
 */
export function ProgressSteps({ steps = [] }) {
  const { t } = useTranslation();

  const stepMap = new Map(steps.map((s) => [s.key, Boolean(s.done)]));
  const firstPendingIndex = TRACKING_STEPS_ORDER.findIndex((key) => !stepMap.get(key));

  return (
    <ol className="space-y-3" aria-label={t('track.stepsLabel')}>
      {TRACKING_STEPS_ORDER.map((key, idx) => {
        const done = stepMap.get(key) === true;
        const isCurrent = !done && idx === firstPendingIndex;

        const icon = done ? '✅' : isCurrent ? '⏳' : '○';
        const rowClass = done
          ? 'border-status-success/40 bg-status-success/10 text-ink'
          : isCurrent
            ? 'border-brand-red bg-brand-red/5 text-ink font-semibold'
            : 'border-ink/15 bg-surface-card text-ink-secondary';

        return (
          <li
            key={key}
            aria-current={isCurrent ? 'step' : undefined}
            className={`rounded-btn border px-4 py-3 flex items-center gap-3 text-body ${rowClass}`}
          >
            <span aria-hidden="true" className="text-xl shrink-0">
              {icon}
            </span>
            <span>
              {idx + 1}. {t(`track.steps.${key}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default ProgressSteps;
