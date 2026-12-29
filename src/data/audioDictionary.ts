/**
 * Pre-generated high-quality Israeli Hebrew studio voice recordings
 * stored locally under `public/audio/he/` for offline & GitHub Pages playback.
 * Generated with Gemini TTS (`Kore` voice) using Niqqud-vocalized Hebrew text.
 */

import { stripNiqqud } from './symbolNiqqud';

export const STUDIO_VOICE_NAME = 'Kore';
export const STUDIO_AUDIO_COUNT = 184;

export const AUDIO_DICTIONARY: Record<string, string> = {
  "רגשות": './audio/he/w_001.mp3',
  "שמח": './audio/he/w_002.mp3',
  "עצוב": './audio/he/w_003.mp3',
  "כועס": './audio/he/w_004.mp3',
  "עייף": './audio/he/w_005.mp3',
  "מפחד": './audio/he/w_006.mp3',
  "מתרגש": './audio/he/w_007.mp3',
  "מבולבל": './audio/he/w_008.mp3',
  "רגוע": './audio/he/w_009.mp3',
  "גאה": './audio/he/w_010.mp3',
  "משעמם לי": './audio/he/w_011.mp3',
  "פעולות": './audio/he/w_012.mp3',
  "רוצה": './audio/he/w_013.mp3',
  "לא רוצה": './audio/he/w_014.mp3',
  "לשחק": './audio/he/w_015.mp3',
  "לקרוא": './audio/he/w_016.mp3',
  "לכתוב": './audio/he/w_017.mp3',
  "לשמוע": './audio/he/w_018.mp3',
  "ללכת": './audio/he/w_019.mp3',
  "לסיים": './audio/he/w_020.mp3',
  "צרכים": './audio/he/w_021.mp3',
  "עזרה": './audio/he/w_022.mp3',
  "הפסקה": './audio/he/w_023.mp3',
  "שירותים": './audio/he/w_024.mp3',
  "מים": './audio/he/w_025.mp3',
  "אוכל": './audio/he/w_026.mp3',
  "שקט": './audio/he/w_027.mp3',
  "חיבוק": './audio/he/w_028.mp3',
  "די": './audio/he/w_029.mp3',
  "כואב לי": './audio/he/w_030.mp3',
  "רגע": './audio/he/w_031.mp3',
  "בית ספר": './audio/he/w_032.mp3',
  "מורה": './audio/he/w_033.mp3',
  "כיתה": './audio/he/w_034.mp3',
  "מחברת": './audio/he/w_035.mp3',
  "עיפרון": './audio/he/w_036.mp3',
  "מחשב": './audio/he/w_037.mp3',
  "משימה": './audio/he/w_038.mp3',
  "קשה לי": './audio/he/w_039.mp3',
  "הבנתי": './audio/he/w_040.mp3',
  "שאלות": './audio/he/w_041.mp3',
  "מה": './audio/he/w_042.mp3',
  "מי": './audio/he/w_043.mp3',
  "איפה": './audio/he/w_044.mp3',
  "מתי": './audio/he/w_045.mp3',
  "למה": './audio/he/w_046.mp3',
  "אפשר": './audio/he/w_047.mp3',
  "כן": './audio/he/w_048.mp3',
  "לא": './audio/he/w_049.mp3',
  "קישור": './audio/he/w_050.mp3',
  "אני": './audio/he/w_051.mp3',
  "אתה": './audio/he/w_052.mp3',
  "את": './audio/he/w_053.mp3',
  "וגם": './audio/he/w_054.mp3',
  "אבל": './audio/he/w_055.mp3',
  "עכשיו": './audio/he/w_056.mp3',
  "אחר כך": './audio/he/w_057.mp3',
  "עוד": './audio/he/w_058.mp3',
  "כריך": './audio/he/w_059.mp3',
  "פרי": './audio/he/w_060.mp3',
  "חטיף": './audio/he/w_061.mp3',
  "חלב": './audio/he/w_062.mp3',
  "מיץ": './audio/he/w_063.mp3',
  "רעב": './audio/he/w_064.mp3',
  "צמא": './audio/he/w_065.mp3',
  "טעים": './audio/he/w_066.mp3',
  "אנשים": './audio/he/w_067.mp3',
  "חבר": './audio/he/w_068.mp3',
  "חברה": './audio/he/w_069.mp3',
  "אמא": './audio/he/w_070.mp3',
  "אבא": './audio/he/w_071.mp3',
  "יועצת": './audio/he/w_072.mp3',
  "סייעת": './audio/he/w_073.mp3',
  "שלום": './audio/he/w_074.mp3',
  "תודה": './audio/he/w_075.mp3',
  "בית ויומיום": './audio/he/w_076.mp3',
  "בית": './audio/he/w_077.mp3',
  "תיק": './audio/he/w_078.mp3',
  "בגד": './audio/he/w_079.mp3',
  "טלפון": './audio/he/w_080.mp3',
  "לישון": './audio/he/w_081.mp3',
  "להתקלח": './audio/he/w_082.mp3',
  "אוטובוס": './audio/he/w_083.mp3',
  "הסעה": './audio/he/w_084.mp3',
  "טבע ופנאי": './audio/he/w_085.mp3',
  "חצר": './audio/he/w_086.mp3',
  "כדור": './audio/he/w_087.mp3',
  "מוזיקה": './audio/he/w_088.mp3',
  "ציור": './audio/he/w_089.mp3',
  "ספר": './audio/he/w_090.mp3',
  "חם לי": './audio/he/w_091.mp3',
  "קר לי": './audio/he/w_092.mp3',
  "גשם": './audio/he/w_093.mp3',
  "צריך": './audio/he/w_094.mp3',
  "מרגיש": './audio/he/w_095.mp3',
  "בבקשה": './audio/he/w_096.mp3',
  "סליחה": './audio/he/w_097.mp3',
  "היום": './audio/he/w_098.mp3',
  "טוב": './audio/he/w_099.mp3',
  "מאוד": './audio/he/w_100.mp3',
  "קצת": './audio/he/w_101.mp3',
  "איתך": './audio/he/w_102.mp3',
  "ביחד": './audio/he/w_103.mp3',
  "שאלה": './audio/he/w_104.mp3',
  "סיימתי": './audio/he/w_105.mp3',
  "בוקר טוב לכולם": './audio/he/p_106.mp3',
  "היום אני שמח": './audio/he/p_107.mp3',
  "היום אני עייף קצת": './audio/he/p_108.mp3',
  "מה נעשה היום בכיתה": './audio/he/p_109.mp3',
  "אפשר עזרה בקריאה": './audio/he/p_110.mp3',
  "לא הבנתי את השאלה": './audio/he/p_111.mp3',
  "סיימתי לכתוב במחברת": './audio/he/p_112.mp3',
  "אפשר להקריא שוב בבקשה": './audio/he/p_113.mp3',
  "המשימה קשה לי": './audio/he/p_114.mp3',
  "הבנתי את התרגיל": './audio/he/p_115.mp3',
  "צריך עוד זמן לחשוב": './audio/he/p_116.mp3',
  "אפשר לבדוק איתי ביחד": './audio/he/p_117.mp3',
  "אני רוצה לשחק בחצר": './audio/he/p_118.mp3',
  "אפשר לשחק איתך בכדור": './audio/he/p_119.mp3',
  "אני רעב ורוצה לאכול כריך": './audio/he/p_120.mp3',
  "אני צמא וצריך מים": './audio/he/p_121.mp3',
  "אני צריך הפסקה ושקט": './audio/he/p_122.mp3',
  "קשה לי עכשיו אני כועס": './audio/he/p_123.mp3',
  "אפשר לדבר עם היועצת": './audio/he/p_124.mp3',
  "אני מרגיש רגוע עכשיו": './audio/he/p_125.mp3',
  "סיימתי וארגנתי את התיק": './audio/he/p_126.mp3',
  "היה לי יום טוב מאוד": './audio/he/p_127.mp3',
  "מתי ההסעה מגיעה הביתה": './audio/he/p_128.mp3',
  "תודה ונתראה מחר": './audio/he/p_129.mp3',
  "ו-": './audio/he/w_130.mp3',
  "כי": './audio/he/w_131.mp3',
  "בגלל": './audio/he/w_132.mp3',
  "אז": './audio/he/w_133.mp3',
  "או": './audio/he/w_134.mp3',
  "אם": './audio/he/w_135.mp3',
  "גם": './audio/he/w_136.mp3',
  "רק": './audio/he/w_137.mp3',
  "עדיין": './audio/he/w_138.mp3',
  "במקום": './audio/he/w_139.mp3',
  "למרות": './audio/he/w_140.mp3',
  "כדי": './audio/he/w_141.mp3',
  "מעל": './audio/he/w_142.mp3',
  "מחוץ": './audio/he/w_143.mp3',
  "מול": './audio/he/w_144.mp3',
  "מסביב": './audio/he/w_145.mp3',
  "בזמן": './audio/he/w_146.mp3',
  "מאז": './audio/he/w_147.mp3',
  "ב-": './audio/he/w_148.mp3',
  "ל-": './audio/he/w_149.mp3',
  "מ-": './audio/he/w_150.mp3',
  "כ-": './audio/he/w_151.mp3',
  "על": './audio/he/w_152.mp3',
  "מתחת": './audio/he/w_153.mp3',
  "בתוך": './audio/he/w_154.mp3',
  "ליד": './audio/he/w_155.mp3',
  "בין": './audio/he/w_156.mp3',
  "מאחורי": './audio/he/w_157.mp3',
  "אל": './audio/he/w_158.mp3',
  "לפני": './audio/he/w_159.mp3',
  "אחרי": './audio/he/w_160.mp3',
  "עד": './audio/he/w_161.mp3',
  "עם": './audio/he/w_162.mp3',
  "בלי": './audio/he/w_163.mp3',
  "של": './audio/he/w_164.mp3',
  "בשביל": './audio/he/w_165.mp3',
  "אצל": './audio/he/w_166.mp3',
  "איתי": './audio/he/w_167.mp3',
  "לי": './audio/he/w_168.mp3',
  "בשבילי": './audio/he/w_169.mp3',
  "יכול": './audio/he/w_170.mp3',
  "מבין": './audio/he/w_171.mp3',
  "שמחה": './audio/he/w_172.mp3',
  "זמן": './audio/he/w_173.mp3',
  "תפוח": './audio/he/w_174.mp3',
  "בננה": './audio/he/w_175.mp3',
  "הילד": './audio/he/w_176.mp3',
  "בכיתה": './audio/he/w_177.mp3',
  "לבית": './audio/he/w_178.mp3',
  "מהבית": './audio/he/w_179.mp3',
  "מהחצר": './audio/he/w_180.mp3',
  "ובננה": './audio/he/w_181.mp3',
  "והילד": './audio/he/w_182.mp3',
  "בבית": './audio/he/w_183.mp3',
  "בחצר": './audio/he/w_184.mp3',
};

const MAX_KEY_WORDS = Math.max(
  1,
  ...Object.keys(AUDIO_DICTIONARY).map((k) => k.split(/\s+/).length),
);

const LOOKUP_ALIASES: Record<string, string> = {
  'ב': 'ב-',
  'ל': 'ל-',
  'מ': 'מ-',
  'כ': 'כ-',
  'ו': 'ו-',
  'אתי': 'איתי',
  'אתך': 'איתך',
  'עדין': 'עדיין',
};

function normalizeLookup(raw: string): string {
  const cleaned = stripNiqqud(raw)
    .replace(/[.,!?;:"׳״()\[\]{}…]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return LOOKUP_ALIASES[cleaned] ?? cleaned;
}

/**
 * Returns a single saved studio MP3 clip URL for an exact dictionary word or phrase.
 */
export function resolveAudioClip(rawText: string): string | null {
  const cleaned = normalizeLookup(rawText);
  if (!cleaned) return null;
  return AUDIO_DICTIONARY[cleaned] ?? null;
}

/**
 * Resolves a phrase into one or more saved studio MP3 clips using greedy
 * longest-match lookup. Returns `null` if any word is missing so the caller
 * can seamlessly fall back to browser speech synthesis.
 */
export function resolveAudioSequence(rawText: string): string[] | null {
  const exact = resolveAudioClip(rawText);
  if (exact) return [exact];

  const cleaned = normalizeLookup(rawText);
  if (!cleaned) return null;
  const words = cleaned.split(' ').map((w) => LOOKUP_ALIASES[w] ?? w);
  const clips: string[] = [];
  let i = 0;

  while (i < words.length) {
    let matched: string | null = null;
    let matchedLen = 0;
    const maxLen = Math.min(MAX_KEY_WORDS, words.length - i);
    for (let len = maxLen; len >= 1; len--) {
      const candidate = words.slice(i, i + len).join(' ');
      if (AUDIO_DICTIONARY[candidate]) {
        matched = AUDIO_DICTIONARY[candidate];
        matchedLen = len;
        break;
      }
    }
    if (!matched) return null;
    clips.push(matched);
    i += matchedLen;
  }

  return clips.length > 0 ? clips : null;
}
