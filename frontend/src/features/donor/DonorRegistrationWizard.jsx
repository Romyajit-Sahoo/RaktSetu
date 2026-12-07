import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import AudioButton from '../../components/voice/AudioButton';
import BigButton from '../../components/ui/BigButton';
import LocationPicker from '../patient/LocationPicker';
import { registerDonorProfile } from '../../services/donor.service';
import { BLOOD_GROUPS } from '../../utils/constants';
import { getErrorMessage } from '../../utils/errorHandler';

/**
 * Multi-step donor profile & consent registration wizard (B1 in UI_UX.md).
 * All three consents start unticked by default with one-sentence explanations and audio.
 */
export function DonorRegistrationWizard({ onRegistered }) {
  const { t } = useTranslation();

  const [step, setStep] = useState(1);
  const [bloodGroup, setBloodGroup] = useState('');
  const [sex, setSex] = useState('unspecified');
  const [locationValue, setLocationValue] = useState(null);
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [neverDonated, setNeverDonated] = useState(false);
  const [consents, setConsents] = useState({
    contact: false,
    location: false,
    notifications: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleToggleConsent = (key) => {
    setConsents((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFinish = async (e) => {
    e.preventDefault();
    if (!bloodGroup || !locationValue?.point || submitting) return;

    setSubmitting(true);
    setError('');
    try {
      const profile = await registerDonorProfile({
        bloodGroup,
        sex,
        location: locationValue.point,
        generalArea: locationValue.label || '',
        lastDonationDate: neverDonated || !lastDonationDate ? null : lastDonationDate,
        consents,
      });
      onRegistered(profile);
    } catch (err) {
      setError(getErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-helper font-semibold text-ink-secondary">
          {t('request.stepOf', { current: step, total: 3 })}
        </span>
        <AudioButton text={t(`donor.wizard.audioStep${step}`)} />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-btn border border-status-danger bg-status-danger/10 p-4 text-body font-semibold text-status-danger"
        >
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <h2 className="text-title text-ink">{t('donor.wizard.step1Title')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => setBloodGroup(bg)}
                aria-pressed={bloodGroup === bg}
                className={`min-h-btn rounded-btn border text-btn transition-colors ${
                  bloodGroup === bg
                    ? 'bg-brand-red text-white border-brand-red'
                    : 'bg-surface-card text-ink border-ink/20 hover:bg-black/5'
                }`}
              >
                🩸 {bg}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label htmlFor="donor-sex" className="block text-helper font-semibold text-ink">
              {t('donor.wizard.sexLabel')}
            </label>
            <select
              id="donor-sex"
              value={sex}
              onChange={(e) => setSex(e.target.value)}
              className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
            >
              <option value="unspecified">{t('donor.wizard.sexOptions.unspecified')}</option>
              <option value="female">{t('donor.wizard.sexOptions.female')}</option>
              <option value="male">{t('donor.wizard.sexOptions.male')}</option>
              <option value="other">{t('donor.wizard.sexOptions.other')}</option>
            </select>
          </div>

          <BigButton
            icon="➡️"
            label={t('common.continue')}
            disabled={!bloodGroup}
            onClick={() => setStep(2)}
          />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <h2 className="text-title text-ink">{t('donor.wizard.step2Title')}</h2>
          <LocationPicker
            idPrefix="donor-loc"
            title={t('donor.wizard.locationTitle')}
            subtitle={t('donor.wizard.locationSubtitle')}
            value={locationValue}
            onChange={setLocationValue}
          />
          <div className="flex gap-3">
            <BigButton
              icon="←"
              label={t('nav.back')}
              variant="outline"
              onClick={() => setStep(1)}
            />
            <BigButton
              icon="➡️"
              label={t('common.continue')}
              disabled={!locationValue?.point}
              onClick={() => setStep(3)}
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleFinish} className="space-y-4">
          <h2 className="text-title text-ink">{t('donor.wizard.step3Title')}</h2>

          <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
            {['contact', 'location', 'notifications'].map((key) => (
              <label
                key={key}
                className="flex items-start gap-3 rounded-btn border border-ink/10 bg-surface p-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={consents[key]}
                  onChange={() => handleToggleConsent(key)}
                  className="mt-1 h-6 w-6 accent-brand-red shrink-0"
                />
                <span className="text-body text-ink">{t(`donor.consents.${key}`)}</span>
              </label>
            ))}
            <p className="text-helper text-ink-secondary">{t('donor.consents.changeAnytime')}</p>
          </div>

          <div className="rounded-btn border border-ink/15 bg-surface-card p-4 space-y-3">
            <label htmlFor="donor-last-donation" className="block text-body font-semibold text-ink">
              {t('donor.wizard.lastDonationLabel')}
            </label>
            <input
              id="donor-last-donation"
              type="date"
              disabled={neverDonated}
              value={lastDonationDate}
              onChange={(e) => setLastDonationDate(e.target.value)}
              className="w-full min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink disabled:opacity-50"
            />
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={neverDonated}
                onChange={(e) => {
                  setNeverDonated(e.target.checked);
                  if (e.target.checked) setLastDonationDate('');
                }}
                className="h-6 w-6 accent-brand-red"
              />
              <span className="text-body text-ink">{t('donor.wizard.neverDonated')}</span>
            </label>
          </div>

          <div className="flex gap-3">
            <BigButton
              icon="←"
              label={t('nav.back')}
              variant="outline"
              onClick={() => setStep(2)}
            />
            <BigButton
              type="submit"
              icon="✅"
              label={submitting ? t('common.loading') : t('donor.wizard.finish')}
              disabled={submitting}
            />
          </div>
        </form>
      )}
    </div>
  );
}

export default DonorRegistrationWizard;
