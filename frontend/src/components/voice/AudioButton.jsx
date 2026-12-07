import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const SPEECH_LANG_MAP = {
  or: 'or-IN',
  hi: 'hi-IN',
  en: 'en-IN',
};

/**
 * Plays pre-recorded audio clip (`/audio/<lang>/<audioKey>.mp3`) when available,
 * falling back cleanly to browser SpeechSynthesis for dynamic or unrecorded text.
 */
export function AudioButton({ text, audioKey = '', label, className = '' }) {
  const { t, i18n } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  const audioElRef = useRef(null);

  const stopPlayback = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  useEffect(() => stopPlayback, []);

  const speakWithSynthesis = () => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      setSpeaking(false);
      return;
    }
    const langCode = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text || t('app.tagline'));
    utterance.lang = SPEECH_LANG_MAP[langCode] || 'en-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleSpeech = () => {
    if (speaking) {
      stopPlayback();
      return;
    }

    const lang = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2);
    if (audioKey && typeof Audio !== 'undefined') {
      let fellBack = false;
      const fallbackToSynthesis = () => {
        if (fellBack) return;
        fellBack = true;
        audioElRef.current = null;
        speakWithSynthesis();
      };
      try {
        const audio = new Audio(`/audio/${lang}/${audioKey}.mp3`);
        audioElRef.current = audio;
        setSpeaking(true);
        audio.onended = () => {
          audioElRef.current = null;
          setSpeaking(false);
        };
        audio.onerror = fallbackToSynthesis;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(fallbackToSynthesis);
        }
        return;
      } catch {
        // Fall through to SpeechSynthesis
      }
    }

    speakWithSynthesis();
  };

  return (
    <button
      type="button"
      onClick={handleToggleSpeech}
      aria-pressed={speaking}
      className={`min-h-btn rounded-btn bg-surface-card hover:bg-black/5 text-ink font-semibold text-body inline-flex items-center justify-center gap-2 border border-ink/15 px-4 ${className}`}
    >
      <span aria-hidden="true">🔊</span>
      <span>{label || t('nav.listen')}</span>
    </button>
  );
}

export default AudioButton;
