import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BigButton from '../../components/ui/BigButton';
import { readDoctorSlip } from '../../services/ai.service';
import { normalizeApiError } from '../../utils/errorHandler';

/**
 * Photo of doctor's slip screen (A6 in UI_UX.md).
 */
export function SlipUploadScreen({ onExtracted, onFallbackSpeak, onUseButtons }) {
  const { t, i18n } = useTranslation();
  const [reading, setReading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setReading(true);
    setErrorMessage('');
    try {
      const result = await readDoctorSlip({
        imageFile: file,
        language: i18n.resolvedLanguage || 'en',
      });
      onExtracted(result);
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'AI_LOW_CONFIDENCE') {
        setErrorMessage(t('slip.unreadable'));
      } else {
        setErrorMessage(t('slip.aiUnavailable'));
      }
    } finally {
      setReading(false);
      e.target.value = '';
    }
  };

  return (
    <section className="space-y-5">
      <h1 className="text-title text-ink">{t('slip.title')}</h1>

      <div className="rounded-btn border-2 border-dashed border-ink/25 bg-surface-card p-6 text-center space-y-2">
        <p className="text-4xl" aria-hidden="true">
          📷
        </p>
        <p className="text-body font-semibold text-ink">{t('slip.frameHint')}</p>
        <p className="text-helper text-ink-secondary">🔒 {t('slip.privacyNote')}</p>
      </div>

      {reading && (
        <div role="status" className="rounded-btn bg-surface-card p-4 text-center text-body">
          ⏳ {t('slip.reading')}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-btn border border-status-warning bg-status-warning/15 p-4 space-y-3"
        >
          <p className="text-body font-semibold text-ink">⚠️ {errorMessage}</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <BigButton
              icon="🎤"
              label={t('request.methods.speak')}
              variant="secondary"
              onClick={onFallbackSpeak}
            />
            <BigButton icon="👆" label={t('voice.useButtonsInstead')} onClick={onUseButtons} />
          </div>
        </div>
      )}

      <div className="space-y-3">
        <label className="w-full min-h-btn rounded-btn bg-brand-red hover:bg-brand-red-dark text-white text-btn px-5 flex items-center justify-center gap-2 cursor-pointer">
          <span aria-hidden="true">📷</span>
          <span>{t('slip.choosePhoto')}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            disabled={reading}
            onChange={handleFilePick}
            className="sr-only"
          />
        </label>

        <BigButton
          icon="👆"
          label={t('voice.useButtonsInstead')}
          variant="outline"
          onClick={onUseButtons}
        />
      </div>
    </section>
  );
}

export default SlipUploadScreen;
