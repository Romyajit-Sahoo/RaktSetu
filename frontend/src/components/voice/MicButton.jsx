import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Voice recording button (A4 in UI_UX.md) handling ready, listening, working,
 * failed, no_permission, and ai_unavailable states.
 */
export function MicButton({ state = 'ready', onAudioCaptured, onPermissionDenied, onReset }) {
  const { t } = useTranslation();
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const [localState, setLocalState] = useState(null);

  const effectiveState = localState || state;

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setLocalState(null);
  };

  const startRecording = async () => {
    if (onReset) onReset();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      // Fallback for browsers/environments without MediaRecorder: send a short synthetic blob so mock mode works.
      const fallbackBlob = new Blob(['mock-audio'], { type: 'audio/webm' });
      onAudioCaptured(fallbackBlob);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const supportedType =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find((type) => MediaRecorder.isTypeSupported(type))
          : '';
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const mimeType = recorder.mimeType || supportedType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        onAudioCaptured(blob);
      };

      setLocalState('listening');
      recorder.start();
    } catch {
      setLocalState(null);
      if (onPermissionDenied) {
        onPermissionDenied();
      }
    }
  };

  const isListening = effectiveState === 'listening';
  const isWorking = effectiveState === 'working';

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        disabled={isWorking}
        onClick={isListening ? stopRecording : startRecording}
        aria-label={isListening ? t('voice.stopListening') : t('voice.pressToSpeak')}
        className={`h-24 w-24 rounded-full flex items-center justify-center text-4xl shadow-md transition-all ${
          isListening
            ? 'bg-brand-red-dark text-white animate-pulse ring-4 ring-brand-red/40'
            : isWorking
              ? 'bg-surface-card text-ink border border-ink/20'
              : 'bg-brand-red hover:bg-brand-red-dark text-white'
        }`}
      >
        <span aria-hidden="true">{isListening ? '⏹' : isWorking ? '⏳' : '🎤'}</span>
      </button>

      <p
        role={isListening || isWorking ? 'status' : undefined}
        className="text-body font-semibold text-ink text-center"
      >
        {isListening
          ? t('voice.listening')
          : isWorking
            ? t('voice.working')
            : t('voice.pressToSpeak')}
      </p>

      {isListening && (
        <div className="flex flex-col items-center gap-3">
          <div aria-hidden="true" className="flex items-center justify-center gap-1.5 h-6">
            <span className="w-1.5 h-3 rounded-full bg-brand-red animate-pulse" />
            <span className="w-1.5 h-6 rounded-full bg-brand-red animate-pulse" />
            <span className="w-1.5 h-4 rounded-full bg-brand-red animate-pulse" />
            <span className="w-1.5 h-6 rounded-full bg-brand-red animate-pulse" />
            <span className="w-1.5 h-3 rounded-full bg-brand-red animate-pulse" />
          </div>
          <button
            type="button"
            onClick={stopRecording}
            className="min-h-touch px-5 rounded-btn border border-ink/25 bg-surface-card text-ink font-semibold text-helper"
          >
            {t('voice.stopListening')}
          </button>
        </div>
      )}
    </div>
  );
}

export default MicButton;
