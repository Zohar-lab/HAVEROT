import { useCallback, useSyncExternalStore } from 'react';
import { stripNiqqud } from '../data/symbolNiqqud';

const SPEECH_STORAGE_KEY = 'kesher_haifa_speech_enabled';

export type SpeechStatus = 'idle' | 'speaking' | 'paused';

interface SpeechSnapshot {
  speechEnabled: boolean;
  status: SpeechStatus;
  currentText: string;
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

let speechEnabled = loadInitialSpeechEnabled();
let status: SpeechStatus = 'idle';
let currentText = '';
let lastSpokenText = '';
let utteranceGen = 0;
let watchdogTimer: number | null = null;
let snapshot: SpeechSnapshot = {
  speechEnabled,
  status,
  currentText,
};

const listeners = new Set<() => void>();

function emit() {
  snapshot = { speechEnabled, status, currentText };
  for (const listener of listeners) {
    listener();
  }
}

function clearWatchdog() {
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function startWatchdog(gen: number) {
  clearWatchdog();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  watchdogTimer = window.setInterval(() => {
    if (gen !== utteranceGen) {
      clearWatchdog();
      return;
    }
    try {
      const synth = window.speechSynthesis;
      if (status === 'speaking' && !synth.speaking && !synth.pending && !synth.paused) {
        status = 'idle';
        currentText = '';
        clearWatchdog();
        emit();
      }
    } catch {
      clearWatchdog();
    }
  }, 900);
}

function canUseSynth(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech(): void {
  utteranceGen += 1;
  clearWatchdog();
  if (canUseSynth()) {
    try {
      window.speechSynthesis.cancel();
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
  if (!cleaned || !canUseSynth()) return;

  const gen = ++utteranceGen;
  lastSpokenText = cleaned;
  currentText = cleaned;
  status = 'speaking';
  clearWatchdog();

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'he-IL';
    utter.rate = 0.95;

    utter.onstart = () => {
      if (gen !== utteranceGen) return;
      if (status !== 'speaking') {
        status = 'speaking';
        emit();
      }
    };

    utter.onpause = () => {
      if (gen !== utteranceGen) return;
      status = 'paused';
      clearWatchdog();
      emit();
    };

    utter.onresume = () => {
      if (gen !== utteranceGen) return;
      status = 'speaking';
      startWatchdog(gen);
      emit();
    };

    utter.onend = () => {
      if (gen !== utteranceGen) return;
      status = 'idle';
      currentText = '';
      clearWatchdog();
      emit();
    };

    utter.onerror = () => {
      if (gen !== utteranceGen) return;
      status = 'idle';
      currentText = '';
      clearWatchdog();
      emit();
    };

    emit();
    synth.speak(utter);
    startWatchdog(gen);
  } catch {
    status = 'idle';
    currentText = '';
    clearWatchdog();
    emit();
  }
}

export function pauseSpeech(): void {
  if (status !== 'speaking' || !canUseSynth()) return;
  try {
    window.speechSynthesis.pause();
    status = 'paused';
    clearWatchdog();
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
    startWatchdog(utteranceGen);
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

export function toggleSpeechEnabled(): void {
  speechEnabled = !speechEnabled;
  try {
    localStorage.setItem(SPEECH_STORAGE_KEY, String(speechEnabled));
  } catch {
    // Ignore restricted storage errors
  }
  if (!speechEnabled) {
    stopSpeech();
    return;
  }
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopSpeech);
  window.addEventListener('beforeunload', stopSpeech);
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

  const speak = useCallback((text: string, force = false) => {
    speakHebrew(text, force);
  }, []);

  return {
    speechEnabled: state.speechEnabled,
    status: state.status,
    currentText: state.currentText,
    isActive: state.status !== 'idle',
    toggleSpeech: toggleSpeechEnabled,
    speak,
    stop: stopSpeech,
    pause: pauseSpeech,
    resume: resumeSpeech,
    togglePause: togglePauseSpeech,
    restart: restartSpeech,
  };
}
