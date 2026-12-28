// Validation constants mirrored verbatim from firebase-blueprint.json

export const DOMAIN_REGEX =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const ORG_EMAIL_REGEX =
  /^[^@\s]+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const HANDLE_REGEX = /^[a-zA-Z0-9._-]+$/;
export const STATION_CODE_REGEX = /^[A-Z0-9]{6}$/;

export const SUPER_ADMIN_EMAIL = '1001974053@edu-haifa.org.il';
export const SUPER_ADMIN_EMAILS = [
  '1001974053@edu-haifa.org.il',
  '1001974053@edu-haifa.org',
] as const;

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  return (SUPER_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

/** Primary legacy organization domain group (edu-haifa.org and edu-haifa.org.il share one tenant). */
export const ALLOWED_DOMAINS = ['edu-haifa.org', 'edu-haifa.org.il'] as const;
export type AllowedDomain = string;

export const LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  ORG_HANDLE_MAX: 64,
  DOMAIN_MAX: 80,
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
  CUSTOM_SYMBOL_WORD_MAX: 30,
  CUSTOM_SYMBOL_NIQQUD_MAX: 48,
  CUSTOM_SYMBOL_FAMILY_MAX: 32,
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
  INCIDENT_REASON_MAX: 240,
  SOURCE_GROUP_MAX: 80,
  CLIENT_INFO_MAX: 120,
  CONTRIB_TITLE_MAX: 60,
  CONTRIB_NIQQUD_MAX: 80,
  CONTRIB_NOTES_MAX: 240,
  REPOSITORY_DOMAINS_MAX: 10,
} as const;

export interface RepositoryDomainMeta {
  id: string;
  label: string;
  description: string;
}

export const REPOSITORY_DOMAINS: RepositoryDomainMeta[] = [
  { id: 'feelings', label: 'רגשות ותחושות', description: 'ביטוי רגשי, מצב רוח ותחושות' },
  { id: 'classroom', label: 'כיתה ולמידה', description: 'שיעורים, הוראות, שאלות ועבודת צוות' },
  { id: 'recess', label: 'הפסקה וחצר', description: 'משחק, חברים, תורות ושתייה' },
  { id: 'regulation', label: 'ויסות והרגעה', description: 'הפסקות, שקט, נשימה ומד אנרגיה' },
  { id: 'daily_life', label: 'בית ויומיום', description: 'שגרה, הסעות, ציוד ואוכל' },
  { id: 'social_scripts', label: 'תסריטים חברתיים', description: 'פנייה לחברים, תיקון אי-הבנה והומור' },
];

export const REPOSITORY_DOMAIN_IDS = REPOSITORY_DOMAINS.map((d) => d.id);

export const REPOSITORY_ROLE_LABELS: Record<
  'super_admin' | 'teacher' | 'editor' | 'domain_editor' | 'recommender' | 'student',
  string
> = {
  super_admin: 'מנהל על',
  teacher: 'מורה / צוות חינוכי',
  editor: 'עורך מאגר ראשי',
  domain_editor: 'עורך מנהל תחום',
  recommender: 'ממליץ תוכן',
  student: 'תלמיד / משתמש',
};

// Anti-flood & classroom capacity limits (30 students max)
export const ANTI_FLOOD_LIMITS = {
  CLASS_MAX_STUDENTS: 30,
  USER_MIN_INTERVAL_MS: 10_000, // Hard cap: max 1 request per 10 seconds per user
  USER_SUSPENSION_MS: 60_000, // 1 minute suspension on spam / Enter flood / burst abuse
  ENTER_FLOOD_COUNT: 5, // 5+ Enter presses in 3 seconds
  ENTER_FLOOD_WINDOW_MS: 3_000,
  RATE_VIOLATION_BURST_COUNT: 3, // 3+ blocked attempts in 15 seconds triggers suspension
  RATE_VIOLATION_WINDOW_MS: 15_000,
  CHAR_REPEAT_SUBMIT_THRESHOLD: 6, // e.g. אאאאאא or aaaaaa
  CHAR_REPEAT_LIVE_THRESHOLD: 8, // live typing burst trigger
  PATTERN_REPEAT_THRESHOLD: 4, // 2-4 char chunk repeated 4+ times (e.g. abababab)
  LONG_SINGLE_WORD_THRESHOLD: 45, // 45+ consecutive non-space chars
  GATEWAY_WINDOW_MS: 10_000,
  GATEWAY_MAX_REQUESTS_PER_WINDOW: 30, // 30 students * 1 req / 10s
  GATEWAY_INCIDENT_THRESHOLD: 4, // 4 flood incidents in 60s triggers temporary gateway block
  GATEWAY_INCIDENT_WINDOW_MS: 60_000,
  GATEWAY_BLOCK_MS: 120_000, // 2 minutes temporary gateway / address-group block
  INCIDENT_REPORT_THROTTLE_MS: 10_000, // Prevent incident logger from amplifying floods
} as const;

export const PHONE_REGEX = /^[0-9+\-\s()]{7,24}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeDomain(domain: string | null | undefined): string {
  if (!domain) return '';
  return domain.trim().toLowerCase();
}

/**
 * Normalizes a domain into its communication tenant boundary.
 * Legacy Haifa domains `edu-haifa.org` and `edu-haifa.org.il` remain one tenant;
 * every other verified domain is strictly isolated to users on that exact domain.
 */
export function getTenantDomain(domainOrEmail: string | null | undefined): string {
  if (!domainOrEmail) return '';
  const cleaned = domainOrEmail.trim().toLowerCase();
  const rawDomain = cleaned.includes('@') ? cleaned.split('@')[1] || '' : cleaned;
  if (rawDomain === 'edu-haifa.org' || rawDomain === 'edu-haifa.org.il') {
    return 'edu-haifa.org';
  }
  return rawDomain;
}

export function isSameTenantDomain(
  domainA: string | null | undefined,
  domainB: string | null | undefined,
): boolean {
  const a = getTenantDomain(domainA);
  const b = getTenantDomain(domainB);
  return Boolean(a && b && a === b);
}

export function isValidDomain(domain: string | null | undefined): boolean {
  const normalized = normalizeDomain(domain);
  return (
    normalized.length >= 3 &&
    normalized.length <= LIMITS.DOMAIN_MAX &&
    DOMAIN_REGEX.test(normalized)
  );
}

/**
 * Any syntactically valid verified Google account email is permitted to sign in,
 * while all messaging and collaboration remain strictly isolated per domain.
 */
export function isAllowedOrgEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  const parts = normalized.split('@');
  if (parts.length !== 2) return false;
  return (
    normalized.length >= 5 &&
    normalized.length <= LIMITS.EMAIL_MAX &&
    ORG_EMAIL_REGEX.test(normalized) &&
    isValidDomain(parts[1])
  );
}

export function extractOrgIdentity(email: string): {
  orgHandle: string;
  domain: AllowedDomain;
} {
  const normalized = normalizeEmail(email);
  const [rawHandle = 'user', rawDomain = 'edu-haifa.org.il'] = normalized.split('@');
  const sanitizedHandle = rawHandle
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, LIMITS.ORG_HANDLE_MAX);
  const domain = normalizeDomain(rawDomain).slice(0, LIMITS.DOMAIN_MAX);
  return {
    orgHandle: sanitizedHandle || 'user',
    domain: isValidDomain(domain) ? domain : 'edu-haifa.org.il',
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
