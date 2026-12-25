// Validation constants mirrored verbatim from firebase-blueprint.json

export const ORG_EMAIL_REGEX = /^[^@\s]+@edu-haifa\.org(\.il)?$/i;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_REGEX = /^[a-zA-Z0-9._-]+$/;
export const STATION_CODE_REGEX = /^[A-Z0-9]{6}$/;

export const SUPER_ADMIN_EMAIL = '1001974053@edu-haifa.org.il';

export const ALLOWED_DOMAINS = ['edu-haifa.org', 'edu-haifa.org.il'] as const;
export type AllowedDomain = (typeof ALLOWED_DOMAINS)[number];

export const LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  ORG_HANDLE_MAX: 64,
  STATION_LABEL_MAX: 60,
  EMAIL_MAX: 120,
  ROOM_TITLE_MAX: 80,
  LAST_MESSAGE_MAX: 240,
  MESSAGE_TEXT_MAX: 2000,
  SIGNAL_PAYLOAD_MAX: 8000,
  STATION_CODE_LENGTH: 6,
  TOKEN_COUNT_MAX: 20,
  TOKEN_WORD_MAX: 30,
  TOKEN_EMOJI_MAX: 16,
  MODERATION_WORDS_MAX: 150,
  MODERATION_WORD_LEN_MAX: 40,
  ALERT_EXCERPT_MAX: 160,
  ALERT_MATCHED_MAX: 10,
  CIPHERTEXT_MAX: 8000,
  IV_MAX: 32,
  PUBLIC_KEY_MAX: 600,
  PHONE_MIN: 7,
  PHONE_MAX: 24,
  SCHOOL_NAME_MAX: 100,
  ROLE_TITLE_MAX: 80,
  REQUEST_NOTES_MAX: 300,
  FEEDBACK_SUBJECT_MAX: 100,
  FEEDBACK_MESSAGE_MAX: 1500,
} as const;

export const PHONE_REGEX = /^[0-9+\-\s()]{7,24}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAllowedOrgEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  return (
    normalized.length >= 5 &&
    normalized.length <= LIMITS.EMAIL_MAX &&
    ORG_EMAIL_REGEX.test(normalized)
  );
}

export function extractOrgIdentity(email: string): {
  orgHandle: string;
  domain: AllowedDomain;
} {
  const normalized = normalizeEmail(email);
  const [rawHandle = 'student', rawDomain = 'edu-haifa.org.il'] = normalized.split('@');
  const sanitizedHandle = rawHandle
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, LIMITS.ORG_HANDLE_MAX);
  const domain: AllowedDomain =
    rawDomain === 'edu-haifa.org' ? 'edu-haifa.org' : 'edu-haifa.org.il';
  return {
    orgHandle: sanitizedHandle || 'student',
    domain,
  };
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeStationCode(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LIMITS.STATION_CODE_LENGTH);
}

export function buildDirectRoomId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `dm_${first}_${second}`.slice(0, LIMITS.ID_MAX);
}

export function formatOrgAddress(orgHandle: string, domain: string): string {
  return `${orgHandle}@${domain}`;
}
