import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BigButton from '../../components/ui/BigButton';

const HELPER_ROLES = ['asha', 'volunteer', 'relative', 'hospital_staff'];

/**
 * Helper mode details & patient consent screen (A10 in UI_UX.md).
 */
export function HelperModeScreen({ initialValue, onContinue }) {
  const { t } = useTranslation();

  const [helperRole, setHelperRole] = useState(initialValue?.helperRole || 'asha');
  const [helperName, setHelperName] = useState(initialValue?.helperName || '');
  const [helperPhone, setHelperPhone] = useState(initialValue?.helperPhone || '');
  const [patientAgreed, setPatientAgreed] = useState(Boolean(initialValue?.patientAgreed));
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!helperName.trim()) {
      setError(t('helper.nameRequired'));
      return;
    }
    if (!patientAgreed) {
      setError(t('helper.consentRequired'));
      return;
    }

    onContinue({
      type: 'helper',
      helperRole,
      helperName: helperName.trim(),
      helperPhone: helperPhone.trim(),
      patientAgreed: true,
    });
  };

  return (
    <section className="space-y-4">
      <h1 className="text-title text-ink">{t('helper.title')}</h1>

      {error && (
        <div
          role="alert"
          className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-body font-semibold text-ink">{t('helper.whoIsHelping')}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {HELPER_ROLES.map((r) => (
              <label
                key={r}
                className={`min-h-btn rounded-btn border px-4 flex items-center gap-3 cursor-pointer ${
                  helperRole === r
                    ? 'border-brand-red bg-brand-red/10 font-bold'
                    : 'border-ink/20 bg-surface-card'
                }`}
              >
                <input
                  type="radio"
                  name="helperRole"
                  value={r}
                  checked={helperRole === r}
                  onChange={() => setHelperRole(r)}
                  className="h-5 w-5 accent-brand-red"
                />
                <span className="text-body text-ink">{t(`helper.roles.${r}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1">
          <label htmlFor="helper-name" className="block text-body font-semibold text-ink">
            {t('helper.nameLabel')}
          </label>
          <input
            id="helper-name"
            type="text"
            value={helperName}
            onChange={(e) => setHelperName(e.target.value)}
            placeholder={t('helper.namePlaceholder')}
            className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="helper-phone" className="block text-body font-semibold text-ink">
            {t('helper.phoneLabel')}
          </label>
          <input
            id="helper-phone"
            type="tel"
            inputMode="tel"
            value={helperPhone}
            onChange={(e) => setHelperPhone(e.target.value)}
            placeholder={t('auth.phonePlaceholder')}
            className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-4 text-body text-ink"
          />
        </div>

        <label className="flex items-start gap-3 rounded-btn border border-ink/20 bg-surface-card p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={patientAgreed}
            onChange={(e) => setPatientAgreed(e.target.checked)}
            className="mt-1 h-6 w-6 accent-brand-red shrink-0"
          />
          <span className="text-body text-ink">{t('helper.consentLabel')}</span>
        </label>

        <BigButton type="submit" icon="➡️" label={t('common.continue')} />
      </form>
    </section>
  );
}

export default HelperModeScreen;
