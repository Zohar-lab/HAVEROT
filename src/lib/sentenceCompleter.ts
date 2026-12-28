import { AUDIO_DICTIONARY } from '../data/audioDictionary';
import { HEBREW_DICTIONARY_NIQQUD, HEBREW_DICTIONARY_WORDS } from '../data/hebrewDictionary';
import { SYMBOL_FAMILIES, resolveChipStyle, resolveIconId, WORD_TO_EMOJI } from '../data/symbols';
import { SYMBOL_NIQQUD_MAP, stripNiqqud } from '../data/symbolNiqqud';
import { findBlockedMatches } from './moderation';

export type SuggestionMode = 'append' | 'complete';
export type SuggestionReason = 'phrase' | 'grammar' | 'habit' | 'prefix';

export interface SentenceSuggestion {
  word: string;
  mode: SuggestionMode;
  emoji: string;
  iconId: string;
  chipClass: string;
  iconTintClass: string;
  reason: SuggestionReason;
  score: number;
  displayNiqqud?: string;
  matchedPrefix?: string;
}

type HabitMap = Record<string, Record<string, number>>;

const HABIT_STORAGE_PREFIX = 'kesher_aac_ngrams_v1_';
const MAX_HEAD_KEYS = 200;
const MAX_NEXT_PER_KEY = 10;
const START_KEY = '__START__';

// Build word -> familyId index for Modified Fitzgerald Key grammar transitions
const WORD_TO_FAMILY = new Map<string, string>();
const FAMILY_TO_WORDS = new Map<string, string[]>();

for (const family of SYMBOL_FAMILIES) {
  const words: string[] = [];
  for (const sym of family.symbols) {
    WORD_TO_FAMILY.set(sym.word, family.id);
    words.push(sym.word);
  }
  FAMILY_TO_WORDS.set(family.id, words);
}

// Helper words outside the 64-symbol board get clean neutral/semantic hints
const HELPER_WORDS = [
  'צריך',
  'מרגיש',
  'בבקשה',
  'סליחה',
  'היום',
  'טוב',
  'מאוד',
  'קצת',
  'ביחד',
  'שאלה',
  'סיימתי',
  'רגע',
];

const HELPER_FAMILY_MAP: Record<string, string> = {
  צריך: 'actions',
  מרגיש: 'feelings',
  בבקשה: 'questions',
  סליחה: 'people',
  היום: 'connectors',
  טוב: 'feelings',
  מאוד: 'connectors',
  קצת: 'connectors',
  ביחד: 'people',
  שאלה: 'questions',
  סיימתי: 'actions',
  רגע: 'connectors',
};

const FAMILY_STYLE_MAP = new Map<string, { chipClass: string; iconTintClass: string }>();
for (const family of SYMBOL_FAMILIES) {
  FAMILY_STYLE_MAP.set(family.id, {
    chipClass: family.chipClass,
    iconTintClass: family.iconTintClass,
  });
}

// Extract individual clean words from audio dictionary phrases as extra completions
const AUDIO_DICTIONARY_SINGLE_WORDS: string[] = Array.from(
  new Set(
    Object.keys(AUDIO_DICTIONARY)
      .flatMap((entry) => entry.split(/\s+/))
      .map((w) => stripNiqqud(w).replace(/[.,!?;:"'()\[\]{}]/g, '').trim())
      .filter((w) => w.length >= 2),
  ),
);

const HEBREW_PROCLITICS = new Set(['ה', 'ו', 'ב', 'ל', 'כ', 'מ']);

// Full searchable vocabulary for free-text prefix autocomplete
const ALL_VOCAB: string[] = Array.from(
  new Set([
    ...SYMBOL_FAMILIES.flatMap((f) => f.symbols.map((s) => s.word)),
    ...HELPER_WORDS,
    ...Object.keys(SYMBOL_NIQQUD_MAP),
    ...Object.keys(AUDIO_DICTIONARY).filter((k) => k.split(/\s+/).length <= 2),
    ...AUDIO_DICTIONARY_SINGLE_WORDS,
    ...HEBREW_DICTIONARY_WORDS,
  ]),
);

const PROCLITIC_BASE_WORDS: string[] = [
  'בית',
  'כיתה',
  'חצר',
  'ספר',
  'מחברת',
  'עיפרון',
  'מחשב',
  'כדור',
  'שיעור',
  'משימה',
  'הפסקה',
  'אוכל',
  'מים',
  'תיק',
  'כריך',
  'פרי',
  'חבר',
  'חברה',
  'מורה',
  'משפחה',
  'אוטובוס',
  'הסעה',
  'אולם',
  'ספרייה',
  'תרגיל',
  'מבחן',
  'שולחן',
  'כיסא',
  'חדר',
  'סלון',
  'מטבח',
  'חופש',
  'עבודה',
  'קבוצה',
  'ציור',
  'מוזיקה',
  'פארק',
  'גינה',
  'בריכה',
  'ים',
  'חנות',
  'רכבת',
  'גשם',
  'שמש',
  'שירותים',
  'בוקר',
  'צהריים',
  'ערב',
  'לילה',
  'שבוע',
  'שנה',
  'משחק',
  'סיפור',
  'שיר',
  'סרט',
  'תור',
  'טאבלט',
  'אוזניות',
  'דף',
  'קלמר',
  'מסדרון',
  'חולצה',
  'מעיל',
  'נעליים',
];

function resolveNiqqud(word: string): string | undefined {
  const clean = word.trim();
  if (SYMBOL_NIQQUD_MAP[clean]) return SYMBOL_NIQQUD_MAP[clean];
  if (HEBREW_DICTIONARY_NIQQUD[clean]) return HEBREW_DICTIONARY_NIQQUD[clean];
  return undefined;
}

const TRAILING_BOUNDARY_RE = /[\s.,!?;:()\[\]"'״׳]+$/;

/**
 * Returns true when the user is actively typing inside a word in the free-text
 * input (no trailing whitespace or punctuation).
 */
export function isManualTextPrefix(manualText: string): boolean {
  if (!manualText.trim()) return false;
  return !TRAILING_BOUNDARY_RE.test(manualText);
}

// Layer 1A: Curated natural Hebrew classroom starters
const DEFAULT_STARTERS = ['אני', 'אפשר', 'שלום', 'עזרה', 'תודה', 'מה', 'קשה לי', 'הבנתי'];

// Layer 1B: Trigram phrase table (last 2 words -> natural next words)
const TRIGRAM_PHRASES: Record<string, string[]> = {
  'אני רוצה': ['עזרה', 'הפסקה', 'מים', 'שירותים', 'לשחק', 'לכתוב', 'שקט', 'אוכל'],
  'אני לא רוצה': ['לכתוב', 'לקרוא', 'לשחק', 'עכשיו', 'משימה', 'אוכל'],
  'אני מרגיש': ['שמח', 'עצוב', 'כועס', 'עייף', 'מפחד', 'רגוע', 'מבולבל', 'מתרגש'],
  'אני צריך': ['עזרה', 'הפסקה', 'מים', 'שירותים', 'שקט', 'עיפרון', 'מחברת'],
  'אפשר עזרה': ['בבקשה', 'מורה', 'עכשיו', 'משימה', 'סייעת'],
  'אפשר מים': ['בבקשה', 'עכשיו', 'תודה'],
  'אפשר הפסקה': ['בבקשה', 'עכשיו', 'רגע', 'קצת'],
  'אפשר שירותים': ['בבקשה', 'עכשיו', 'תודה'],
  'אפשר לשחק': ['ביחד', 'חבר', 'חברה', 'מחשב', 'עכשיו'],
  'קשה לי': ['משימה', 'לכתוב', 'לקרוא', 'עזרה', 'עכשיו'],
  'שלום מורה': ['אני', 'אפשר', 'עזרה', 'שאלה', 'הבנתי'],
  'שלום חבר': ['רוצה', 'לשחק', 'מה', 'ביחד'],
  'מה המשימה': ['עכשיו', 'איפה', 'מתי', 'מורה'],
  'לא רוצה': ['לכתוב', 'לקרוא', 'לשחק', 'עכשיו', 'משימה'],
  'אני שמח': ['מאוד', 'היום', 'ביחד', 'לשחק', 'תודה'],
  'אני עצוב': ['קצת', 'מאוד', 'היום', 'חיבוק', 'יועצת'],
  'אני עייף': ['מאוד', 'היום', 'הפסקה', 'שקט'],
  'אני כועס': ['קצת', 'מאוד', 'שקט', 'הפסקה', 'די'],
  'אני רעב': ['מאוד', 'כריך', 'פרי', 'חטיף', 'אוכל'],
  'אני צמא': ['מאוד', 'מים', 'מיץ', 'חלב'],
};

// Layer 1C: Bigram phrase table (last word -> natural next words)
const BIGRAM_PHRASES: Record<string, string[]> = {
  אני: ['רוצה', 'מרגיש', 'צריך', 'שמח', 'עייף', 'לא רוצה', 'רעב', 'צמא'],
  אתה: ['רוצה', 'שמח', 'עייף', 'יכול', 'חבר', 'מבין'],
  את: ['רוצה', 'שמחה', 'חברה', 'מורה'],
  רוצה: ['עזרה', 'הפסקה', 'מים', 'לשחק', 'לכתוב', 'שקט', 'אוכל', 'שירותים'],
  'לא רוצה': ['לכתוב', 'לקרוא', 'משימה', 'עכשיו', 'לשחק', 'אוכל'],
  מרגיש: ['שמח', 'עצוב', 'כועס', 'עייף', 'רגוע', 'מפחד', 'מבולבל', 'מתרגש'],
  צריך: ['עזרה', 'הפסקה', 'מים', 'שירותים', 'שקט', 'עיפרון', 'מחברת'],
  אפשר: ['עזרה', 'מים', 'הפסקה', 'שירותים', 'לשחק', 'שאלה', 'ללכת', 'כריך'],
  שלום: ['מורה', 'חבר', 'חברה', 'אמא', 'אבא', 'סייעת', 'יועצת'],
  תודה: ['מורה', 'חבר', 'חברה', 'סייעת', 'יועצת', 'מאוד'],
  עזרה: ['בבקשה', 'מורה', 'משימה', 'עכשיו', 'סייעת'],
  הפסקה: ['בבקשה', 'עכשיו', 'רגע', 'מים', 'אוכל'],
  מים: ['בבקשה', 'תודה', 'עכשיו', 'צמא'],
  שירותים: ['בבקשה', 'עכשיו', 'תודה'],
  אוכל: ['כריך', 'פרי', 'חטיף', 'מים', 'מיץ', 'טעים'],
  כריך: ['טעים', 'בבקשה', 'תודה', 'וגם', 'מים'],
  פרי: ['טעים', 'בבקשה', 'תודה', 'וגם'],
  חטיף: ['טעים', 'בבקשה', 'תודה'],
  מיץ: ['טעים', 'בבקשה', 'תודה'],
  חלב: ['טעים', 'בבקשה', 'תודה'],
  מורה: ['אפשר', 'עזרה', 'שאלה', 'סיימתי', 'הבנתי', 'קשה לי'],
  כיתה: ['שקט', 'משימה', 'מורה', 'חבר'],
  מחברת: ['עיפרון', 'לכתוב', 'משימה', 'איפה'],
  עיפרון: ['מחברת', 'לכתוב', 'בבקשה', 'איפה'],
  מחשב: ['לשחק', 'לכתוב', 'משימה', 'עזרה'],
  משימה: ['סיימתי', 'קשה לי', 'הבנתי', 'עזרה', 'מתי'],
  לשחק: ['ביחד', 'חבר', 'חברה', 'מחשב', 'עכשיו', 'אחר כך'],
  לקרוא: ['ביחד', 'מורה', 'עכשיו', 'שקט', 'עזרה'],
  לכתוב: ['מחברת', 'עיפרון', 'מחשב', 'משימה', 'עזרה'],
  לשמוע: ['שקט', 'מורה', 'עכשיו', 'טוב'],
  ללכת: ['שירותים', 'הפסקה', 'כיתה', 'עכשיו'],
  לסיים: ['משימה', 'עכשיו', 'אחר כך', 'תודה'],
  מה: ['משימה', 'אוכל', 'עכשיו', 'מתי', 'אפשר'],
  מי: ['מורה', 'חבר', 'חברה', 'סייעת', 'כיתה'],
  איפה: ['מחברת', 'עיפרון', 'שירותים', 'מורה', 'חבר', 'כריך'],
  מתי: ['הפסקה', 'אוכל', 'לשחק', 'ללכת', 'לסיים'],
  למה: ['עכשיו', 'כועס', 'עצוב', 'לא', 'קשה לי'],
  כן: ['תודה', 'רוצה', 'בבקשה', 'עכשיו', 'הבנתי'],
  לא: ['תודה', 'רוצה', 'עכשיו', 'הבנתי', 'מבין'],
  וגם: ['מים', 'חבר', 'לשחק', 'עזרה', 'פרי', 'שמח'],
  אבל: ['קשה לי', 'עייף', 'רוצה', 'צריך', 'אחר כך'],
  עכשיו: ['בבקשה', 'הפסקה', 'עזרה', 'לשחק', 'ללכת', 'סיימתי'],
  'אחר כך': ['לשחק', 'הפסקה', 'אוכל', 'ללכת', 'תודה'],
  עוד: ['מים', 'זמן', 'רגע', 'פרי', 'עזרה', 'הפסקה'],
  שמח: ['מאוד', 'היום', 'ביחד', 'לשחק', 'תודה'],
  עצוב: ['קצת', 'מאוד', 'חיבוק', 'יועצת', 'עזרה'],
  כועס: ['קצת', 'מאוד', 'שקט', 'הפסקה', 'די'],
  עייף: ['מאוד', 'היום', 'הפסקה', 'שקט', 'ללכת'],
  מפחד: ['קצת', 'מאוד', 'חיבוק', 'מורה', 'עזרה'],
  מתרגש: ['מאוד', 'היום', 'שמח', 'לשחק'],
  מבולבל: ['קצת', 'עזרה', 'מורה', 'שאלה', 'משימה'],
  רגוע: ['עכשיו', 'שמח', 'טוב', 'תודה'],
  'קשה לי': ['לכתוב', 'לקרוא', 'משימה', 'עזרה', 'עכשיו'],
  הבנתי: ['תודה', 'סיימתי', 'משימה', 'טוב', 'עכשיו'],
  סיימתי: ['משימה', 'תודה', 'הפסקה', 'לשחק', 'עכשיו'],
  שאלה: ['מורה', 'בבקשה', 'עכשיו', 'משימה'],
  די: ['שקט', 'הפסקה', 'עכשיו', 'לא רוצה'],
  שקט: ['בבקשה', 'כיתה', 'עכשיו', 'תודה'],
  חיבוק: ['בבקשה', 'אמא', 'אבא', 'תודה'],
  חבר: ['לשחק', 'ביחד', 'שמח', 'עזרה', 'שלום'],
  חברה: ['לשחק', 'ביחד', 'שמח', 'עזרה', 'שלום'],
};

// Layer 2: Modified Fitzgerald Key syntactic transition probabilities (family -> next families)
const GRAMMAR_TRANSITIONS: Record<string, string[]> = {
  connectors: ['actions', 'feelings', 'needs', 'school'],
  people: ['actions', 'feelings', 'questions', 'needs'],
  actions: ['needs', 'school', 'food', 'connectors'],
  feelings: ['connectors', 'needs', 'people'],
  needs: ['people', 'connectors', 'school'],
  school: ['actions', 'needs', 'feelings', 'questions'],
  food: ['feelings', 'connectors', 'people'],
  questions: ['needs', 'school', 'actions', 'people'],
};

function normalizeWord(word: string): string {
  return stripNiqqud(word).trim().toLowerCase();
}

const FINAL_LETTER_MAP: Record<string, string> = {
  ך: 'כ',
  ם: 'מ',
  ן: 'נ',
  ף: 'פ',
  ץ: 'צ',
};

const PHONETIC_FOLD_MAP: Record<string, string> = {
  א: 'א',
  ה: 'א',
  ע: 'א',
  כ: 'ק',
  ח: 'ק',
  ק: 'ק',
  ת: 'ט',
  ט: 'ט',
  ס: 'ס',
  ש: 'ס',
  ב: 'ו',
  ו: 'ו',
};

export function phoneticNormalize(word: string): string {
  const cleaned = stripNiqqud(word)
    .replace(/[.,!?;:()\[\]"'״׳\s-]+/g, '')
    .trim();
  let out = '';
  let prev = '';
  for (const ch of cleaned) {
    const base = FINAL_LETTER_MAP[ch] || ch;
    const folded = PHONETIC_FOLD_MAP[base] || base;
    if (folded !== prev) {
      out += folded;
      prev = folded;
    }
  }
  return out;
}

function getStorageKey(uid: string): string {
  return `${HABIT_STORAGE_PREFIX}${uid || 'default'}`;
}

export function loadHabitMap(uid: string): HabitMap {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as HabitMap;
  } catch {
    return {};
  }
}

function saveHabitMap(uid: string, map: HabitMap): void {
  try {
    // Bound map size to keep localStorage tiny and fast
    const entries = Object.entries(map);
    const trimmed: HabitMap = {};
    const keptHeads =
      entries.length > MAX_HEAD_KEYS
        ? entries
            .sort((a, b) => {
              const sumA = Object.values(a[1]).reduce((s, n) => s + n, 0);
              const sumB = Object.values(b[1]).reduce((s, n) => s + n, 0);
              return sumB - sumA;
            })
            .slice(0, MAX_HEAD_KEYS)
        : entries;

    for (const [head, nexts] of keptHeads) {
      const sortedNexts = Object.entries(nexts)
        .filter(([, count]) => typeof count === 'number' && count > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_NEXT_PER_KEY);
      if (sortedNexts.length > 0) {
        trimmed[head] = Object.fromEntries(sortedNexts);
      }
    }

    localStorage.setItem(getStorageKey(uid), JSON.stringify(trimmed));
  } catch {
    // Ignore restricted storage environments
  }
}

export function hasLearnedHabits(uid: string): boolean {
  const map = loadHabitMap(uid);
  return Object.keys(map).length > 0;
}

export function clearLearnedHabits(uid: string): void {
  try {
    localStorage.removeItem(getStorageKey(uid));
  } catch {
    // Ignore
  }
}

/**
 * Privacy-first local learning: updates only bigram frequency counts AFTER
 * a clean message passes moderation and is successfully sent. Never stores full sentences.
 */
export function learnFromSentWords(
  uid: string,
  words: string[],
  blockedWords: string[],
): void {
  const cleanWords = words
    .map((w) => stripNiqqud(w).replace(/[.,!?;:"'()]/g, '').trim())
    .filter((w) => w.length >= 1 && w.length <= 24);

  if (cleanWords.length === 0) return;

  // Never learn any phrase containing blocked offensive words
  if (blockedWords.length > 0 && findBlockedMatches(cleanWords.join(' '), blockedWords).length > 0) {
    return;
  }

  const map = loadHabitMap(uid);

  const increment = (head: string, next: string) => {
    if (!head || !next || head === next) return;
    if (!map[head]) map[head] = {};
    map[head][next] = (map[head][next] || 0) + 1;
  };

  increment(START_KEY, cleanWords[0]);
  for (let i = 0; i < cleanWords.length - 1; i++) {
    increment(cleanWords[i], cleanWords[i + 1]);
  }

  saveHabitMap(uid, map);
}

function resolveSuggestionVisuals(word: string): {
  emoji: string;
  iconId: string;
  chipClass: string;
  iconTintClass: string;
} {
  const knownStyle = resolveChipStyle(word);
  const emoji = WORD_TO_EMOJI.get(word) || '💬';
  const iconId = resolveIconId(word);
  if (WORD_TO_EMOJI.has(word)) {
    return {
      emoji,
      iconId,
      chipClass: knownStyle.chipClass,
      iconTintClass: knownStyle.iconTintClass,
    };
  }
  const helperFam = HELPER_FAMILY_MAP[word];
  const famStyle = helperFam ? FAMILY_STYLE_MAP.get(helperFam) : undefined;
  return {
    emoji,
    iconId,
    chipClass: famStyle?.chipClass || 'bg-slate-50 border-slate-200 text-slate-800',
    iconTintClass: famStyle?.iconTintClass || 'text-slate-500',
  };
}

function isWordAllowed(word: string, blockedWords: string[]): boolean {
  if (!blockedWords.length) return true;
  return findBlockedMatches(word, blockedWords).length === 0;
}

export interface PredictOptions {
  uid: string;
  composerWords: string[];
  manualText: string;
  blockedWords?: string[];
  extraWords?: string[];
  maxResults?: number;
  phoneticPrediction?: boolean;
}

/**
 * Computes up to `maxResults` ranked Hebrew sentence suggestions combining:
 * 1. Dictionary prefix autocomplete + optional phonetic matching when typing in `manualText`
 * 2. Curated trigram & bigram classroom phrase dictionary
 * 3. Modified Fitzgerald Key grammar transitions
 * 4. Local user habit counts from `localStorage`
 */
export function getSentenceSuggestions({
  uid,
  composerWords,
  manualText,
  blockedWords = [],
  extraWords = [],
  maxResults = 5,
  phoneticPrediction = true,
}: PredictOptions): SentenceSuggestion[] {
  const habitMap = loadHabitMap(uid);

  // Detect whether the user is mid-word in manualText (no trailing whitespace/punctuation)
  const isActivelyTyping = isManualTextPrefix(manualText);
  const manualParts = manualText.trim() ? manualText.trim().split(/\s+/) : [];
  const rawLastToken = manualParts.length > 0 ? manualParts[manualParts.length - 1] : '';
  const typingPrefix = isActivelyTyping ? normalizeWord(rawLastToken) : '';

  const completedManualWords = typingPrefix
    ? manualParts.slice(0, -1)
    : manualParts;

  const contextWords = [...composerWords, ...completedManualWords]
    .map((w) => stripNiqqud(w).replace(/[.,!?;:()\[\]"'״׳]+$/g, '').trim())
    .filter(Boolean);

  const lastWord = contextWords.length > 0 ? contextWords[contextWords.length - 1] : '';
  const prevWord = contextWords.length > 1 ? contextWords[contextWords.length - 2] : '';

  const scores = new Map<string, { score: number; reason: SuggestionReason }>();

  const bump = (word: string, delta: number, reason: SuggestionReason) => {
    const clean = word.trim();
    if (!clean || !isWordAllowed(clean, blockedWords)) return;
    const prev = scores.get(clean);
    if (!prev) {
      scores.set(clean, { score: delta, reason });
    } else {
      const nextScore = prev.score + delta;
      // Preserve highest-priority reason label
      const nextReason =
        delta >= 100 || prev.reason === 'grammar' ? reason : prev.reason;
      scores.set(clean, { score: nextScore, reason: nextReason });
    }
  };

  // Mode A: Active prefix typing inside free-text input (expanded dictionary + habits + custom symbols)
  if (typingPrefix.length >= 1) {
    const vocabPool = new Set<string>(ALL_VOCAB);
    for (const word of extraWords) {
      const clean = word.trim();
      if (clean) vocabPool.add(clean);
    }
    for (const nexts of Object.values(habitMap)) {
      for (const word of Object.keys(nexts)) {
        vocabPool.add(word);
      }
    }

    const triHits = prevWord && lastWord ? TRIGRAM_PHRASES[`${prevWord} ${lastWord}`] : undefined;
    const biHits = lastWord ? BIGRAM_PHRASES[lastWord] : undefined;

    for (const candidate of vocabPool) {
      const norm = normalizeWord(candidate);
      if (!norm || norm === typingPrefix) continue;
      if (norm.startsWith(typingPrefix)) {
        // Prefer shorter exact-start matches, board symbols, studio audio & contextual hits
        let base = 150 - Math.min(35, norm.length);
        if (WORD_TO_EMOJI.has(candidate)) base += 18;
        else if (AUDIO_DICTIONARY[candidate]) base += 12;
        else if (HEBREW_DICTIONARY_NIQQUD[candidate]) base += 6;
        if (lastWord && habitMap[lastWord]?.[candidate]) {
          base += 22 + Math.round(Math.log2(habitMap[lastWord][candidate] + 1) * 10);
        }
        if (triHits?.includes(candidate)) {
          base += 32;
        } else if (biHits?.includes(candidate)) {
          base += 24;
        }
        bump(candidate, base, 'prefix');
      }
    }

    // Hebrew proclitic prefix support (e.g. "בכ" -> "בכיתה", "לב" -> "לבית") when direct matches are few
    const firstChar = typingPrefix[0];
    if (scores.size < maxResults && typingPrefix.length >= 2 && HEBREW_PROCLITICS.has(firstChar)) {
      const stemPrefix = typingPrefix.slice(1);
      for (const baseWord of PROCLITIC_BASE_WORDS) {
        const normBase = normalizeWord(baseWord);
        if (!normBase.startsWith(stemPrefix) || normBase === stemPrefix) continue;
        const combined = `${firstChar}${baseWord}`;
        if (scores.has(combined) || normalizeWord(combined) === typingPrefix) continue;
        let base = 105 - Math.min(30, combined.length);
        if (WORD_TO_EMOJI.has(baseWord)) base += 10;
        bump(combined, base, 'prefix');
      }
    }

    // Phonetic prefix fallback when exact prefix hits are fewer than maxResults
    if (phoneticPrediction && scores.size < maxResults) {
      const phonPrefix = phoneticNormalize(typingPrefix);
      if (phonPrefix.length >= 2) {
        for (const candidate of vocabPool) {
          if (scores.has(candidate)) continue;
          const norm = normalizeWord(candidate);
          if (!norm || norm === typingPrefix || norm.startsWith(typingPrefix)) continue;
          const phonNorm = phoneticNormalize(candidate);
          if (phonNorm.startsWith(phonPrefix)) {
            let base = 92 - Math.min(25, norm.length);
            if (WORD_TO_EMOJI.has(candidate)) base += 16;
            else if (AUDIO_DICTIONARY[candidate]) base += 10;
            if (triHits?.includes(candidate)) {
              base += 20;
            } else if (biHits?.includes(candidate)) {
              base += 14;
            }
            bump(candidate, base, 'prefix');
          }
        }
      }
    }

    const prefixLimit = Math.min(Math.max(1, maxResults), 5);
    return Array.from(scores.entries())
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, prefixLimit)
      .map(([word, meta]) => {
        const baseForVisuals =
          !WORD_TO_EMOJI.has(word) && word.length >= 3 && HEBREW_PROCLITICS.has(word[0]) && WORD_TO_EMOJI.has(word.slice(1))
            ? word.slice(1)
            : word;
        return {
          word,
          mode: 'complete' as const,
          ...resolveSuggestionVisuals(baseForVisuals),
          displayNiqqud: resolveNiqqud(word),
          matchedPrefix: typingPrefix,
          reason: meta.reason,
          score: meta.score,
        };
      });
  }

  // Mode B: Next-word prediction (empty start, after symbol tap, or after space)
  if (contextWords.length === 0) {
    DEFAULT_STARTERS.forEach((word, idx) => {
      bump(word, 80 - idx * 6, 'phrase');
    });
    const learnedStarts = habitMap[START_KEY];
    if (learnedStarts) {
      for (const [word, count] of Object.entries(learnedStarts)) {
        bump(word, 25 + Math.round(Math.log2(count + 1) * 18), 'habit');
      }
    }
  } else {
    // Layer 1A: Trigram phrases
    if (prevWord && lastWord) {
      const triKey = `${prevWord} ${lastWord}`;
      const triHits = TRIGRAM_PHRASES[triKey];
      if (triHits) {
        triHits.forEach((word, idx) => {
          bump(word, 120 - idx * 5, 'phrase');
        });
      }
    }

    // Layer 1B: Bigram phrases
    const biHits = BIGRAM_PHRASES[lastWord];
    if (biHits) {
      biHits.forEach((word, idx) => {
        bump(word, 70 - idx * 4, 'phrase');
      });
    }

    // Layer 2: Fitzgerald Key grammatical category transitions
    const lastFamily = WORD_TO_FAMILY.get(lastWord) || HELPER_FAMILY_MAP[lastWord];
    if (lastFamily) {
      const targetFamilies = GRAMMAR_TRANSITIONS[lastFamily] || [];
      targetFamilies.forEach((famId, famIdx) => {
        const famWords = FAMILY_TO_WORDS.get(famId) || [];
        famWords.slice(0, 4).forEach((word, wordIdx) => {
          bump(word, 35 - famIdx * 5 - wordIdx * 2, 'grammar');
        });
      });
    }

    // Layer 3: Local habit learning (bigram frequency boost)
    const learnedNexts = habitMap[lastWord];
    if (learnedNexts) {
      for (const [word, count] of Object.entries(learnedNexts)) {
        bump(word, 18 + Math.round(Math.log2(count + 1) * 16), 'habit');
      }
    }
  }

  // Penalize repeating the immediately preceding word (avoid "אני אני")
  if (lastWord && scores.has(lastWord)) {
    const existing = scores.get(lastWord)!;
    scores.set(lastWord, { ...existing, score: existing.score - 120 });
  }

  return Array.from(scores.entries())
    .filter(([, meta]) => meta.score > 0)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, maxResults)
    .map(([word, meta]) => ({
      word,
      mode: 'append' as const,
      ...resolveSuggestionVisuals(word),
      displayNiqqud: resolveNiqqud(word),
      reason: meta.reason,
      score: meta.score,
    }));
}
