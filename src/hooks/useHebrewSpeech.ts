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
  rate: SpeechRate;
  voiceURI: string;
  hebrewVoices: VoiceOption[];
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

let speechEnabled = loadInitialSpeechEnabled();
let rate: SpeechRate = loadInitialRate();
let voiceURI = loadInitialVoiceURI();
let hebrewVoices: VoiceOption[] = [];
let status: SpeechStatus = 'idle';
let currentText = '';
let lastSpokenText = '';
let utteranceGen = 0;
let watchdogTimer: number | null = null;
let snapshot: SpeechSnapshot = {
  speechEnabled,
  status,
  currentText,
  rate,
  voiceURI,
  hebrewVoices,
};

const listeners = new Set<() => void>();

function emit() {
  snapshot = { speechEnabled, status, currentText, rate, voiceURI, hebrewVoices };
  for (const listener of listeners) {
    listener();
  }
}

function canUseSynth(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function refreshVoices(): void {
  if (!canUseSynth()) return;
  try {
    const all = window.speechSynthesis.getVoices();
    const filtered = all
      .filter((v) => v.lang.toLowerCase().startsWith('he') || v.lang.toLowerCase().startsWith('iw'))
      .map((v) => ({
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

function clearWatchdog() {
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function startWatchdog(gen: number) {
  clearWatchdog();
  if (!canUseSynth()) return;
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
    utter.rate = rate;

    const voices = synth.getVoices();
    const chosen = voiceURI
      ? voices.find((v) => v.voiceURI === voiceURI)
      : voices.find((v) => v.lang.toLowerCase().startsWith('he') || v.lang.toLowerCase().startsWith('iw'));
    if (chosen) {
      utter.voice = chosen;
    }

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

export function setSpeechEnabled(nextEnabled: boolean): boolean {
  speechEnabled = nextEnabled;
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
    rate: state.rate,
    voiceURI: state.voiceURI,
    hebrewVoices: state.hebrewVoices,
    isActive: state.status !== 'idle',
    toggleSpeech: toggleSpeechEnabled,
    setSpeechEnabled,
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
