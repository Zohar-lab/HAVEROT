import { ANTI_FLOOD_LIMITS, LIMITS } from './validation';
import type { FloodIncidentAction, FloodIncidentType } from '../types';

const STORAGE_PREFIX = 'kesher_haifa_antiflood_v1_';
const GATEWAY_LOCAL_KEY = 'kesher_haifa_gateway_block_v1';

interface LocalUserFloodState {
  lastActionAtMs: number;
  suspendedUntilMs: number;
  enterTimestamps: number[];
  violationTimestamps: number[];
  incidentReportAtMs: number;
  actionTimestamps: number[];
}

interface LocalGatewayState {
  blockedUntilMs: number;
  reason: string;
  sourceGroup: string;
}

export interface SpamDetectionResult {
  isSpam: boolean;
  reason: string;
  sampleType: 'repeated_char' | 'repeated_pattern' | 'long_token' | null;
}

export interface ActionCheckResult {
  allowed: boolean;
  code: 'ok' | 'rate_limit' | 'suspended' | 'gateway_blocked' | 'spam';
  retryAfterMs: number;
  shouldSuspend: boolean;
  suspendedUntilMs: number;
  incidentType?: FloodIncidentType;
  reason: string;
  requestsInWindow: number;
  windowSeconds: number;
}

function emptyUserState(): LocalUserFloodState {
  return {
    lastActionAtMs: 0,
    suspendedUntilMs: 0,
    enterTimestamps: [],
    violationTimestamps: [],
    incidentReportAtMs: 0,
    actionTimestamps: [],
  };
}

function loadUserState(uid: string): LocalUserFloodState {
  if (!uid) return emptyUserState();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return emptyUserState();
    const parsed = JSON.parse(raw) as Partial<LocalUserFloodState>;
    return {
      lastActionAtMs: typeof parsed.lastActionAtMs === 'number' ? parsed.lastActionAtMs : 0,
      suspendedUntilMs: typeof parsed.suspendedUntilMs === 'number' ? parsed.suspendedUntilMs : 0,
      enterTimestamps: Array.isArray(parsed.enterTimestamps)
        ? parsed.enterTimestamps.filter((n): n is number => typeof n === 'number')
        : [],
      violationTimestamps: Array.isArray(parsed.violationTimestamps)
        ? parsed.violationTimestamps.filter((n): n is number => typeof n === 'number')
        : [],
      incidentReportAtMs:
        typeof parsed.incidentReportAtMs === 'number' ? parsed.incidentReportAtMs : 0,
      actionTimestamps: Array.isArray(parsed.actionTimestamps)
        ? parsed.actionTimestamps.filter((n): n is number => typeof n === 'number')
        : [],
    };
  } catch {
    return emptyUserState();
  }
}

function saveUserState(uid: string, state: LocalUserFloodState): void {
  if (!uid) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // Ignore storage restriction errors
  }
}

export function loadLocalGatewayBlock(): LocalGatewayState {
  try {
    const raw = localStorage.getItem(GATEWAY_LOCAL_KEY);
    if (!raw) return { blockedUntilMs: 0, reason: '', sourceGroup: '' };
    const parsed = JSON.parse(raw) as Partial<LocalGatewayState>;
    return {
      blockedUntilMs: typeof parsed.blockedUntilMs === 'number' ? parsed.blockedUntilMs : 0,
      reason: typeof parsed.reason === 'string' ? parsed.reason : '',
      sourceGroup: typeof parsed.sourceGroup === 'string' ? parsed.sourceGroup : '',
    };
  } catch {
    return { blockedUntilMs: 0, reason: '', sourceGroup: '' };
  }
}

export function saveLocalGatewayBlock(blockedUntilMs: number, reason: string, sourceGroup: string): void {
  try {
    if (blockedUntilMs <= Date.now()) {
      localStorage.removeItem(GATEWAY_LOCAL_KEY);
      return;
    }
    localStorage.setItem(
      GATEWAY_LOCAL_KEY,
      JSON.stringify({ blockedUntilMs, reason, sourceGroup }),
    );
  } catch {
    // Ignore storage errors
  }
}

/**
 * Generates a privacy-safe organizational address-group identifier without collecting raw IPs.
 */
export function buildClientSourceGroup(domain: string, stationLabel = ''): string {
  const tz =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'local' : 'local';
  const lang = typeof navigator !== 'undefined' ? navigator.language || 'he' : 'he';
  const raw = `${domain}|${tz}|${lang}|${stationLabel.trim().toLowerCase().slice(0, 12)}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const tag = (hash >>> 0).toString(16).padStart(8, '0');
  const safeDomain = domain.replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 40) || 'org';
  return `${safeDomain}#grp-${tag}`.slice(0, LIMITS.SOURCE_GROUP_MAX);
}

/**
 * Compact browser/device summary for exact incident logging (no cookies or raw PII).
 */
export function getCompactClientInfo(): string {
  if (typeof navigator === 'undefined') return 'unknown-client';
  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = 'OS';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  const screenTag =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '';
  return `${os} · ${browser}${screenTag ? ` · ${screenTag}` : ''}`.slice(0, LIMITS.CLIENT_INFO_MAX);
}

/**
 * Detects repeated-character or repeated-pattern spam sequences while avoiding false positives
 * for normal Hebrew/AAC messages (e.g., "כןןן", "חחח").
 */
export function detectTextSpam(
  rawText: string,
  mode: 'submit' | 'live' = 'submit',
): SpamDetectionResult {
  const text = rawText.trim();
  if (!text) {
    return { isSpam: false, reason: '', sampleType: null };
  }

  const repeatLimit =
    mode === 'live'
      ? ANTI_FLOOD_LIMITS.CHAR_REPEAT_LIVE_THRESHOLD
      : ANTI_FLOOD_LIMITS.CHAR_REPEAT_SUBMIT_THRESHOLD;

  // 1) Identical character repeated consecutively (e.g., אאאאאא / aaaaaa / !!!!!!)
  const singleRepeatRegex = new RegExp(`(.)\\1{${repeatLimit - 1},}`, 'u');
  if (singleRepeatRegex.test(text)) {
    return {
      isSpam: true,
      sampleType: 'repeated_char',
      reason: `זוהה רצף של תו זהה החוזר ${repeatLimit}+ פעמים ברציפות`,
    };
  }

  // 2) Short 2-4 char chunk repeated 4+ times consecutively (e.g., abababab / חלחלחלחל)
  const stripped = text.replace(/\s+/g, '');
  const patternRegex = new RegExp(
    `(.{2,4})\\1{${ANTI_FLOOD_LIMITS.PATTERN_REPEAT_THRESHOLD - 1},}`,
    'u',
  );
  if (patternRegex.test(stripped)) {
    return {
      isSpam: true,
      sampleType: 'repeated_pattern',
      reason: `זוהה דפוס תווים החוזר ${ANTI_FLOOD_LIMITS.PATTERN_REPEAT_THRESHOLD}+ פעמים ברציפות`,
    };
  }

  // 3) Single unbroken gibberish token with no spaces (45+ chars)
  const tokens = text.split(/\s+/);
  for (const tok of tokens) {
    if (tok.length >= ANTI_FLOOD_LIMITS.LONG_SINGLE_WORD_THRESHOLD) {
      return {
        isSpam: true,
        sampleType: 'long_token',
        reason: `זוהה רצף ארוך במיוחד של ${tok.length} תווים ללא רווח`,
      };
    }
  }

  return { isSpam: false, reason: '', sampleType: null };
}

export function getUserCooldownStatus(
  uid: string,
  remoteSuspendedUntilMs = 0,
  remoteLastActionAtMs = 0,
  remoteGatewayBlockedUntilMs = 0,
  now = Date.now(),
): {
  cooldownRemainingMs: number;
  suspendedRemainingMs: number;
  gatewayRemainingMs: number;
} {
  const state = loadUserState(uid);
  const localGw = loadLocalGatewayBlock();

  const lastAction = Math.max(state.lastActionAtMs, remoteLastActionAtMs);
  const cooldownUntil = lastAction > 0 ? lastAction + ANTI_FLOOD_LIMITS.USER_MIN_INTERVAL_MS : 0;
  const suspendedUntil = Math.max(state.suspendedUntilMs, remoteSuspendedUntilMs);
  const gatewayUntil = Math.max(localGw.blockedUntilMs, remoteGatewayBlockedUntilMs);

  return {
    cooldownRemainingMs: Math.max(0, cooldownUntil - now),
    suspendedRemainingMs: Math.max(0, suspendedUntil - now),
    gatewayRemainingMs: Math.max(0, gatewayUntil - now),
  };
}

export function syncRemoteRateLimitState(
  uid: string,
  remoteLastActionAtMs: number,
  remoteSuspendedUntilMs: number,
): void {
  const state = loadUserState(uid);
  let changed = false;
  if (remoteLastActionAtMs > state.lastActionAtMs) {
    state.lastActionAtMs = remoteLastActionAtMs;
    changed = true;
  }
  // If remote suspension was explicitly lifted by teacher (remoteSuspendedUntilMs <= now and older than local),
  // clear local suspension when the teacher timestamp is strictly newer than our action.
  if (remoteSuspendedUntilMs !== state.suspendedUntilMs) {
    state.suspendedUntilMs = remoteSuspendedUntilMs;
    changed = true;
  }
  if (changed) {
    saveUserState(uid, state);
  }
}

export function clearLocalUserSuspension(uid: string): void {
  const state = loadUserState(uid);
  state.suspendedUntilMs = 0;
  state.violationTimestamps = [];
  state.enterTimestamps = [];
  saveUserState(uid, state);
}

export function applyUserSuspension(uid: string, now = Date.now()): number {
  const state = loadUserState(uid);
  const until = Math.max(state.suspendedUntilMs, now + ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS);
  state.suspendedUntilMs = until;
  saveUserState(uid, state);
  return until;
}

export function recordSuccessfulUserAction(uid: string, now = Date.now()): void {
  const state = loadUserState(uid);
  state.lastActionAtMs = now;
  state.actionTimestamps = [...state.actionTimestamps, now].filter(
    (t) => now - t <= ANTI_FLOOD_LIMITS.USER_MIN_INTERVAL_MS * 2,
  );
  saveUserState(uid, state);
}

/**
 * Checks if pressing Enter constitutes an Enter-key flooding attack (5+ presses in 3s).
 */
export function registerEnterPress(
  uid: string,
  now = Date.now(),
): {
  flooded: boolean;
  count: number;
  suspendedUntilMs: number;
} {
  const state = loadUserState(uid);
  const recent = [...state.enterTimestamps, now].filter(
    (t) => now - t <= ANTI_FLOOD_LIMITS.ENTER_FLOOD_WINDOW_MS,
  );
  state.enterTimestamps = recent;

  if (recent.length >= ANTI_FLOOD_LIMITS.ENTER_FLOOD_COUNT) {
    const until = Math.max(state.suspendedUntilMs, now + ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS);
    state.suspendedUntilMs = until;
    state.enterTimestamps = [];
    saveUserState(uid, state);
    return {
      flooded: true,
      count: recent.length,
      suspendedUntilMs: until,
    };
  }

  saveUserState(uid, state);
  return {
    flooded: false,
    count: recent.length,
    suspendedUntilMs: state.suspendedUntilMs,
  };
}

/**
 * Validates whether a user action is permitted under:
 * 1) Temporary gateway/address-group block (for non-staff)
 * 2) 1-minute user suspension
 * 3) Hard 1-request-per-10-seconds per-user cap
 * 4) Repeated spam / burst escalation
 */
export function checkUserActionAllowed(params: {
  uid: string;
  isStaff: boolean;
  action: FloodIncidentAction;
  remoteSuspendedUntilMs?: number;
  remoteLastActionAtMs?: number;
  remoteGatewayBlockedUntilMs?: number;
  textToCheck?: string;
  now?: number;
}): ActionCheckResult {
  const now = params.now ?? Date.now();
  const state = loadUserState(params.uid);
  const localGw = loadLocalGatewayBlock();

  const gatewayUntil = Math.max(localGw.blockedUntilMs, params.remoteGatewayBlockedUntilMs ?? 0);
  if (!params.isStaff && gatewayUntil > now) {
    return {
      allowed: false,
      code: 'gateway_blocked',
      retryAfterMs: gatewayUntil - now,
      shouldSuspend: false,
      suspendedUntilMs: 0,
      incidentType: 'gateway_flood_block',
      reason: 'חסימת מבוא זמנית פעילה עקב זיהוי הצפת בקשות ברשת',
      requestsInWindow: 1,
      windowSeconds: Math.round(ANTI_FLOOD_LIMITS.GATEWAY_BLOCK_MS / 1000),
    };
  }

  const suspendedUntil = Math.max(state.suspendedUntilMs, params.remoteSuspendedUntilMs ?? 0);
  if (suspendedUntil > now) {
    return {
      allowed: false,
      code: 'suspended',
      retryAfterMs: suspendedUntil - now,
      shouldSuspend: false,
      suspendedUntilMs: suspendedUntil,
      incidentType: 'user_suspension',
      reason: 'המשתמש מושהה זמנית לדקה בעקבות זיהוי הצפה',
      requestsInWindow: state.violationTimestamps.length + 1,
      windowSeconds: Math.round(ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS / 1000),
    };
  }

  // Check spam sequence before allowing send
  if (params.textToCheck) {
    const spam = detectTextSpam(params.textToCheck, 'submit');
    if (spam.isSpam) {
      const until = applyUserSuspension(params.uid, now);
      return {
        allowed: false,
        code: 'spam',
        retryAfterMs: until - now,
        shouldSuspend: true,
        suspendedUntilMs: until,
        incidentType: 'char_spam',
        reason: `${spam.reason} — המשתמש הושהה לדקה`,
        requestsInWindow: 1,
        windowSeconds: Math.round(ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS / 1000),
      };
    }
  }

  // Hard cap: max 1 request per 10 seconds per user
  const lastAction = Math.max(state.lastActionAtMs, params.remoteLastActionAtMs ?? 0);
  const nextAllowedAt = lastAction > 0 ? lastAction + ANTI_FLOOD_LIMITS.USER_MIN_INTERVAL_MS : 0;
  if (nextAllowedAt > now) {
    const recentViolations = [...state.violationTimestamps, now].filter(
      (t) => now - t <= ANTI_FLOOD_LIMITS.RATE_VIOLATION_WINDOW_MS,
    );
    state.violationTimestamps = recentViolations;

    const shouldSuspend = recentViolations.length >= ANTI_FLOOD_LIMITS.RATE_VIOLATION_BURST_COUNT;
    let suspendedUntilMs = 0;
    if (shouldSuspend) {
      suspendedUntilMs = now + ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS;
      state.suspendedUntilMs = suspendedUntilMs;
      state.violationTimestamps = [];
    }
    saveUserState(params.uid, state);

    return {
      allowed: false,
      code: shouldSuspend ? 'suspended' : 'rate_limit',
      retryAfterMs: shouldSuspend ? ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS : nextAllowedAt - now,
      shouldSuspend,
      suspendedUntilMs,
      incidentType: shouldSuspend ? 'user_suspension' : 'rate_limit',
      reason: shouldSuspend
        ? `חריגה חוזרת מקצב בקשה אחת ל-10 שניות (${recentViolations.length} ניסיונות ב-15 שנ׳) — המשתמש הושהה לדקה`
        : 'מותר לשלוח בקשה אחת בלבד כל 10 שניות למשתמש',
      requestsInWindow: recentViolations.length + 1,
      windowSeconds: shouldSuspend
        ? Math.round(ANTI_FLOOD_LIMITS.RATE_VIOLATION_WINDOW_MS / 1000)
        : Math.round(ANTI_FLOOD_LIMITS.USER_MIN_INTERVAL_MS / 1000),
    };
  }

  return {
    allowed: true,
    code: 'ok',
    retryAfterMs: 0,
    shouldSuspend: false,
    suspendedUntilMs: 0,
    reason: '',
    requestsInWindow: 1,
    windowSeconds: Math.round(ANTI_FLOOD_LIMITS.USER_MIN_INTERVAL_MS / 1000),
  };
}

/**
 * Throttles incident log writes to prevent flooding Firestore with incident documents.
 * Escalations (suspension & gateway block) bypass throttling once.
 */
export function shouldWriteIncidentToDb(
  uid: string,
  type: FloodIncidentType,
  now = Date.now(),
): boolean {
  if (type === 'user_suspension' || type === 'gateway_flood_block' || type === 'char_spam' || type === 'enter_flood') {
    const state = loadUserState(uid);
    // Still cap escalations to max 1 per 4 seconds to avoid runaway writes
    if (now - state.incidentReportAtMs < 4_000) return false;
    state.incidentReportAtMs = now;
    saveUserState(uid, state);
    return true;
  }

  const state = loadUserState(uid);
  if (now - state.incidentReportAtMs < ANTI_FLOOD_LIMITS.INCIDENT_REPORT_THROTTLE_MS) {
    return false;
  }
  state.incidentReportAtMs = now;
  saveUserState(uid, state);
  return true;
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) {
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }
  return `${sec} שנ׳`;
}
