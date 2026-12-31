import { useCallback, useEffect, useRef, useState } from 'react';
import { stopSpeech } from './useHebrewSpeech';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike | undefined;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function isMicrophoneBlockedByPolicy(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const docWithPolicy = document as Document & {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    };
    const policy = docWithPolicy.permissionsPolicy ?? docWithPolicy.featurePolicy;
    if (policy && typeof policy.allowsFeature === 'function') {
      return policy.allowsFeature('microphone') === false;
    }
  } catch {
    // Ignore unsupported permissionsPolicy checks
  }
  return false;
}

async function checkVoiceTypingDeviceSupport(): Promise<boolean> {
  if (!getSpeechRecognitionCtor()) return false;
  if (isMicrophoneBlockedByPolicy()) return false;

  if (
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.enumerateDevices === 'function'
  ) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (devices.length > 0) {
        return devices.some((d) => d.kind === 'audioinput');
      }
    } catch {
      // Some restricted contexts block enumerateDevices before interaction; rely on API check
    }
  }

  return true;
}

function translateRecognitionError(code: string, isFramed: boolean): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return isFramed
        ? 'הדפדפן חסם גישה למיקרופון בתוך חלון התוסף — אשרו מיקרופון באתר הראשי או השתמשו בחלון הצף.'
        : 'יש לאפשר גישה למיקרופון בהרשאות הדפדפן כדי להקליד קולית.';
    case 'audio-capture':
      return 'לא זוהה מיקרופון פעיל במכשיר.';
    case 'no-speech':
      return 'לא נקלט דיבור — לחצו שוב על המיקרופון ודברו בבירור.';
    case 'network':
      return 'נדרש חיבור לרשת כדי להפעיל זיהוי דיבור.';
    default:
      return 'לא ניתן להפעיל הקלדה קולית כרגע.';
  }
}

export interface UseVoiceTypingOptions {
  onTranscript: (finalText: string) => void;
  lang?: string;
}

export function useVoiceTyping({
  onTranscript,
  lang = 'he-IL',
}: UseVoiceTypingOptions) {
  const [supported, setSupported] = useState<boolean>(() =>
    Boolean(getSpeechRecognitionCtor()) && !isMicrophoneBlockedByPolicy(),
  );
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const processedResultCountRef = useRef(0);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  useEffect(() => {
    let active = true;

    const refresh = () => {
      void checkVoiceTypingDeviceSupport().then((ok) => {
        if (active) setSupported(ok);
      });
    };

    refresh();

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.addEventListener === 'function'
    ) {
      navigator.mediaDevices.addEventListener('devicechange', refresh);
      return () => {
        active = false;
        navigator.mediaDevices.removeEventListener('devicechange', refresh);
      };
    }

    return () => {
      active = false;
    };
  }, []);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setListening(false);
    setInterimText('');
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isMicrophoneBlockedByPolicy()) {
      setSupported(false);
      setVoiceError('הקלדה קולית אינה נתמכת במכשיר או בדפדפן זה.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore prior instance cleanup
      }
      recognitionRef.current = null;
    }

    stopSpeech();
    setVoiceError(null);
    setInterimText('');
    processedResultCountRef.current = 0;

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setListening(true);
      };

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res?.[0]?.transcript ?? '';
          if (!res || !text) continue;

          if (res.isFinal) {
            if (i >= processedResultCountRef.current) {
              finalChunk += `${finalChunk ? ' ' : ''}${text.trim()}`;
              processedResultCountRef.current = i + 1;
            }
          } else {
            interimChunk += `${interimChunk ? ' ' : ''}${text.trim()}`;
          }
        }

        setInterimText(interimChunk);
        const trimmedFinal = finalChunk.trim();
        if (trimmedFinal) {
          onTranscriptRef.current(trimmedFinal);
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'aborted') {
          setListening(false);
          setInterimText('');
          return;
        }
        const isFramed =
          typeof window !== 'undefined' && window.self !== window.top;
        setVoiceError(translateRecognitionError(event.error, isFramed));
        setListening(false);
        setInterimText('');
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        setListening(false);
        setInterimText('');
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceError('לא ניתן לפתוח את המיקרופון להקלדה קולית.');
    }
  }, [lang]);

  const toggleListening = useCallback(() => {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  }, [listening, startListening, stopListening]);

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore unmount abort errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    supported,
    listening,
    interimText,
    voiceError,
    startListening,
    stopListening,
    toggleListening,
    clearVoiceError,
  };
}
