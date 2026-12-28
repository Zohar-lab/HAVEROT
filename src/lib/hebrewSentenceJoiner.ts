import { PREFIX_TO_PREPOSITION } from '../data/prepositions';

export interface SimpleToken {
  word: string;
  niqqudWord?: string;
}

const NIQQUD_RE = /[\u0591-\u05C7]/;
const LEADING_HE_WITH_NIQQUD_RE = /^ה[\u0591-\u05C7]*/;
const GUTTURALS = new Set(['א', 'ה', 'ח', 'ע', 'ר']);

/**
 * מנקה מקף סופי מאות יחס: "ב-" -> "ב"
 */
export function extractPrefixLetter(word: string): string | null {
  const trimmed = word.trim();
  const entry = PREFIX_TO_PREPOSITION.get(trimmed);
  if (entry?.canonicalPrefix) return entry.canonicalPrefix;
  if (/^[בלכמ]-$/.test(trimmed)) return trimmed[0];
  return null;
}

/**
 * מחזיר את אות היחס הממתינה בסוף רצף הטוקנים (אם הטוקן האחרון הוא ב-/ל-/מ-/כ-)
 */
export function getPendingPrefix(tokens: ReadonlyArray<SimpleToken>): string | null {
  if (tokens.length === 0) return null;
  return extractPrefixLetter(tokens[tokens.length - 1].word);
}

/**
 * מחבר אות יחס בעברית למילה שאחריה (כולל תמיכה בניקוד תקני):
 *  - "ב-" + "בית"     -> "בבית"
 *  - "ב-" + "כִּתָּה"   -> "בַּכִּתָּה"
 *  - "ב-" + "הבית"    -> "בבית" (ב/ל/כ בולעות את ה' הידיעה)
 *  - "מ-" + "הבית"    -> "מהבית" (מ' שומרת על ה' הידיעה!)
 */
export function attachHebrewPrefix(prefix: string, nextWord: string): string {
  const cleanNext = nextWord.trim();
  if (!cleanNext) return `${prefix}-`;

  const hasNiqqud = NIQQUD_RE.test(cleanNext);
  const plainNext = cleanNext.replace(/[\u0591-\u05C7]/g, '');
  const startsWithHe = plainNext.startsWith('ה') && plainNext.length > 1;
  const isBetLamedKaf = prefix === 'ב' || prefix === 'ל' || prefix === 'כ';

  // כלל יידוע בעברית: ב/ל/כ משמיטות את ה' הידיעה; מ' משאירה אותה
  const stem = startsWithHe && isBetLamedKaf
    ? hasNiqqud
      ? cleanNext.replace(LEADING_HE_WITH_NIQQUD_RE, '')
      : cleanNext.slice(1)
    : cleanNext;

  if (!hasNiqqud) {
    return `${prefix}${stem}`;
  }

  // ניקוד תקני של אותיות בכל"מ בעת חיבור למילה מנוקדת
  if (prefix === 'ב') return `בַּ${stem}`;
  if (prefix === 'ל') return `לַ${stem}`;
  if (prefix === 'כ') return `כַּ${stem}`;
  if (prefix === 'מ') {
    const firstBase = stem.replace(/[\u0591-\u05C7]/g, '')[0] || '';
    return GUTTURALS.has(firstBase) ? `מֵ${stem}` : `מִ${stem}`;
  }

  return `${prefix}${stem}`;
}

/**
 * מחבר טוקנים למשפט טבעי לתצוגה ולהקראה (TTS)
 * דוגמה: ["אני", "הולך", "ל-", "הבית", "עם", "איתי"]
 * פלט:  "אני הולך לבית עם איתי"
 */
export function joinSentenceWithPrepositions(
  tokens: ReadonlyArray<SimpleToken>,
  useNiqqud = false,
): string {
  const out: string[] = [];
  let pendingPrefix: string | null = null;

  for (const token of tokens) {
    const raw = (useNiqqud && token.niqqudWord ? token.niqqudWord : token.word).trim();
    if (!raw) continue;

    // האם הטוקן הוא אות יחס מחוברת?
    const prefix = extractPrefixLetter(token.word);
    if (prefix) {
      pendingPrefix = prefix;
      continue;
    }

    // אם ממתינה אות יחס — נחבר אותה למילה הנוכחית
    if (pendingPrefix) {
      out.push(attachHebrewPrefix(pendingPrefix, raw));
      pendingPrefix = null;
    } else {
      out.push(raw);
    }
  }

  // אם המשתמש עדיין לא בחר את המילה שאחרי אות היחס (בזמן בניית המשפט)
  if (pendingPrefix) {
    out.push(`${pendingPrefix}-`);
  }

  return out.join(' ');
}
