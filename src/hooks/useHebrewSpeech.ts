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
const AUDIO_OUTPUT_ID_STORAGE_KEY = 'kesher_haifa_audio_output_id';
const AUDIO_OUTPUT_LABEL_STORAGE_KEY = 'kesher_haifa_audio_output_label';
const AUDIO_MONITOR_STORAGE_KEY = 'kesher_haifa_audio_local_monitor';
const EXTERNAL_TTS_ENDPOINT_STORAGE_KEY = 'kesher_haifa_external_tts_endpoint';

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

export interface AudioOutputDeviceOption {
  deviceId: string;
  label: string;
  groupId: string;
  isLikelyVirtual: boolean;
  hasRealLabel: boolean;
}

type SinkCapableAudioElement = HTMLAudioElement & {
  sinkId?: string;
  setSinkId?: (sinkId: string) => Promise<void>;
};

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
  audioOutputDevices: AudioOutputDeviceOption[];
  selectedAudioOutputId: string;
  selectedAudioOutputLabel: string;
  isVirtualOutputActive: boolean;
  localMonitorEnabled: boolean;
  sinkIdSupported: boolean;
  hasHiddenAudioLabels: boolean;
  audioOutputLoading: boolean;
  audioOutputError: string | null;
  virtualOutputNotice: string | null;
  externalTtsEndpoint: string;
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

function loadInitialAudioOutputId(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(AUDIO_OUTPUT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function loadInitialAudioOutputLabel(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(AUDIO_OUTPUT_LABEL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function loadInitialLocalMonitor(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(AUDIO_MONITOR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadInitialExternalTtsEndpoint(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(EXTERNAL_TTS_ENDPOINT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function isLikelyVirtualAudioLabel(label: string): boolean {
  return /cable|vb-audio|blackhole|virtual|voicemeeter|soundflower|loopback|scream|vac/i.test(
    label,
  );
}

export function isAudioOutputSelectionSupported(): boolean {
  if (typeof window === 'undefined' || typeof HTMLMediaElement === 'undefined') {
    return false;
  }
  return (
    typeof (HTMLMediaElement.prototype as SinkCapableAudioElement).setSinkId ===
    'function'
  );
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

let selectedAudioOutputId = loadInitialAudioOutputId();
let selectedAudioOutputLabel = loadInitialAudioOutputLabel();
let localMonitorEnabled = loadInitialLocalMonitor();
let externalTtsEndpoint = loadInitialExternalTtsEndpoint();
let audioOutputDevices: AudioOutputDeviceOption[] = [];
let hasHiddenAudioLabels = false;
let audioOutputLoading = false;
let audioOutputError: string | null = null;
let virtualOutputNotice: string | null = null;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let sharedAudio: SinkCapableAudioElement | null = null;
let monitorAudio: SinkCapableAudioElement | null = null;
let activeObjectUrl: string | null = null;
let externalTtsAbortController: AbortController | null = null;
let audioQueue: string[] = [];
let audioQueueIndex = 0;
let audioGapTimer: number | null = null;
let speakDelayTimer: number | null = null;
let watchdogTimer: number | null = null;
let errorClearTimer: number | null = null;
let virtualNoticeTimer: number | null = null;

function isVirtualRoutingActive(): boolean {
  return Boolean(selectedAudioOutputId && selectedAudioOutputId !== 'default');
}

function getSharedAudio(): SinkCapableAudioElement | null {
  if (!canUseAudio()) return null;
  if (!sharedAudio) {
    sharedAudio = new Audio() as SinkCapableAudioElement;
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

function getMonitorAudio(): SinkCapableAudioElement | null {
  if (!canUseAudio()) return null;
  if (!monitorAudio) {
    monitorAudio = new Audio() as SinkCapableAudioElement;
    monitorAudio.preload = 'auto';
  }
  return monitorAudio;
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
  audioOutputDevices,
  selectedAudioOutputId,
  selectedAudioOutputLabel,
  isVirtualOutputActive: isVirtualRoutingActive(),
  localMonitorEnabled,
  sinkIdSupported: isAudioOutputSelectionSupported(),
  hasHiddenAudioLabels,
  audioOutputLoading,
  audioOutputError,
  virtualOutputNotice,
  externalTtsEndpoint,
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
    audioOutputDevices,
    selectedAudioOutputId,
    selectedAudioOutputLabel,
    isVirtualOutputActive: isVirtualRoutingActive(),
    localMonitorEnabled,
    sinkIdSupported: isAudioOutputSelectionSupported(),
    hasHiddenAudioLabels,
    audioOutputLoading,
    audioOutputError,
    virtualOutputNotice,
    externalTtsEndpoint,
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

function setVirtualOutputNoticeMessage(message: string | null, autoHideMs = 7500) {
  virtualOutputNotice = message;
  if (virtualNoticeTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(virtualNoticeTimer);
    virtualNoticeTimer = null;
  }
  if (message && autoHideMs > 0 && typeof window !== 'undefined') {
    virtualNoticeTimer = window.setTimeout(() => {
      virtualOutputNotice = null;
      virtualNoticeTimer = null;
      emit();
    }, autoHideMs);
  }
  emit();
}

export function clearVirtualOutputNotice(): void {
  if (virtualOutputNotice !== null) {
    setVirtualOutputNoticeMessage(null, 0);
  }
}

export function clearAudioOutputError(): void {
  if (audioOutputError !== null) {
    audioOutputError = null;
    emit();
  }
}

async function applySinkIdToElement(
  audio: SinkCapableAudioElement | null,
  targetSinkId: string,
): Promise<boolean> {
  if (!audio || typeof audio.setSinkId !== 'function') {
    return targetSinkId === '';
  }
  const normalized = targetSinkId === 'default' ? '' : targetSinkId;
  if ((audio.sinkId || '') === normalized) {
    return true;
  }
  try {
    await audio.setSinkId(normalized);
    return true;
  } catch (err) {
    const errName = err instanceof DOMException ? err.name : '';
    if (normalized) {
      audioOutputError =
        errName === 'NotFoundError'
          ? 'התקן המיקרופון הווירטואלי שנבחר לא נמצא כעת — בדקו שהדרייבר פעיל ורעננו את הרשימה.'
          : 'לא ניתן לנתב שמע להתקן הנבחר בדפדפן זה.';
      emit();
      try {
        await audio.setSinkId('');
      } catch {
        // Ignore fallback reset error
      }
    }
    return false;
  }
}

function revokeActiveObjectUrl() {
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore revoke error
    }
    activeObjectUrl = null;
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
  if (externalTtsAbortController) {
    try {
      externalTtsAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    externalTtsAbortController = null;
  }
  revokeActiveObjectUrl();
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
  if (monitorAudio) {
    try {
      monitorAudio.onended = null;
      monitorAudio.onerror = null;
      monitorAudio.pause();
      monitorAudio.currentTime = 0;
    } catch {
      // Ignore monitor audio reset errors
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

  if (isVirtualRoutingActive()) {
    setVirtualOutputNoticeMessage(
      'טקסט חופשי שאינו במילון מושמע בהקראת המערכת (TTS), והדפדפן אינו מנתב אותה למיקרופון הווירטואלי (מגבלת setSinkId).',
      8000,
    );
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

async function playStudioQueueItem(cleanedFallback: string, gen: number): Promise<void> {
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

  const desiredSink = isVirtualRoutingActive() ? selectedAudioOutputId : '';
  if (
    typeof audio.setSinkId === 'function' &&
    (audio.sinkId || '') !== desiredSink
  ) {
    await applySinkIdToElement(audio, desiredSink);
    if (gen !== utteranceGen) return;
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
        void playStudioQueueItem(cleanedFallback, gen);
      }, gapMs);
    } else {
      revokeActiveObjectUrl();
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

  const shouldPlayLocalMonitor = localMonitorEnabled && isVirtualRoutingActive();
  const monitor = shouldPlayLocalMonitor ? getMonitorAudio() : null;

  try {
    audio.src = nextUrl;
    applyAudioPitchPreservation(audio, rate);
    if (monitor) {
      monitor.src = nextUrl;
      applyAudioPitchPreservation(monitor, rate);
      monitor.volume = 0.9;
    }

    const playPromise = audio.play();
    if (monitor) {
      void monitor.play().catch(() => {
        // Ignore secondary monitor autoplay rejection
      });
    }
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

async function tryPlayExternalTtsEndpoint(
  cleaned: string,
  gen: number,
): Promise<boolean> {
  const endpoint = externalTtsEndpoint.trim();
  if (!endpoint) return false;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpoint);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return false;
    }
  } catch {
    return false;
  }

  const controller = new AbortController();
  externalTtsAbortController = controller;
  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned, lang: 'he-IL', rate }),
      signal: controller.signal,
    });
    if (gen !== utteranceGen) return true;
    if (!res.ok) return false;
    const blob = await res.blob();
    if (gen !== utteranceGen) return true;
    if (!blob || blob.size === 0) return false;

    revokeActiveObjectUrl();
    const objectUrl = URL.createObjectURL(blob);
    activeObjectUrl = objectUrl;
    activePlaybackKind = 'studio';
    audioQueue = [objectUrl];
    audioQueueIndex = 0;
    emit();
    await playStudioQueueItem(cleaned, gen);
    return true;
  } catch {
    return false;
  } finally {
    if (externalTtsAbortController === controller) {
      externalTtsAbortController = null;
    }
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

  // Prefer saved high-quality studio Hebrew recordings when enabled OR whenever virtual mic routing is active
  const studioClips =
    (voiceSource === 'studio' || isVirtualRoutingActive()) && canUseAudio()
      ? resolveAudioSequence(cleaned)
      : null;

  if (studioClips && studioClips.length > 0) {
    if (virtualOutputNotice) {
      setVirtualOutputNoticeMessage(null, 0);
    }
    activePlaybackKind = 'studio';
    audioQueue = studioClips;
    audioQueueIndex = 0;
    emit();
    void playStudioQueueItem(cleaned, gen);
    return;
  }

  if (isVirtualRoutingActive() && externalTtsEndpoint.trim() && canUseAudio()) {
    activePlaybackKind = 'studio';
    emit();
    void tryPlayExternalTtsEndpoint(cleaned, gen).then((played) => {
      if (!played && gen === utteranceGen) {
        dispatchBrowserUtterance(cleaned, gen, true);
      }
    });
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
  if (monitorAudio && activePlaybackKind === 'studio') {
    try {
      applyAudioPitchPreservation(monitorAudio, nextRate);
    } catch {
      // Ignore monitor playbackRate errors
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
      if (monitorAudio) {
        monitorAudio.pause();
      }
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
        void playStudioQueueItem(lastSpokenText || currentText, utteranceGen);
      } else {
        applyAudioPitchPreservation(sharedAudio, rate);
        void sharedAudio.play();
        if (monitorAudio && localMonitorEnabled && isVirtualRoutingActive()) {
          applyAudioPitchPreservation(monitorAudio, rate);
          void monitorAudio.play().catch(() => {});
        }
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

export async function refreshAudioOutputDevices(): Promise<
  AudioOutputDeviceOption[]
> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    audioOutputDevices = [];
    hasHiddenAudioLabels = false;
    emit();
    return [];
  }

  audioOutputLoading = true;
  emit();

  try {
    const allDevices = await navigator.mediaDevices.enumerateDevices();
    const outputDevices = allDevices.filter((d) => d.kind === 'audiooutput');

    let hiddenCount = 0;
    let unnamedIndex = 1;
    const mapped: AudioOutputDeviceOption[] = [];
    const seenIds = new Set<string>();

    for (const d of outputDevices) {
      if (!d.deviceId || d.deviceId === 'default' || seenIds.has(d.deviceId)) {
        if (!d.label) hiddenCount += 1;
        continue;
      }
      seenIds.add(d.deviceId);
      const rawLabel = (d.label || '').trim();
      const hasRealLabel = rawLabel.length > 0;
      if (!hasRealLabel) hiddenCount += 1;
      const label = hasRealLabel
        ? rawLabel
        : `התקן שמע #${unnamedIndex++} (חסר אישור לשם)`;
      mapped.push({
        deviceId: d.deviceId,
        label,
        groupId: d.groupId || '',
        isLikelyVirtual: hasRealLabel && isLikelyVirtualAudioLabel(rawLabel),
        hasRealLabel,
      });
    }

    audioOutputDevices = mapped;
    hasHiddenAudioLabels = hiddenCount > 0 || (outputDevices.length === 0 && !selectedAudioOutputId);

    if (selectedAudioOutputId) {
      const matched = mapped.find((d) => d.deviceId === selectedAudioOutputId);
      if (matched && matched.hasRealLabel) {
        selectedAudioOutputLabel = matched.label;
        try {
          localStorage.setItem(AUDIO_OUTPUT_LABEL_STORAGE_KEY, matched.label);
        } catch {
          // Ignore storage error
        }
      }
    }

    return mapped;
  } catch {
    audioOutputError = 'לא ניתן היה לקרוא את רשימת התקני השמע מהדפדפן.';
    return [];
  } finally {
    audioOutputLoading = false;
    emit();
  }
}

export async function requestAudioOutputPermission(): Promise<boolean> {
  audioOutputError = null;
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    audioOutputError =
      'הדפדפן או הקישור הנוכחי (נדרש HTTPS) אינם תומכים בזיהוי התקני שמע.';
    emit();
    return false;
  }

  audioOutputLoading = true;
  emit();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) {
      track.stop();
    }
    await refreshAudioOutputDevices();
    return true;
  } catch (err) {
    const errName = err instanceof DOMException ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      audioOutputError =
        'הרשאת השמע נדחתה. יש לאשר גישה למיקרופון בדפדפן רק כדי להציג שמות התקנים (ההקלטה נסגרת מיד).';
    } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      audioOutputError = 'לא זוהו התקני שמע זמינים במחשב זה.';
    } else if (errName === 'NotReadableError') {
      audioOutputError = 'התקן השמע תפוס כרגע על ידי תוכנה אחרת.';
    } else {
      audioOutputError = 'לא ניתן היה לפתוח את רשימת ההתקנים. ודאו חיבור HTTPS מאובטח.';
    }
    return false;
  } finally {
    audioOutputLoading = false;
    emit();
  }
}

export async function setAudioOutputId(
  deviceId: string,
  explicitLabel?: string,
): Promise<boolean> {
  audioOutputError = null;
  const normalizedId = deviceId === 'default' ? '' : deviceId;
  selectedAudioOutputId = normalizedId;

  if (!normalizedId) {
    selectedAudioOutputLabel = '';
    virtualOutputNotice = null;
  } else {
    const matched = audioOutputDevices.find((d) => d.deviceId === normalizedId);
    selectedAudioOutputLabel =
      explicitLabel || matched?.label || selectedAudioOutputLabel || 'התקן חיצוני';
  }

  try {
    localStorage.setItem(AUDIO_OUTPUT_ID_STORAGE_KEY, normalizedId);
    localStorage.setItem(AUDIO_OUTPUT_LABEL_STORAGE_KEY, selectedAudioOutputLabel);
  } catch {
    // Ignore storage error
  }

  const audio = getSharedAudio();
  const ok = await applySinkIdToElement(audio, normalizedId);
  emit();
  return ok;
}

export function setLocalMonitorEnabled(enabled: boolean): void {
  localMonitorEnabled = enabled;
  try {
    localStorage.setItem(AUDIO_MONITOR_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage error
  }
  if (!enabled && monitorAudio) {
    try {
      monitorAudio.pause();
      monitorAudio.currentTime = 0;
    } catch {
      // Ignore stop error
    }
  }
  emit();
}

export function setExternalTtsEndpoint(url: string): void {
  const cleaned = url.trim();
  externalTtsEndpoint = cleaned;
  try {
    localStorage.setItem(EXTERNAL_TTS_ENDPOINT_STORAGE_KEY, cleaned);
  } catch {
    // Ignore storage error
  }
  emit();
}

export function testAudioOutput(): void {
  audioOutputError = null;
  speakHebrew('שלום', true);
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
  if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
    void refreshAudioOutputDevices();
    try {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        void refreshAudioOutputDevices();
      });
    } catch {
      // Ignore devicechange listener errors in restricted contexts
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
 * recordings (with pitch-preserved speed down to 0.5×), virtual microphone
 * output routing (`setSinkId`), and hardened browser SpeechSynthesis fallback.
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
    audioOutputDevices: state.audioOutputDevices,
    selectedAudioOutputId: state.selectedAudioOutputId,
    selectedAudioOutputLabel: state.selectedAudioOutputLabel,
    isVirtualOutputActive: state.isVirtualOutputActive,
    localMonitorEnabled: state.localMonitorEnabled,
    sinkIdSupported: state.sinkIdSupported,
    hasHiddenAudioLabels: state.hasHiddenAudioLabels,
    audioOutputLoading: state.audioOutputLoading,
    audioOutputError: state.audioOutputError,
    virtualOutputNotice: state.virtualOutputNotice,
    externalTtsEndpoint: state.externalTtsEndpoint,
    toggleSpeech: toggleSpeechEnabled,
    setSpeechEnabled,
    clearSpeechError,
    clearAudioOutputError,
    clearVirtualOutputNotice,
    setRate: setSpeechRate,
    cycleRate: cycleSpeechRate,
    setVoiceURI: setSpeechVoiceURI,
    setVoiceSource: setSpeechVoiceSource,
    setAudioOutputId,
    setLocalMonitorEnabled,
    setExternalTtsEndpoint,
    refreshAudioOutputDevices,
    requestAudioOutputPermission,
    testAudioOutput,
    speak,
    speakTokens,
    stop: stopSpeech,
    pause: pauseSpeech,
    resume: resumeSpeech,
    togglePause: togglePauseSpeech,
    restart: restartSpeech,
  };
}
