import { useEffect, useSyncExternalStore } from 'react';

export type OsType =
  | 'ios'
  | 'ipados'
  | 'android'
  | 'windows'
  | 'macos'
  | 'chromeos'
  | 'linux'
  | 'other';

export type ScreenTier = 'compact' | 'tablet' | 'desktop';
export type ViewportOrientation = 'portrait' | 'landscape';
export type InputMode = 'touch' | 'keyboard' | 'pointer';
export type DetailLevel = 'essential' | 'balanced' | 'full';
export type DetailLevelOverride = 'auto' | DetailLevel;

export interface DeviceProfile {
  os: OsType;
  screenTier: ScreenTier;
  orientation: ViewportOrientation;
  width: number;
  height: number;
  isShortViewport: boolean;
  hasTouch: boolean;
  inputMode: InputMode;
  autoDetailLevel: DetailLevel;
  detailLevel: DetailLevel;
  detailLevelOverride: DetailLevelOverride;
  modifierKeyLabel: '⌘' | 'Ctrl';
}

const OVERRIDE_STORAGE_KEY = 'kesher_detail_level_override_v1';

export const SHORT_VIEWPORT_MAX_HEIGHT = 540;
export const COMPACT_MAX_WIDTH = 639;
export const TABLET_MAX_WIDTH = 1023;

interface EnvDescriptor {
  userAgent?: string;
  platform?: string;
  uaDataPlatform?: string;
  maxTouchPoints?: number;
}

export function detectOSFromEnv(env: EnvDescriptor): OsType {
  const uaData = (env.uaDataPlatform || '').toLowerCase();
  const ua = (env.userAgent || '').toLowerCase();
  const plat = (env.platform || '').toLowerCase();
  const touchPoints = env.maxTouchPoints ?? 0;

  // Check ChromeOS first because ChromeOS user agents also contain "linux"
  if (uaData.includes('chrome os') || uaData.includes('chromeos') || ua.includes('cros')) {
    return 'chromeos';
  }

  // iPadOS 13+ reports "MacIntel" with touch points > 1
  if (
    ua.includes('ipad') ||
    uaData.includes('ipados') ||
    ((plat.includes('mac') || ua.includes('macintosh')) && touchPoints > 1)
  ) {
    return 'ipados';
  }

  if (ua.includes('iphone') || ua.includes('ipod') || uaData === 'ios') {
    return 'ios';
  }

  if (ua.includes('android') || uaData.includes('android')) {
    return 'android';
  }

  if (uaData.includes('windows') || ua.includes('windows') || plat.startsWith('win')) {
    return 'windows';
  }

  if (uaData.includes('macos') || ua.includes('mac os') || ua.includes('macintosh') || plat.startsWith('mac')) {
    return 'macos';
  }

  if (uaData.includes('linux') || ua.includes('linux') || plat.includes('linux')) {
    return 'linux';
  }

  return 'other';
}

export function getModifierKeyLabel(os: OsType): '⌘' | 'Ctrl' {
  return os === 'macos' || os === 'ipados' || os === 'ios' ? '⌘' : 'Ctrl';
}

export function classifyScreenTier(width: number, height: number): {
  screenTier: ScreenTier;
  isShortViewport: boolean;
  orientation: ViewportOrientation;
} {
  const safeW = Math.max(0, width);
  const safeH = Math.max(0, height);
  const orientation: ViewportOrientation = safeW >= safeH ? 'landscape' : 'portrait';
  const isShortViewport = safeH > 0 && safeH <= SHORT_VIEWPORT_MAX_HEIGHT;

  if (safeW <= COMPACT_MAX_WIDTH || (isShortViewport && safeW <= TABLET_MAX_WIDTH)) {
    return { screenTier: 'compact', isShortViewport, orientation };
  }
  if (safeW <= TABLET_MAX_WIDTH) {
    return { screenTier: 'tablet', isShortViewport, orientation };
  }
  return { screenTier: 'desktop', isShortViewport, orientation };
}

export function computeAutoDetailLevel(
  screenTier: ScreenTier,
  isShortViewport: boolean,
): DetailLevel {
  if (screenTier === 'compact' || isShortViewport) {
    return 'essential';
  }
  if (screenTier === 'tablet') {
    return 'balanced';
  }
  return 'full';
}

export function resolveDetailLevel(
  autoLevel: DetailLevel,
  override: DetailLevelOverride,
): DetailLevel {
  return override === 'auto' ? autoLevel : override;
}

export function getOSDisplayLabel(os: OsType): string {
  switch (os) {
    case 'ios':
      return 'iOS (iPhone)';
    case 'ipados':
      return 'iPadOS';
    case 'android':
      return 'Android';
    case 'windows':
      return 'Windows';
    case 'macos':
      return 'macOS';
    case 'chromeos':
      return 'ChromeOS';
    case 'linux':
      return 'Linux';
    default:
      return 'מערכת לא מזוהה';
  }
}

export function getScreenTierDisplayLabel(
  tier: ScreenTier,
  isShortViewport: boolean,
  orientation: ViewportOrientation,
): string {
  const orientLabel = orientation === 'landscape' ? 'לרוחב' : 'לאורך';
  if (tier === 'compact' && isShortViewport) return `מסך קטן ונמוך (${orientLabel})`;
  if (tier === 'compact') return `מסך קטן (${orientLabel})`;
  if (tier === 'tablet' && isShortViewport) return `טאבלט נמוך (${orientLabel})`;
  if (tier === 'tablet') return `מסך בינוני / טאבלט (${orientLabel})`;
  if (isShortViewport) return `מסך רחב ונמוך (${orientLabel})`;
  return `מסך גדול (${orientLabel})`;
}

export function getInputModeDisplayLabel(inputMode: InputMode): string {
  switch (inputMode) {
    case 'touch':
      return 'מגע';
    case 'keyboard':
      return 'מקלדת';
    default:
      return 'עכבר / מצביע';
  }
}

export function getDetailLevelDisplayLabel(level: DetailLevel): string {
  switch (level) {
    case 'essential':
      return 'תמציתי (עיקר בלבד)';
    case 'balanced':
      return 'מאוזן';
    default:
      return 'מלא';
  }
}

function readStoredOverride(): DetailLevelOverride {
  try {
    if (typeof localStorage === 'undefined') return 'auto';
    const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
    if (raw === 'essential' || raw === 'balanced' || raw === 'full' || raw === 'auto') {
      return raw;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

function readInitialHasTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const noHover = Boolean(window.matchMedia?.('(hover: none)').matches);
  const touchPts = nav?.maxTouchPoints ?? 0;
  return coarse || (noHover && touchPts > 0) || touchPts > 0;
}

function readInitialInputMode(hasTouch: boolean): InputMode {
  if (typeof window === 'undefined') return 'pointer';
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  if (coarse) return 'touch';
  return hasTouch && Boolean(window.matchMedia?.('(hover: none)').matches) ? 'touch' : 'pointer';
}

function readEnvOs(): OsType {
  if (typeof navigator === 'undefined') return 'other';
  const navWithUAD = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  return detectOSFromEnv({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    uaDataPlatform: navWithUAD.userAgentData?.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

function buildProfile(override?: DetailLevelOverride, inputModeOverride?: InputMode): DeviceProfile {
  const os = readEnvOs();
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 800;
  const hasTouch = readInitialHasTouch();
  const { screenTier, isShortViewport, orientation } = classifyScreenTier(width, height);
  const autoDetailLevel = computeAutoDetailLevel(screenTier, isShortViewport);
  const detailLevelOverride = override ?? readStoredOverride();
  const detailLevel = resolveDetailLevel(autoDetailLevel, detailLevelOverride);
  const inputMode = inputModeOverride ?? readInitialInputMode(hasTouch);

  return {
    os,
    screenTier,
    orientation,
    width,
    height,
    isShortViewport,
    hasTouch,
    inputMode,
    autoDetailLevel,
    detailLevel,
    detailLevelOverride,
    modifierKeyLabel: getModifierKeyLabel(os),
  };
}

let currentProfile: DeviceProfile = buildProfile();
let listenersAttached = false;
const subscribers = new Set<() => void>();

function syncRootDataAttributes(profile: DeviceProfile) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-os', profile.os);
  root.setAttribute('data-screen-tier', profile.screenTier);
  root.setAttribute('data-input-mode', profile.inputMode);
  root.setAttribute('data-detail-level', profile.detailLevel);
  root.setAttribute('data-short-viewport', profile.isShortViewport ? 'true' : 'false');
  root.setAttribute('data-orientation', profile.orientation);
}

function areProfilesEqual(a: DeviceProfile, b: DeviceProfile): boolean {
  return (
    a.os === b.os &&
    a.screenTier === b.screenTier &&
    a.orientation === b.orientation &&
    a.width === b.width &&
    a.height === b.height &&
    a.isShortViewport === b.isShortViewport &&
    a.hasTouch === b.hasTouch &&
    a.inputMode === b.inputMode &&
    a.autoDetailLevel === b.autoDetailLevel &&
    a.detailLevel === b.detailLevel &&
    a.detailLevelOverride === b.detailLevelOverride &&
    a.modifierKeyLabel === b.modifierKeyLabel
  );
}

function emitProfile(next: DeviceProfile) {
  if (areProfilesEqual(currentProfile, next)) return;
  currentProfile = next;
  syncRootDataAttributes(next);
  for (const sub of subscribers) {
    sub();
  }
}

export function setDetailLevelOverride(nextOverride: DetailLevelOverride): void {
  try {
    localStorage.setItem(OVERRIDE_STORAGE_KEY, nextOverride);
  } catch {
    // Ignore restricted storage errors
  }
  const next = buildProfile(nextOverride, currentProfile.inputMode);
  emitProfile(next);
}

function attachGlobalListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  let resizeRaf: number | null = null;
  const handleViewportChange = () => {
    if (resizeRaf !== null) window.cancelAnimationFrame(resizeRaf);
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = null;
      const next = buildProfile(currentProfile.detailLevelOverride, currentProfile.inputMode);
      emitProfile(next);
    });
  };

  const handlePointerDown = (e: PointerEvent) => {
    const nextMode: InputMode =
      e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'pointer';
    if (nextMode !== currentProfile.inputMode) {
      emitProfile({ ...currentProfile, inputMode: nextMode });
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const isNavOrShortcut =
      e.key === 'Tab' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'Home' ||
      e.key === 'End' ||
      e.key === 'Enter' ||
      e.key === 'Escape' ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey;
    if (isNavOrShortcut && currentProfile.inputMode !== 'keyboard') {
      emitProfile({ ...currentProfile, inputMode: 'keyboard' });
    }
  };

  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.addEventListener('orientationchange', handleViewportChange, { passive: true });
  window.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
  window.addEventListener('keydown', handleKeyDown, { passive: true, capture: true });

  const coarseMq = window.matchMedia?.('(pointer: coarse)');
  coarseMq?.addEventListener?.('change', (ev) => {
    const nextMode: InputMode = ev.matches ? 'touch' : 'pointer';
    emitProfile({
      ...currentProfile,
      hasTouch: ev.matches || (navigator.maxTouchPoints ?? 0) > 0,
      inputMode: nextMode,
    });
  });

  syncRootDataAttributes(currentProfile);
}

attachGlobalListeners();

function subscribe(listener: () => void): () => void {
  attachGlobalListeners();
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

function getSnapshot(): DeviceProfile {
  return currentProfile;
}

export function useDeviceProfile() {
  const profile = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    syncRootDataAttributes(profile);
  }, [profile]);

  return {
    ...profile,
    isCompact: profile.screenTier === 'compact',
    isTablet: profile.screenTier === 'tablet',
    isDesktop: profile.screenTier === 'desktop',
    isEssential: profile.detailLevel === 'essential',
    isBalanced: profile.detailLevel === 'balanced',
    isFull: profile.detailLevel === 'full',
    isTouch: profile.inputMode === 'touch',
    isKeyboard: profile.inputMode === 'keyboard',
    setDetailLevelOverride,
  };
}
