import { LIMITS } from './validation';

/**
 * Default Hebrew & common English offensive, violent, or bullying word/phrase list.
 * Teachers and the Super Admin can customize, add, or remove entries in the admin panel.
 */
export const DEFAULT_BLOCKED_WORDS: string[] = [
  // Violence & physical threats
  'להרוג',
  'אהרוג',
  'תהרוג',
  'נהרוג',
  'להרביץ',
  'ארביץ',
  'תרביץ',
  'מכות',
  'לפגוע',
  'אפגע',
  'סכין',
  'אקדח',
  'לשרוף',
  'לשבור לך',
  'אני אהרוג',
  'ארצח',
  'רצח',
  'לרצוח',
  'אלימות',
  'איום',
  'תמות',
  'שתמות',
  'שתישרף',
  'תתאבד',
  'להתאבד',
  // Insults & bullying
  'מטומטם',
  'מטומטמת',
  'טיפש',
  'טיפשה',
  'מפגר',
  'מפגרת',
  'דביל',
  'דבילית',
  'אידיוט',
  'אידיוטית',
  'מכוער',
  'מכוערת',
  'שמן מגעיל',
  'אפס',
  'לוזר',
  'זבל',
  'חרא',
  'סתום',
  'סתמי',
  'שתוק',
  'שתקי',
  'תסתום',
  'תמותי',
  'לעזאזל',
  'בן זונה',
  'בת זונה',
  'זונה',
  'מניאק',
  'בן כלב',
  'כלבה',
  'שמוק',
  'מגעיל',
  'מגעילה',
  'שונא אותך',
  'שונאת אותך',
  'חרם',
  'נעשה עליך חרם',
  'תעוף מפה',
  'עוף מפה',
  // Common English equivalents
  'kill',
  'murder',
  'hate you',
  'stupid',
  'idiot',
  'dumb',
  'shut up',
  'die',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];

const NIKKUD_REGEX = /[\u0591-\u05C7]/g;
const PUNCT_REGEX = /[^\u0590-\u05FFa-zA-Z0-9\s]/g;
const HEBREW_PREFIXES = new Set(['ה', 'ב', 'ל', 'מ', 'ו', 'כ', 'ש']);

export function normalizeForModeration(text: string): string {
  return text
    .toLowerCase()
    .replace(NIKKUD_REGEX, '')
    .replace(PUNCT_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeWordEntry(word: string): string {
  return normalizeForModeration(word).slice(0, LIMITS.MODERATION_WORD_LEN_MAX);
}

/**
 * Checks whether a single word token matches a blocked single-word term,
 * allowing common Hebrew one-letter prefixes (ה, ב, ל, מ, ו, כ, ש).
 */
function tokenMatchesTerm(token: string, term: string): boolean {
  if (token === term) return true;
  if (term.length >= 3 && token.length === term.length + 1) {
    const firstChar = token[0];
    if (HEBREW_PREFIXES.has(firstChar) && token.slice(1) === term) {
      return true;
    }
  }
  return false;
}

/**
 * Finds blocked offensive or violent words/phrases inside outgoing message text.
 */
export function findBlockedMatches(text: string, blockedList: string[]): string[] {
  const normalizedText = normalizeForModeration(text);
  if (!normalizedText || blockedList.length === 0) return [];

  const tokens = normalizedText.split(' ').filter(Boolean);
  const matched: string[] = [];
  const seen = new Set<string>();

  for (const rawTerm of blockedList) {
    const term = normalizeWordEntry(rawTerm);
    if (!term || seen.has(term)) continue;

    let hit = false;
    if (term.includes(' ')) {
      hit = ` ${normalizedText} `.includes(` ${term} `);
    } else {
      hit = tokens.some((tok) => tokenMatchesTerm(tok, term));
    }

    if (hit) {
      seen.add(term);
      matched.push(rawTerm.trim().slice(0, LIMITS.MODERATION_WORD_LEN_MAX));
      if (matched.length >= LIMITS.ALERT_MATCHED_MAX) break;
    }
  }

  return matched;
}

export function buildSafeExcerpt(text: string): string {
  return text.trim().replace(/\s+/g, ' ').slice(0, LIMITS.ALERT_EXCERPT_MAX);
}

export function mergeUniqueWords(existing: string[], additions: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of [...existing, ...additions]) {
    const cleaned = item.trim().slice(0, LIMITS.MODERATION_WORD_LEN_MAX);
    const key = normalizeWordEntry(cleaned);
    if (!cleaned || !key || seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= LIMITS.MODERATION_WORDS_MAX) break;
  }
  return result;
}
