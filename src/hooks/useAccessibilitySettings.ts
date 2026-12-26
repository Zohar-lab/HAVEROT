import { useEffect, useSyncExternalStore } from 'react';

export type SymbolSize = 'sm' | 'md' | 'lg';
export type NiqqudMode = 'auto' | 'on' | 'off';

export interface AccessibilitySettings {
  symbolSize: SymbolSize;
  niqqudMode: NiqqudMode;
  highContrast: boolean;
  largeText: boolean;
  focusMode: boolean;
}

const STORAGE_KEY = 'kesher_haifa_a11y_settings_v1';

const DEFAULT_SETTINGS: AccessibilitySettings = {
  symbolSize: 'md',
  niqqudMode: 'auto',
  highContrast: false,
  largeText: false,
  focusMode: false,
};

function loadInitialSettings(): AccessibilitySettings {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_SETTINGS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AccessibilitySettings>;
    return {
      symbolSize:
        parsed.symbolSize === 'sm' || parsed.symbolSize === 'md' || parsed.symbolSize === 'lg'
          ? parsed.symbolSize
          : 'md',
      niqqudMode:
        parsed.niqqudMode === 'auto' || parsed.niqqudMode === 'on' || parsed.niqqudMode === 'off'
          ? parsed.niqqudMode
          : 'auto',
      highContrast: Boolean(parsed.highContrast),
      largeText: Boolean(parsed.largeText),
      focusMode: Boolean(parsed.focusMode),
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
  persistAndEmit({ ...currentSettings, ...patch });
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
    resetSettings: resetAccessibilitySettings,
  };
}
