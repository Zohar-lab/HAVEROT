import { useEffect, useSyncExternalStore } from 'react';
import {
  clampDebounceMs,
  clampHoldMs,
  DEBOUNCE_MS_DEFAULT,
  HOLD_MS_DEFAULT,
} from '../lib/accessibilityInputController';

export type SymbolSize = 'sm' | 'md' | 'lg';
export type NiqqudMode = 'auto' | 'on' | 'off';
export type AccessibilityPresetId = 'standard' | 'cp_motor' | 'reading_focus';

export interface AccessibilitySettings {
  symbolSize: SymbolSize;
  niqqudMode: NiqqudMode;
  highContrast: boolean;
  largeText: boolean;
  focusMode: boolean;
  holdDwellEnabled: boolean;
  holdMs: number;
  releaseToCommit: boolean;
  debounceMs: number;
  phoneticPrediction: boolean;
  speakSuggestionOnFocus: boolean;
  dyslexiaTypography: boolean;
  disableAutoplayAnimations: boolean;
  maskedWords: string[];
}

const STORAGE_KEY = 'kesher_haifa_a11y_settings_v2';
const LEGACY_STORAGE_KEY = 'kesher_haifa_a11y_settings_v1';

const DEFAULT_SETTINGS: AccessibilitySettings = {
  symbolSize: 'md',
  niqqudMode: 'auto',
  highContrast: false,
  largeText: false,
  focusMode: false,
  holdDwellEnabled: false,
  holdMs: HOLD_MS_DEFAULT,
  releaseToCommit: false,
  debounceMs: DEBOUNCE_MS_DEFAULT,
  phoneticPrediction: true,
  speakSuggestionOnFocus: false,
  dyslexiaTypography: false,
  disableAutoplayAnimations: false,
  maskedWords: [],
};

export const ACCESSIBILITY_PRESETS: Record<
  AccessibilityPresetId,
  {
    id: AccessibilityPresetId;
    label: string;
    subtitle: string;
    patch: Partial<AccessibilitySettings>;
  }
> = {
  standard: {
    id: 'standard',
    label: 'רגיל',
    subtitle: 'ברירת מחדל מאוזנת לכיתה',
    patch: {
      symbolSize: 'md',
      highContrast: false,
      largeText: false,
      focusMode: false,
      holdDwellEnabled: false,
      holdMs: 250,
      releaseToCommit: false,
      debounceMs: 300,
      phoneticPrediction: true,
      speakSuggestionOnFocus: false,
      dyslexiaTypography: false,
      disableAutoplayAnimations: false,
    },
  },
  cp_motor: {
    id: 'cp_motor',
    label: 'נגישות מוטורית (CP)',
    subtitle: 'החזקה רציפה, שחרור לבחירה, מניעת כפילות וסמלים גדולים',
    patch: {
      symbolSize: 'lg',
      holdDwellEnabled: true,
      holdMs: 250,
      releaseToCommit: true,
      debounceMs: 300,
      phoneticPrediction: true,
      speakSuggestionOnFocus: true,
      largeText: true,
    },
  },
  reading_focus: {
    id: 'reading_focus',
    label: 'קריאה ומיקוד',
    subtitle: 'טיפוגרפיה מרווחת, ניבוי פונטי, הקראת הצעות והפחתת עומס',
    patch: {
      niqqudMode: 'on',
      dyslexiaTypography: true,
      phoneticPrediction: true,
      speakSuggestionOnFocus: true,
      focusMode: true,
      disableAutoplayAnimations: true,
      largeText: true,
    },
  },
};

function sanitizeMaskedWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((w): w is string => typeof w === 'string')
        .map((w) => w.trim())
        .filter((w) => w.length > 0 && w.length <= 40),
    ),
  ).slice(0, 120);
}

function loadInitialSettings(): AccessibilitySettings {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AccessibilitySettings>;
    return {
      symbolSize:
        parsed.symbolSize === 'sm' || parsed.symbolSize === 'md' || parsed.symbolSize === 'lg'
          ? parsed.symbolSize
          : DEFAULT_SETTINGS.symbolSize,
      niqqudMode:
        parsed.niqqudMode === 'auto' || parsed.niqqudMode === 'on' || parsed.niqqudMode === 'off'
          ? parsed.niqqudMode
          : DEFAULT_SETTINGS.niqqudMode,
      highContrast: Boolean(parsed.highContrast),
      largeText: Boolean(parsed.largeText),
      focusMode: Boolean(parsed.focusMode),
      holdDwellEnabled: Boolean(parsed.holdDwellEnabled),
      holdMs: parsed.holdMs !== undefined ? clampHoldMs(parsed.holdMs) : DEFAULT_SETTINGS.holdMs,
      releaseToCommit: Boolean(parsed.releaseToCommit),
      debounceMs:
        parsed.debounceMs !== undefined
          ? clampDebounceMs(parsed.debounceMs)
          : DEFAULT_SETTINGS.debounceMs,
      phoneticPrediction:
        parsed.phoneticPrediction !== undefined
          ? Boolean(parsed.phoneticPrediction)
          : DEFAULT_SETTINGS.phoneticPrediction,
      speakSuggestionOnFocus: Boolean(parsed.speakSuggestionOnFocus),
      dyslexiaTypography: Boolean(parsed.dyslexiaTypography),
      disableAutoplayAnimations: Boolean(parsed.disableAutoplayAnimations),
      maskedWords: sanitizeMaskedWords(parsed.maskedWords),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let currentSettings: AccessibilitySettings = loadInitialSettings();
const listeners = new Set<() => void>();

function applyDomClasses(s: AccessibilitySettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('a11y-high-contrast', s.highContrast);
  root.classList.toggle('a11y-large-text', s.largeText);
  root.classList.toggle('a11y-dyslexia-type', s.dyslexiaTypography);
  root.classList.toggle('a11y-reduced-motion', s.disableAutoplayAnimations);
}

applyDomClasses(currentSettings);

function persistAndEmit(next: AccessibilitySettings) {
  currentSettings = next;
  applyDomClasses(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors in restricted iframes
  }
  for (const listener of listeners) {
    listener();
  }
}

export function updateAccessibilitySettings(patch: Partial<AccessibilitySettings>): void {
  const next: AccessibilitySettings = {
    ...currentSettings,
    ...patch,
    holdMs: patch.holdMs !== undefined ? clampHoldMs(patch.holdMs) : currentSettings.holdMs,
    debounceMs:
      patch.debounceMs !== undefined
        ? clampDebounceMs(patch.debounceMs)
        : currentSettings.debounceMs,
    maskedWords:
      patch.maskedWords !== undefined
        ? sanitizeMaskedWords(patch.maskedWords)
        : currentSettings.maskedWords,
  };
  persistAndEmit(next);
}

export function applyAccessibilityPreset(presetId: AccessibilityPresetId): void {
  const preset = ACCESSIBILITY_PRESETS[presetId];
  if (!preset) return;
  updateAccessibilitySettings(preset.patch);
}

export function toggleMaskedWord(word: string): void {
  const clean = word.trim();
  if (!clean) return;
  const exists = currentSettings.maskedWords.includes(clean);
  updateAccessibilitySettings({
    maskedWords: exists
      ? currentSettings.maskedWords.filter((w) => w !== clean)
      : [...currentSettings.maskedWords, clean],
  });
}

export function clearMaskedWords(): void {
  updateAccessibilitySettings({ maskedWords: [] });
}

export function resetAccessibilitySettings(): void {
  persistAndEmit({ ...DEFAULT_SETTINGS });
}

export function resolveUseNiqqud(mode: NiqqudMode, defaultForRole: boolean): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return defaultForRole;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AccessibilitySettings {
  return currentSettings;
}

export function useAccessibilitySettings() {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    applyDomClasses(settings);
  }, [settings]);

  return {
    settings,
    updateSettings: updateAccessibilitySettings,
    applyPreset: applyAccessibilityPreset,
    toggleMaskedWord,
    clearMaskedWords,
    resetSettings: resetAccessibilitySettings,
  };
}
