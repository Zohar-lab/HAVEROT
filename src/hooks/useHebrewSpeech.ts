import { useCallback, useState } from 'react';

const SPEECH_STORAGE_KEY = 'kesher_haifa_speech_enabled';

function loadInitialSpeechEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SPEECH_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Provides Hebrew text-to-speech playback via the Web Speech API
 * with user preference persisted in localStorage.
 */
export function useHebrewSpeech() {
  const [speechEnabled, setSpeechEnabled] = useState<boolean>(loadInitialSpeechEnabled);

  const toggleSpeech = useCallback(() => {
    setSpeechEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SPEECH_STORAGE_KEY, String(next));
      } catch {
        // Ignore restricted storage errors
      }
      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cancel error
        }
      }
      return next;
    });
  }, []);

  const speak = useCallback(
    (text: string, force = false) => {
      if ((!speechEnabled && !force) || !text.trim()) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'he-IL';
        utter.rate = 0.95;
        window.speechSynthesis.speak(utter);
      } catch {
        // Silently ignore if browser blocks speech synthesis
      }
    },
    [speechEnabled],
  );

  return {
    speechEnabled,
    toggleSpeech,
    speak,
  };
}
