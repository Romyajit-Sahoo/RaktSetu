import { createContext, useContext, useEffect } from 'react';

export const PatientFrameContext = createContext({
  setScreenAudioText: () => {},
  openHelp: () => {},
});

/**
 * Provides access to the PatientLayout audio text setter and Help modal trigger.
 */
export function usePatientFrame(audioText) {
  const ctx = useContext(PatientFrameContext);

  useEffect(() => {
    if (audioText) {
      ctx.setScreenAudioText(audioText);
    }
  }, [audioText, ctx]);

  return ctx;
}
