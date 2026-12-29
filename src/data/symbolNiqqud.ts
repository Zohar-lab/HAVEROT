/**
 * Accurate Hebrew Niqqud (vocalized text) for the student-facing interface.
 * Canonical unvocalized words remain unchanged in state, Firestore, TTS, and
 * moderation checks so communication and filtering stay seamless between
 * teachers and students.
 */

export const SYMBOL_NIQQUD_MAP: Record<string, string> = {
  // רגשות
  'שמח': 'שָׂמֵחַ',
  'עצוב': 'עָצוּב',
  'כועס': 'כּוֹעֵס',
  'עייף': 'עָיֵף',
  'מפחד': 'מְפַחֵד',
  'מתרגש': 'מִתְרַגֵּשׁ',
  'מבולבל': 'מְבֻלְבָּל',
  'רגוע': 'רָגוּעַ',

  // פעולות
  'רוצה': 'רוֹצֶה',
  'לא רוצה': 'לֹא רוֹצֶה',
  'לשחק': 'לְשַׂחֵק',
  'לקרוא': 'לִקְרוֹא',
  'לכתוב': 'לִכְתּוֹב',
  'לשמוע': 'לִשְׁמוֹעַ',
  'ללכת': 'לָלֶכֶת',
  'לסיים': 'לְסַיֵּם',

  // צרכים
  'עזרה': 'עֶזְרָה',
  'הפסקה': 'הַפְסָקָה',
  'שירותים': 'שֵׁרוּתִים',
  'מים': 'מַיִם',
  'אוכל': 'אוֹכֶל',
  'שקט': 'שֶׁקֶט',
  'חיבוק': 'חִבּוּק',
  'די': 'דַּי',

  // בית ספר
  'מורה': 'מוֹרָה',
  'כיתה': 'כִּתָּה',
  'מחברת': 'מַחְבֶּרֶת',
  'עיפרון': 'עִפָּרוֹן',
  'מחשב': 'מַחְשֵׁב',
  'משימה': 'מְשִׂימָה',
  'קשה לי': 'קָשֶׁה לִי',
  'הבנתי': 'הֵבַנְתִּי',

  // שאלות
  'מה': 'מָה',
  'מי': 'מִי',
  'איפה': 'אֵיפֹה',
  'מתי': 'מָתַי',
  'למה': 'לָמָּה',
  'אפשר': 'אֶפְשָׁר',
  'כן': 'כֵּן',
  'לא': 'לֹא',

  // קישור
  'אני': 'אֲנִי',
  'אתה': 'אַתָּה',
  'את': 'אַתְּ',
  'וגם': 'וְגַם',
  'אבל': 'אֲבָל',
  'עכשיו': 'עַכְשָׁו',
  'אחר כך': 'אַחַר כָּךְ',
  'עוד': 'עוֹד',

  // אוכל
  'כריך': 'כָּרִיךְ',
  'פרי': 'פְּרִי',
  'חטיף': 'חָטִיף',
  'חלב': 'חָלָב',
  'מיץ': 'מִיץ',
  'רעב': 'רָעֵב',
  'צמא': 'צָמֵא',
  'טעים': 'טָעִים',

  // אנשים
  'חבר': 'חָבֵר',
  'חברה': 'חֲבֵרָה',
  'אמא': 'אִמָּא',
  'אבא': 'אַבָּא',
  'יועצת': 'יוֹעֶצֶת',
  'סייעת': 'סַיַּעַת',
  'שלום': 'שָׁלוֹם',
  'תודה': 'תּוֹדָה',

  // מילות עזר להשלמת משפטים
  'צריך': 'צָרִיךְ',
  'מרגיש': 'מַרְגִּישׁ',
  'בבקשה': 'בְּבַקָּשָׁה',
  'סליחה': 'סְלִיחָה',
  'היום': 'הַיּוֹם',
  'טוב': 'טוֹב',
  'מאוד': 'מְאוֹד',
  'קצת': 'קְצָת',
  'איתך': 'אִתְּךָ',
  'ביחד': 'בְּיַחַד',
  'שאלה': 'שְׁאֵלָה',
  'סיימתי': 'סִיַּמְתִּי',
  'רגע': 'רֶגַע',

  // מילים חדשות — רגשות וצרכים
  'גאה': 'גֵּאֶה',
  'משעמם לי': 'מְשַׁעֲמֵם לִי',
  'כואב לי': 'כּוֹאֵב לִי',

  // בית ויומיום
  'בית': 'בַּיִת',
  'תיק': 'תִּיק',
  'בגד': 'בֶּגֶד',
  'טלפון': 'טֶלֶפוֹן',
  'לישון': 'לִישׁוֹן',
  'להתקלח': 'לְהִתְקַלֵּחַ',
  'אוטובוס': 'אוֹטוֹבּוּס',
  'הסעה': 'הַסָּעָה',

  // טבע ופנאי
  'חצר': 'חָצֵר',
  'כדור': 'כַּדּוּר',
  'מוזיקה': 'מוּזִיקָה',
  'ציור': 'צִיּוּר',
  'ספר': 'סֵפֶר',
  'חם לי': 'חַם לִי',
  'קר לי': 'קַר לִי',
  'גשם': 'גֶּשֶׁם',
  'יכול': 'יָכוֹל',
  'מבין': 'מֵבִין',
  'שמחה': 'שְׂמֵחָה',
  'זמן': 'זְמַן',

  // אותיות ומיליות חיבור וקישור ומילות יחס מורחבות
  'ו-': 'וְ…',
  'ב-': 'בְּ…',
  'ל-': 'לְ…',
  'מ-': 'מִ…',
  'כ-': 'כְּ…',
  'מעל': 'מֵעַל',
  'מחוץ': 'מִחוּץ',
  'מול': 'מוּל',
  'מסביב': 'מִסָּבִיב',
  'בזמן': 'בִּזְמַן',
  'מאז': 'מֵאָז',
  'כי': 'כִּי',
  'בגלל': 'בִּגְלַל',
  'אז': 'אָז',
  'או': 'אוֹ',
  'אם': 'אִם',
  'גם': 'גַּם',
  'רק': 'רַק',
  'עדיין': 'עֲדַיִן',
  'במקום': 'בִּמְקוֹם',
  'למרות': 'לַמְרוֹת',
  'כדי': 'כְּדֵי',
  'תפוח': 'תַּפּוּחַ',
  'בננה': 'בָּנָנָה',
  'הילד': 'הַיֶּלֶד',
};

export const FAMILY_NIQQUD_MAP: Record<string, { label: string; roleNote: string }> = {
  feelings: { label: 'רְגָשׁוֹת', roleNote: 'אֵיךְ אֲנִי מַרְגִּישׁ' },
  actions: { label: 'פְּעֻלּוֹת', roleNote: 'מָה עוֹשִׂים' },
  needs: { label: 'צְרָכִים', roleNote: 'מָה אֲנִי צָרִיךְ' },
  school: { label: 'בֵּית סֵפֶר', roleNote: 'דְּבָרִים בַּכִּתָּה' },
  questions: { label: 'שְׁאֵלוֹת', roleNote: 'לִשְׁאוֹל וְלַעֲנוֹת' },
  connectors: { label: 'קִשּׁוּר', roleNote: 'מִלּוֹת חִבּוּר' },
  food: { label: 'אוֹכֶל', roleNote: 'לֶאֱכֹל וְלִשְׁתּוֹת' },
  people: { label: 'אֲנָשִׁים', roleNote: 'מִי אִתִּי' },
  home: { label: 'בַּיִת וְיוֹמְיוֹם', roleNote: 'שִׁגְרָה וַחֲפָצִים' },
  nature: { label: 'טֶבַע וּפְנַאי', roleNote: 'חָצֵר וְזְמַן פָּנוּי' },
  punctuation: { label: 'פִּסּוּק', roleNote: 'סִימָנֵי פִּסּוּק' },
};

export function getDisplayWord(
  word: string,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): string {
  const clean = stripNiqqud(word);
  if (!useNiqqud) return clean;
  const trimmed = clean.trim();
  return SYMBOL_NIQQUD_MAP[trimmed] || extraMap?.get(trimmed) || word;
}

export function getDisplaySentence(
  text: string,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): string {
  const clean = stripNiqqud(text);
  if (!useNiqqud) return clean;
  const trimmed = clean.trim();
  if (!trimmed) return clean;
  // Preserve multi-word known phrases first
  if (SYMBOL_NIQQUD_MAP[trimmed]) return SYMBOL_NIQQUD_MAP[trimmed];
  if (extraMap?.get(trimmed)) return extraMap.get(trimmed)!;
  return trimmed
    .split(/(\s+)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part;
      const match = part.match(/^([.,!?;:()\[\]"'״׳…]*)(.+?)([.,!?;:()\[\]"'״׳…]*)$/);
      if (!match) {
        return SYMBOL_NIQQUD_MAP[part] || extraMap?.get(part) || part;
      }
      const [, lead, core, trail] = match;
      const vocalizedCore = SYMBOL_NIQQUD_MAP[core] || extraMap?.get(core) || core;
      return `${lead}${vocalizedCore}${trail}`;
    })
    .join('');
}

export function getFamilyLabel(id: string, fallback: string, useNiqqud: boolean): string {
  if (!useNiqqud) return fallback;
  return FAMILY_NIQQUD_MAP[id]?.label || fallback;
}

export function getFamilyRoleNote(id: string, fallback: string, useNiqqud: boolean): string {
  if (!useNiqqud) return fallback;
  return FAMILY_NIQQUD_MAP[id]?.roleNote || fallback;
}

/**
 * Strips Hebrew Niqqud marks (U+0591..U+05C7) so guide search matches both
 * vocalized and unvocalized queries effortlessly.
 */
export function stripNiqqud(input: string): string {
  return input.replace(/[\u0591-\u05C7]/g, '');
}
