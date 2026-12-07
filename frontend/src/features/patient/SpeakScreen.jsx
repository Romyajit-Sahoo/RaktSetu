import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import BigButton from '../../components/ui/BigButton';
import MicButton from '../../components/voice/MicButton';
import { extractRequestFields, transcribeAudio } from '../../services/ai.service';
import { normalizeApiError } from '../../utils/errorHandler';

/**
 * Speak request screen (A4 in UI_UX.md) + S5 AI-down fallback.
 */
export function SpeakScreen({ onExtracted, onUseButtons }) {
  const { t, i18n } = useTranslation();

  const [micState, setMicState] = useState('ready');
  const [transcript, setTranscript] = useState('');
  const [typedFallback, setTypedFallback] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const runExtraction = async (text) => {
    setMicState('working');
    setStatusMessage('');
    try {
      const extracted = await extractRequestFields({
        text,
        language: i18n.resolvedLanguage || 'en',
      });
      setMicState('ready');
      onExtracted({ ...extracted, transcript: text });
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'AI_LOW_CONFIDENCE') {
        setMicState('failed');
        setStatusMessage(t('voice.couldNotUnderstand'));
      } else {
        setMicState('ai_unavailable');
        setStatusMessage(t('voice.aiUnavailable'));
      }
    }
  };

  const handleAudioCaptured = async (audioBlob) => {
    setMicState('working');
    setStatusMessage('');
    try {
      const stt = await transcribeAudio({
        audioBlob,
        language: i18n.resolvedLanguage || 'en',
        mockText: typedFallback.trim(),
      });
      setTranscript(stt.text);
      await runExtraction(stt.text);
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === 'AI_LOW_CONFIDENCE') {
        setMicState('failed');
        setStatusMessage(t('voice.couldNotUnderstand'));
      } else {
        setMicState('ai_unavailable');
        setStatusMessage(t('voice.aiUnavailable'));
      }
    }
  };

  const handleManualPhraseSubmit = async (e) => {
    e.preventDefault();
    const clean = typedFallback.trim();
    if (!clean) return;
    setTranscript(clean);
    await runExtraction(clean);
  };

  return (
    <section className="space-y-5">
      <h1 className="text-title text-ink">{t('voice.speakTitle')}</h1>

      <div className="rounded-btn border border-ink/15 bg-surface-card p-4">
        <p className="text-helper text-ink-secondary">{t('voice.examplePrompt')}</p>
      </div>

      {micState === 'no_permission' && (
        <div
          role="alert"
          className="rounded-btn border border-status-warning bg-status-warning/15 p-4 space-y-3"
        >
          <p className="text-body font-semibold text-ink">🎙️ {t('voice.noPermission')}</p>
          <BigButton icon="👆" label={t('voice.useButtonsInstead')} onClick={onUseButtons} />
        </div>
      )}

      {(micState === 'failed' || micState === 'ai_unavailable') && statusMessage && (
        <div
          role="alert"
          className="rounded-btn border border-status-warning bg-status-warning/15 p-4 space-y-3"
        >
          <p className="text-body font-semibold text-ink">⚠️ {statusMessage}</p>
          <div className="flex flex-col sm:flex-row gap-3">
            {micState === 'failed' && (
              <BigButton
                icon="🎤"
                label={t('common.retry')}
                variant="secondary"
                onClick={() => {
                  setMicState('ready');
                  setStatusMessage('');
                }}
              />
            )}
            <BigButton icon="👆" label={t('voice.useButtonsInstead')} onClick={onUseButtons} />
          </div>
        </div>
      )}

      <div className="py-2">
        <MicButton
          state={micState}
          onAudioCaptured={handleAudioCaptured}
          onPermissionDenied={() => setMicState('no_permission')}
          onReset={() => setStatusMessage('')}
        />
      </div>

      {transcript && (
        <div
          role="status"
          className="rounded-btn border border-ink/15 bg-surface-card p-3 text-helper text-ink"
        >
          “{transcript}”
        </div>
      )}

      <form onSubmit={handleManualPhraseSubmit} className="space-y-2 border-t border-ink/10 pt-4">
        <label htmlFor="voice-text-fallback" className="block text-helper font-semibold text-ink">
          {t('voice.typePhraseLabel')}
        </label>
        <div className="flex gap-2">
          <input
            id="voice-text-fallback"
            type="text"
            value={typedFallback}
            onChange={(e) => setTypedFallback(e.target.value)}
            placeholder={t('voice.typePhrasePlaceholder')}
            className="flex-1 min-h-btn rounded-btn border border-ink/25 bg-surface px-3 text-body text-ink"
          />
          <button
            type="submit"
            disabled={!typedFallback.trim() || micState === 'working'}
            className="min-h-btn px-4 rounded-btn bg-brand-red hover:bg-brand-red-dark disabled:opacity-60 text-white font-semibold text-helper"
          >
            {t('common.continue')}
          </button>
        </div>
      </form>

      <BigButton
        icon="👆"
        label={t('voice.useButtonsInstead')}
        variant="outline"
        onClick={onUseButtons}
      />
    </section>
  );
}

export default SpeakScreen;
