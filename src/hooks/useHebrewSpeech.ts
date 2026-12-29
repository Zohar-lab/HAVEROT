import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  resolveAudioSequence,
  STUDIO_AUDIO_COUNT,
} from '../data/audioDictionary';
import { getPunctuationSpokenName } from '../data/punctuation';
import { stripNiqqud } from '../data/symbolNiqqud';
import {
  joinSentenceWithPrepositions,
  type SimpleToken,
} from '../lib/hebrewSentenceJoiner';

const SPEECH_STORAGE_KEY = 'kesher_haifa_speech_enabled';
const SPEECH_RATE_STORAGE_KEY = 'kesher_haifa_speech_rate';
const SPEECH_VOICE_STORAGE_KEY = 'kesher_haifa_speech_voice';
const SPEECH_SOURCE_STORAGE_KEY = 'kesher_haifa_speech_source';

export const SPEECH_RATES = [0.5, 0.65, 0.8, 0.9, 1.0, 1.2] as const;
export type SpeechRate = (typeof SPEECH_RATES)[number];
export type VoiceSource = 'studio' | 'browser';
export type SpeechStatus = 'idle' | 'speaking' | 'paused';
export type PlaybackKind = 'studio' | 'browser' | null;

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
  voiceSource: VoiceSource;
  activePlaybackKind: PlaybackKind;
  studioAudioCount: number;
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
    if (typeof localStorage === 'undefined') return 0.8;
    const raw = Number(localStorage.getItem(SPEECH_RATE_STORAGE_KEY));
    if (SPEECH_RATES.includes(raw as SpeechRate)) return raw as SpeechRate;
    if (raw === 0.7) return 0.65;
    if (raw === 0.85) return 0.8;
    return 0.8;
  } catch {
    return 0.8;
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

function loadInitialVoiceSource(): VoiceSource {
  try {
    if (typeof localStorage === 'undefined') return 'studio';
    const raw = localStorage.getItem(SPEECH_SOURCE_STORAGE_KEY);
    return raw === 'browser' ? 'browser' : 'studio';
  } catch {
    return 'studio';
  }
}

function canUseSynth(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function canUseAudio(): boolean {
  return typeof window !== 'undefined' && typeof Audio !== 'undefined';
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

function applyAudioPitchPreservation(audio: HTMLAudioElement, targetRate: number) {
  audio.playbackRate = targetRate;
  const anyAudio = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in anyAudio) anyAudio.preservesPitch = true;
  if ('mozPreservesPitch' in anyAudio) anyAudio.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in anyAudio) anyAudio.webkitPreservesPitch = true;
}

let speechEnabled = loadInitialSpeechEnabled();
let rate: SpeechRate = loadInitialRate();
let voiceURI = loadInitialVoiceURI();
let voiceSource: VoiceSource = loadInitialVoiceSource();
let hebrewVoices: VoiceOption[] = [];
let status: SpeechStatus = 'idle';
let currentText = '';
let lastSpokenText = '';
let speechError: string | null = null;
let activePlaybackKind: PlaybackKind = null;
let utteranceGen = 0;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let sharedAudio: HTMLAudioElement | null = null;
let audioQueue: string[] = [];
let audioQueueIndex = 0;
let audioGapTimer: number | null = null;
let speakDelayTimer: number | null = null;
let watchdogTimer: number | null = null;
let errorClearTimer: number | null = null;

function getSharedAudio(): HTMLAudioElement | null {
  if (!canUseAudio()) return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

let snapshot: SpeechSnapshot = {
  speechEnabled,
  status,
  currentText,
  speechError,
  rate,
  voiceURI,
  voiceSource,
  activePlaybackKind,
  studioAudioCount: STUDIO_AUDIO_COUNT,
  hebrewVoices,
  supported: canUseSynth() || canUseAudio(),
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
    voiceSource,
    activePlaybackKind,
    studioAudioCount: STUDIO_AUDIO_COUNT,
    hebrewVoices,
    supported: canUseSynth() || canUseAudio(),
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
  if (audioGapTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(audioGapTimer);
    audioGapTimer = null;
  }
  if (speakDelayTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(speakDelayTimer);
    speakDelayTimer = null;
  }
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function stopAudioOnly() {
  audioQueue = [];
  audioQueueIndex = 0;
  if (sharedAudio) {
    try {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // Ignore audio reset errors
    }
  }
}

function startWatchdog(gen: number, startedAtMs: number) {
  if (watchdogTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  if (!canUseSynth()) return;
  watchdogTimer = window.setInterval(() => {
    if (gen !== utteranceGen || activePlaybackKind !== 'browser') {
      if (watchdogTimer !== null) {
        window.clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      return;
    }
    if (Date.now() - startedAtMs < 1400) return;
    try {
      const synth = window.speechSynthesis;
      if (status === 'speaking' && !synth.speaking && !synth.pending && !synth.paused) {
        activeUtterance = null;
        activePlaybackKind = null;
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

function dispatchBrowserUtterance(
  cleaned: string,
  gen: number,
  allowVoiceRetry: boolean,
): void {
  if (gen !== utteranceGen) return;
  if (!canUseSynth()) {
    activePlaybackKind = null;
    status = 'idle';
    currentText = '';
    setSpeechError('הדפדפן הנוכחי אינו תומך בהקראה קולית למילים חופשיות.');
    return;
  }

  activePlaybackKind = 'browser';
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
      activePlaybackKind = null;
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

      if (
        allowVoiceRetry &&
        chosen &&
        (errCode === 'synthesis-failed' ||
          errCode === 'network' ||
          errCode === 'voice-unavailable')
      ) {
        dispatchBrowserUtterance(cleaned, gen, false);
        return;
      }

      activeUtterance = null;
      activePlaybackKind = null;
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
    activePlaybackKind = null;
    status = 'idle';
    currentText = '';
    clearTimers();
    setSpeechError('לא ניתן היה להפעיל הקראה בדפדפן זה כרגע.');
  }
}

function playStudioQueueItem(cleanedFallback: string, gen: number): void {
  if (gen !== utteranceGen) return;
  const audio = getSharedAudio();
  if (!audio) {
    dispatchBrowserUtterance(cleanedFallback, gen, true);
    return;
  }

  const nextUrl = audioQueue[audioQueueIndex];
  if (!nextUrl) {
    activePlaybackKind = null;
    status = 'idle';
    currentText = '';
    clearTimers();
    emit();
    return;
  }

  activePlaybackKind = 'studio';
  audio.onended = () => {
    if (gen !== utteranceGen) return;
    audioQueueIndex += 1;
    if (audioQueueIndex < audioQueue.length) {
      // Natural crisp pause between chained studio words
      const gapMs = Math.round(45 / Math.max(0.5, rate));
      audioGapTimer = window.setTimeout(() => {
        audioGapTimer = null;
        playStudioQueueItem(cleanedFallback, gen);
      }, gapMs);
    } else {
      activePlaybackKind = null;
      status = 'idle';
      currentText = '';
      clearTimers();
      emit();
    }
  };

  audio.onerror = () => {
    if (gen !== utteranceGen) return;
    // Gracefully fall back to browser speech if an MP3 clip fails to load
    stopAudioOnly();
    dispatchBrowserUtterance(cleanedFallback, gen, true);
  };

  try {
    audio.src = nextUrl;
    applyAudioPitchPreservation(audio, rate);
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (gen !== utteranceGen) return;
        stopAudioOnly();
        dispatchBrowserUtterance(cleanedFallback, gen, true);
      });
    }
  } catch {
    stopAudioOnly();
    dispatchBrowserUtterance(cleanedFallback, gen, true);
  }
}

export function stopSpeech(): void {
  utteranceGen += 1;
  activeUtterance = null;
  clearTimers();
  stopAudioOnly();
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
  if (status !== 'idle' || currentText !== '' || activePlaybackKind !== null) {
    activePlaybackKind = null;
    status = 'idle';
    currentText = '';
    emit();
  }
}

export function speakHebrew(rawText: string, force = false): void {
  if (!speechEnabled && !force) return;
  const trimmedRaw = rawText.trim();
  const spokenPunctName = getPunctuationSpokenName(trimmedRaw);
  const sourceText = spokenPunctName ?? rawText;
  const unvocalized = stripNiqqud(sourceText).replace(/\s+/g, ' ').trim();
  if (!unvocalized) return;
  const cleaned = joinSentenceWithPrepositions(
    unvocalized.split(' ').map((word) => ({ word })),
    false,
  ).trim();
  if (!cleaned) return;

  const gen = ++utteranceGen;
  lastSpokenText = cleaned;
  currentText = cleaned;
  speechError = null;
  status = 'speaking';
  clearTimers();
  stopAudioOnly();

  // Cancel any active browser synthesis before starting new playback
  let wasSynthBusy = false;
  if (canUseSynth()) {
    const synth = window.speechSynthesis;
    wasSynthBusy = synth.speaking || synth.pending || synth.paused;
    if (wasSynthBusy) {
      try {
        synth.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  // Prefer saved high-quality studio Hebrew recordings when enabled and available
  const studioClips =
    voiceSource === 'studio' && canUseAudio() ? resolveAudioSequence(cleaned) : null;

  if (studioClips && studioClips.length > 0) {
    activePlaybackKind = 'studio';
    audioQueue = studioClips;
    audioQueueIndex = 0;
    emit();
    playStudioQueueItem(cleaned, gen);
    return;
  }

  if (!canUseSynth()) {
    activePlaybackKind = null;
    status = 'idle';
    currentText = '';
    setSpeechError('הדפדפן הנוכחי אינו תומך בהקראה קולית למילים שאינן במילון.');
    return;
  }

  activePlaybackKind = 'browser';
  emit();

  if (wasSynthBusy) {
    speakDelayTimer = window.setTimeout(() => {
      speakDelayTimer = null;
      dispatchBrowserUtterance(cleaned, gen, true);
    }, 60);
  } else {
    dispatchBrowserUtterance(cleaned, gen, true);
  }
}

export function speakHebrewTokens(
  tokens: ReadonlyArray<SimpleToken>,
  force = false,
): void {
  const phrase = joinSentenceWithPrepositions(tokens, false);
  if (!phrase) return;
  speakHebrew(phrase, force);
}

export function setSpeechRate(nextRate: SpeechRate): void {
  rate = nextRate;
  try {
    localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(nextRate));
  } catch {
    // Ignore storage errors
  }
  // Apply speed change instantaneously to active studio audio playback
  if (sharedAudio && activePlaybackKind === 'studio') {
    try {
      applyAudioPitchPreservation(sharedAudio, nextRate);
    } catch {
      // Ignore playbackRate errors
    }
  }
  emit();
}

export function cycleSpeechRate(): void {
  const idx = SPEECH_RATES.indexOf(rate);
  const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length];
  setSpeechRate(next);
  // For browser speech, restart so the new speed takes effect immediately
  if (status !== 'idle' && activePlaybackKind === 'browser' && (lastSpokenText || currentText)) {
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

export function setSpeechVoiceSource(nextSource: VoiceSource): void {
  voiceSource = nextSource;
  try {
    localStorage.setItem(SPEECH_SOURCE_STORAGE_KEY, nextSource);
  } catch {
    // Ignore storage errors
  }
  emit();
}

export function pauseSpeech(): void {
  if (status !== 'speaking') return;
  if (activePlaybackKind === 'studio' && sharedAudio) {
    try {
      sharedAudio.pause();
      if (audioGapTimer !== null) {
        window.clearTimeout(audioGapTimer);
        audioGapTimer = null;
      }
      status = 'paused';
      emit();
    } catch {
      // Ignore pause errors
    }
    return;
  }
  if (canUseSynth()) {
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
}

export function resumeSpeech(): void {
  if (status !== 'paused') return;
  if (activePlaybackKind === 'studio' && sharedAudio) {
    try {
      if (sharedAudio.ended && audioQueueIndex < audioQueue.length) {
        playStudioQueueItem(lastSpokenText || currentText, utteranceGen);
      } else {
        applyAudioPitchPreservation(sharedAudio, rate);
        void sharedAudio.play();
      }
      status = 'speaking';
      emit();
    } catch {
      if (lastSpokenText) speakHebrew(lastSpokenText, true);
    }
    return;
  }
  if (canUseSynth()) {
    try {
      window.speechSynthesis.resume();
      status = 'speaking';
      startWatchdog(utteranceGen, Date.now());
      emit();
    } catch {
      if (lastSpokenText) speakHebrew(lastSpokenText, true);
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
 * Shared Hebrew speech hook combining pre-generated studio-quality Hebrew MP3
 * recordings (with pitch-preserved speed down to 0.5×) and hardened browser
 * SpeechSynthesis fallback for free-typed words.
 */
export function useHebrewSpeech() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    refreshVoices();
  }, []);

  const speak = useCallback((text: string, force = false) => {
    speakHebrew(text, force);
  }, []);

  const speakTokens = useCallback(
    (tokens: ReadonlyArray<SimpleToken>, force = false) => {
      speakHebrewTokens(tokens, force);
    },
    [],
  );

  return {
    speechEnabled: state.speechEnabled,
    status: state.status,
    currentText: state.currentText,
    speechError: state.speechError,
    supported: state.supported,
    rate: state.rate,
    voiceURI: state.voiceURI,
    voiceSource: state.voiceSource,
    activePlaybackKind: state.activePlaybackKind,
    studioAudioCount: state.studioAudioCount,
    hebrewVoices: state.hebrewVoices,
    isActive: state.status !== 'idle',
    toggleSpeech: toggleSpeechEnabled,
    setSpeechEnabled,
    clearSpeechError,
    setRate: setSpeechRate,
    cycleRate: cycleSpeechRate,
    setVoiceURI: setSpeechVoiceURI,
    setVoiceSource: setSpeechVoiceSource,
    speak,
    speakTokens,
    stop: stopSpeech,
    pause: pauseSpeech,
    resume: resumeSpeech,
    togglePause: togglePauseSpeech,
    restart: restartSpeech,
  };
}
