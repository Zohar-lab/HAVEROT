import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { stripNiqqud } from '../data/symbolNiqqud';

const SPEECH_STORAGE_KEY = 'kesher_haifa_speech_enabled';
const SPEECH_RATE_STORAGE_KEY = 'kesher_haifa_speech_rate';
const SPEECH_VOICE_STORAGE_KEY = 'kesher_haifa_speech_voice';

export const SPEECH_RATES = [0.7, 0.85, 1.0, 1.2] as const;
export type SpeechRate = (typeof SPEECH_RATES)[number];

export type SpeechStatus = 'idle' | 'speaking' | 'paused';

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

interface SpeechSnapshot {
  speechEnabled: boolean;
  status: SpeechStatus;
  currentText: string;
  speechError: string | null;
  rate: SpeechRate;
  voiceURI: string;
  hebrewVoices: VoiceOption[];
  supported: boolean;
}

function loadInitialSpeechEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(SPEECH_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function loadInitialRate(): SpeechRate {
  try {
    if (typeof localStorage === 'undefined') return 0.85;
    const raw = Number(localStorage.getItem(SPEECH_RATE_STORAGE_KEY));
    if (SPEECH_RATES.includes(raw as SpeechRate)) return raw as SpeechRate;
    return 0.85;
  } catch {
    return 0.85;
  }
}

function loadInitialVoiceURI(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(SPEECH_VOICE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function canUseSynth(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function isHebrewVoice(v: SpeechSynthesisVoice): boolean {
  const lang = (v.lang || '').toLowerCase();
  const name = (v.name || '').toLowerCase();
  return (
    lang.startsWith('he') ||
    lang.startsWith('iw') ||
    lang.includes('heb') ||
    name.includes('hebrew') ||
    name.includes('עברית') ||
    name.includes('carmit') ||
    name.includes('asaf') ||
    name.includes('hila') ||
    name.includes('avri')
  );
}

function pickBestHebrewVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI: string,
): SpeechSynthesisVoice | undefined {
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const heVoices = voices.filter(isHebrewVoice);
  if (heVoices.length === 0) return undefined;
  return heVoices.find((v) => v.localService) || heVoices[0];
}

let speechEnabled = loadInitialSpeechEnabled();
let rate: SpeechRate = loadInitialRate();
let voiceURI = loadInitialVoiceURI();
let hebrewVoices: VoiceOption[] = [];
let status: SpeechStatus = 'idle';
let currentText = '';
let lastSpokenText = '';
let speechError: string | null = null;
let utteranceGen = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let speakDelayTimer: number | null = null;
let watchdogTimer: number | null = null;
let errorClearTimer: number | null = null;

let snapshot: SpeechSnapshot = {
  speechEnabled,
  status,
  currentText,
  speechError,
  rate,
  voiceURI,
  hebrewVoices,
  supported: canUseSynth(),
};

const listeners = new Set<() => void>();

function emit() {
  snapshot = {
    speechEnabled,
    status,
    currentText,
    speechError,
    rate,
    voiceURI,
    hebrewVoices,
    supported: canUseSynth(),
  };
  for (const listener of listeners) {
    listener();
  }
}

function setSpeechError(message: string | null) {
  speechError = message;
  if (errorClearTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(errorClearTimer);
    errorClearTimer = null;
  }
  if (message && typeof window !== 'undefined') {
    errorClearTimer = window.setTimeout(() => {
      speechError = null;
      errorClearTimer = null;
      emit();
    }, 6500);
  }
  emit();
}

export function clearSpeechError(): void {
  if (speechError !== null) {
    setSpeechError(null);
  }
}

function refreshVoices(): void {
  if (!canUseSynth()) return;
  try {
    const all = window.speechSynthesis.getVoices();
    const filtered = all.filter(isHebrewVoice).map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
    }));
    const changed =
      filtered.length !== hebrewVoices.length ||
      filtered.some((v, idx) => v.voiceURI !== hebrewVoices[idx]?.voiceURI);
    if (changed) {
      hebrewVoices = filtered;
      emit();
    }
  } catch {
    // Ignore browser getVoices errors
  }
}

function clearTimers() {
  if (speakDelayTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function startWatchdog(gen: number, startedAtMs: number) {
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  if (!canUseSynth()) return;
  watchdogTimer = window.setInterval(() => {
    if (gen !== utteranceGen) {
      if (watchdogTimer !== null) {
        window.clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      return;
    }
    // Give slower browser TTS engines a brief grace period to begin speaking
    if (Date.now() - startedAtMs < 1400) return;
    try {
      const synth = window.speechSynthesis;
      if (status === 'speaking' && !synth.speaking && !synth.pending && !synth.paused) {
        activeUtterance = null;
        status = 'idle';
        currentText = '';
        if (watchdogTimer !== null) {
          window.clearInterval(watchdogTimer);
          watchdogTimer = null;
        }
        emit();
      }
    } catch {
      if (watchdogTimer !== null) {
        window.clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
    }
  }, 900);
}

function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
      return 'הדפדפן חסם את ההקראה האוטומטית. לחצו שוב על כפתור ההקראה.';
    case 'language-unavailable':
    case 'voice-unavailable':
      return 'לא נמצא קול עברי זמין בדפדפן זה. ניתן לבדוק בהגדרות הנגישות או להתקין קול עברי במכשיר.';
    case 'audio-busy':
    case 'audio-hardware':
      return 'התקן השמע תפוס כרגע או לא זמין.';
    case 'network':
      return 'תקלת רשת בהפעלת קול מקוון — נסו לבחור קול מקומי בהגדרות.';
    default:
      return 'לא ניתן היה להפעיל הקראה בדפדפן זה כרגע.';
  }
}

function dispatchUtterance(cleaned: string, gen: number, allowVoiceRetry: boolean): void {
  if (gen !== utteranceGen || !canUseSynth()) return;

  try {
    const synth = window.speechSynthesis;
    if (synth.paused) {
      synth.resume();
    }

    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'he-IL';
    utter.rate = rate;
    utter.pitch = 1;
    utter.volume = 1;

    const voices = synth.getVoices();
    const chosen = allowVoiceRetry ? pickBestHebrewVoice(voices, voiceURI) : undefined;
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang || 'he-IL';
    }

    // Hold a module-level reference so Chromium/WebKit cannot GC mid-speech
    activeUtterance = utter;

    utter.onstart = () => {
      if (gen !== utteranceGen) return;
      speechError = null;
      status = 'speaking';
      emit();
    };

    utter.onpause = () => {
      if (gen !== utteranceGen) return;
      status = 'paused';
      if (watchdogTimer !== null) {
        window.clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      emit();
    };

    utter.onresume = () => {
      if (gen !== utteranceGen) return;
      status = 'speaking';
      startWatchdog(gen, Date.now());
      emit();
    };

    utter.onend = () => {
      if (gen !== utteranceGen) return;
      activeUtterance = null;
      status = 'idle';
      currentText = '';
      clearTimers();
      emit();
    };

    utter.onerror = (event) => {
      if (gen !== utteranceGen) return;
      const errCode = event?.error || '';
      if (errCode === 'canceled' || errCode === 'interrupted') {
        activeUtterance = null;
        return;
      }

      // If a specific selected/cloud voice failed, retry once with default engine voice
      if (
        allowVoiceRetry &&
        chosen &&
        (errCode === 'synthesis-failed' ||
          errCode === 'network' ||
          errCode === 'voice-unavailable')
      ) {
        dispatchUtterance(cleaned, gen, false);
        return;
      }

      activeUtterance = null;
      status = 'idle';
      currentText = '';
      clearTimers();
      setSpeechError(mapSpeechErrorMessage(errCode));
    };

    synth.speak(utter);
    startWatchdog(gen, Date.now());
  } catch {
    if (gen !== utteranceGen) return;
    activeUtterance = null;
    status = 'idle';
    currentText = '';
    clearTimers();
    setSpeechError('לא ניתן היה להפעיל הקראה בדפדפן זה כרגע.');
  }
}

export function stopSpeech(): void {
  utteranceGen += 1;
  activeUtterance = null;
  clearTimers();
  if (canUseSynth()) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending || synth.paused) {
        synth.cancel();
      }
    } catch {
      // Ignore browser cancel errors
    }
  }
  if (status !== 'idle' || currentText !== '') {
    status = 'idle';
    currentText = '';
    emit();
  }
}

export function speakHebrew(rawText: string, force = false): void {
  if (!speechEnabled && !force) return;
  const cleaned = stripNiqqud(rawText).replace(/\s+/g, ' ').trim();
  if (!cleaned) return;

  if (!canUseSynth()) {
    setSpeechError('הדפדפן הנוכחי אינו תומך בהקראה קולית.');
    return;
  }

  const gen = ++utteranceGen;
  lastSpokenText = cleaned;
  currentText = cleaned;
  speechError = null;
  status = 'speaking';
  clearTimers();

  const synth = window.speechSynthesis;
  const wasBusy = synth.speaking || synth.pending || synth.paused;

  emit();

  if (wasBusy) {
    try {
      synth.cancel();
    } catch {
      // Ignore cancel errors
    }
    // Chrome/Edge/Safari drop the next utterance if speak() runs synchronously after cancel()
    speakDelayTimer = window.setTimeout(() => {
      speakDelayTimer = null;
      dispatchUtterance(cleaned, gen, true);
    }, 60);
  } else {
    // Keep synchronous speak() on idle so iOS Safari preserves user-gesture activation
    dispatchUtterance(cleaned, gen, true);
  }
}

export function setSpeechRate(nextRate: SpeechRate): void {
  rate = nextRate;
  try {
    localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(nextRate));
  } catch {
    // Ignore storage errors
  }
  emit();
}

export function cycleSpeechRate(): void {
  const idx = SPEECH_RATES.indexOf(rate);
  const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length];
  setSpeechRate(next);
  if (status !== 'idle' && (lastSpokenText || currentText)) {
    speakHebrew(lastSpokenText || currentText, true);
  }
}

export function setSpeechVoiceURI(nextURI: string): void {
  voiceURI = nextURI;
  try {
    localStorage.setItem(SPEECH_VOICE_STORAGE_KEY, nextURI);
  } catch {
    // Ignore storage errors
  }
  emit();
}

export function pauseSpeech(): void {
  if (status !== 'speaking' || !canUseSynth()) return;
  try {
    window.speechSynthesis.pause();
    status = 'paused';
    if (watchdogTimer !== null) {
      window.clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
    emit();
  } catch {
    // Ignore pause errors
  }
}

export function resumeSpeech(): void {
  if (status !== 'paused' || !canUseSynth()) return;
  try {
    window.speechSynthesis.resume();
    status = 'speaking';
    startWatchdog(utteranceGen, Date.now());
    emit();
  } catch {
    if (lastSpokenText) {
      speakHebrew(lastSpokenText, true);
    }
  }
}

export function togglePauseSpeech(): void {
  if (status === 'speaking') {
    pauseSpeech();
  } else if (status === 'paused') {
    resumeSpeech();
  }
}

export function restartSpeech(): void {
  const target = lastSpokenText || currentText;
  if (!target) return;
  speakHebrew(target, true);
}

export function setSpeechEnabled(nextEnabled: boolean): boolean {
  speechEnabled = nextEnabled;
  if (nextEnabled) {
    speechError = null;
  }
  try {
    localStorage.setItem(SPEECH_STORAGE_KEY, String(speechEnabled));
  } catch {
    // Ignore restricted storage errors
  }
  if (!speechEnabled) {
    stopSpeech();
  }
  emit();
  return speechEnabled;
}

export function toggleSpeechEnabled(): boolean {
  return setSpeechEnabled(!speechEnabled);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopSpeech);
  window.addEventListener('beforeunload', stopSpeech);
  if (canUseSynth()) {
    refreshVoices();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    } catch {
      // Fallback ignored
    }
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): SpeechSnapshot {
  return snapshot;
}

/**
 * Shared Hebrew text-to-speech playback hook backed by a global store
 * so the floating translucent speech controller stays synchronized across
 * every window, gate, and modal.
 */
export function useHebrewSpeech() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    refreshVoices();
  }, []);

  const speak = useCallback((text: string, force = false) => {
    speakHebrew(text, force);
  }, []);

  return {
    speechEnabled: state.speechEnabled,
    status: state.status,
    currentText: state.currentText,
    speechError: state.speechError,
    supported: state.supported,
    rate: state.rate,
    voiceURI: state.voiceURI,
    hebrewVoices: state.hebrewVoices,
    isActive: state.status !== 'idle',
    toggleSpeech: toggleSpeechEnabled,
    setSpeechEnabled,
    clearSpeechError,
    setRate: setSpeechRate,
    cycleRate: cycleSpeechRate,
    setVoiceURI: setSpeechVoiceURI,
    speak,
    stop: stopSpeech,
    pause: pauseSpeech,
    resume: resumeSpeech,
    togglePause: togglePauseSpeech,
    restart: restartSpeech,
  };
}
