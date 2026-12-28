export interface RegulationQuickAction {
  id: string;
  word: string;
  niqqudText: string;
  spokenText: string;
  emoji: string;
  buttonClass: string;
}

export const REGULATION_QUICK_ACTIONS: RegulationQuickAction[] = [
  {
    id: 'break-now',
    word: 'אני צריך הפסקה',
    niqqudText: 'אֲנִי צָרִיךְ הַפְסָקָה',
    spokenText: 'אני צריך הפסקה בבקשה',
    emoji: '⏸️',
    buttonClass: 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100',
  },
  {
    id: 'sensory-overload',
    word: 'רועש לי מדי',
    niqqudText: 'עוֹמֶס חוּשִׁי / שֶׁקֶט',
    spokenText: 'רועש לי מדי, אני צריך שקט בבקשה',
    emoji: '🔇',
    buttonClass: 'bg-violet-50 border-violet-200 text-violet-900 hover:bg-violet-100',
  },
];

export interface EnergyLevelOption {
  level: 1 | 2 | 3;
  label: string;
  niqqudLabel: string;
  spokenText: string;
  emoji: string;
  activeClass: string;
}

export const ENERGY_LEVEL_OPTIONS: EnergyLevelOption[] = [
  {
    level: 1,
    label: 'רגוע',
    niqqudLabel: 'רָגוּעַ',
    spokenText: 'אני מרגיש רגוע ובקשב עכשיו',
    emoji: '🟢',
    activeClass: 'bg-emerald-50 border-emerald-400 text-emerald-900',
  },
  {
    level: 2,
    label: 'עייף / בינוני',
    niqqudLabel: 'עָיֵף קְצָת',
    spokenText: 'קצת קשה לי או שאני עייף',
    emoji: '🟡',
    activeClass: 'bg-amber-50 border-amber-400 text-amber-950',
  },
  {
    level: 3,
    label: 'מוצף',
    niqqudLabel: 'מוּצָף',
    spokenText: 'קשה לי מאוד, אני מוצף וצריך הפסקה',
    emoji: '🔴',
    activeClass: 'bg-rose-50 border-rose-400 text-rose-950',
  },
];

export interface BreathingPattern {
  id: string;
  label: string;
  inhaleSec: number;
  holdSec: number;
  exhaleSec: number;
}

export const BREATHING_PATTERNS: BreathingPattern[] = [
  { id: 'calm-4-2-4', label: 'נשימה מרגיעה (4-2-4)', inhaleSec: 4, holdSec: 2, exhaleSec: 4 },
  { id: 'short-3-1-3', label: 'נשימה קצרה (3-1-3)', inhaleSec: 3, holdSec: 1, exhaleSec: 3 },
];

export interface VisualScheduleStep {
  id: string;
  label: string;
  niqqudLabel: string;
  emoji: string;
  durationMinutes: number;
  done: boolean;
}

export const DEFAULT_VISUAL_SCHEDULE: VisualScheduleStep[] = [
  {
    id: 'step-task',
    label: 'משימה בכיתה',
    niqqudLabel: 'מְשִׂימָה בַּכִּתָּה',
    emoji: '📘',
    durationMinutes: 10,
    done: false,
  },
  {
    id: 'step-check',
    label: 'בדיקה עם המורה',
    niqqudLabel: 'בְּדִיקָה עִם הַמּוֹרָה',
    emoji: '✅',
    durationMinutes: 3,
    done: false,
  },
  {
    id: 'step-break',
    label: 'הפסקה ומשחק',
    niqqudLabel: 'הַפְסָקָה וּמִשְׂחָק',
    emoji: '⚽',
    durationMinutes: 10,
    done: false,
  },
];

export const SCHEDULE_QUICK_STEPS: Array<{
  label: string;
  niqqudLabel: string;
  emoji: string;
  durationMinutes: number;
}> = [
  { label: 'עבודה בקבוצה', niqqudLabel: 'עֲבוֹדָה בִּקְבוּצָה', emoji: '👥', durationMinutes: 10 },
  { label: 'קריאה', niqqudLabel: 'קְרִיאָה', emoji: '📖', durationMinutes: 8 },
  { label: 'ציור / מחשב', niqqudLabel: 'צִיּוּר / מַחְשֵׁב', emoji: '🎨', durationMinutes: 10 },
  { label: 'אוכל ושתייה', niqqudLabel: 'אֹכֶל וּשְׁתִיָּה', emoji: '🥪', durationMinutes: 10 },
  { label: 'הפסקה שקטה', niqqudLabel: 'הַפְסָקָה שְׁקֵטָה', emoji: '🎧', durationMinutes: 5 },
];

export interface SocialOrContextPhrase {
  id: string;
  text: string;
  niqqudText: string;
  emoji: string;
}

export interface SocialOrContextCategory {
  id: string;
  kind: 'social_script' | 'context_board';
  label: string;
  niqqudLabel: string;
  accentClass: string;
  phrases: SocialOrContextPhrase[];
}

export const SOCIAL_AND_CONTEXT_CATEGORIES: SocialOrContextCategory[] = [
  {
    id: 'social-peer-entry',
    kind: 'social_script',
    label: 'פנייה לחברים',
    niqqudLabel: 'פְּנִיָּה לַחֲבֵרִים',
    accentClass: 'bg-sky-50 border-sky-200 text-sky-900',
    phrases: [
      { id: 'sp-1', text: 'אפשר להצטרף למשחק?', niqqudText: 'אֶפְשָׁר לְהִצְטָרֵף לַמִּשְׂחָק?', emoji: '🤝' },
      { id: 'sp-2', text: 'מה אתם משחקים?', niqqudText: 'מָה אַתֶּם מְשַׂחֲקִים?', emoji: '🎲' },
      { id: 'sp-3', text: 'תורי עכשיו או תורך?', niqqudText: 'תּוֹרִי עַכְשָׁו אוֹ תּוֹרְךָ?', emoji: '🔄' },
      { id: 'sp-4', text: 'היה לי כיף לשחק איתך', niqqudText: 'הָיָה לִי כֵּיף לְשַׂחֵק אִתְּךָ', emoji: '😊' },
    ],
  },
  {
    id: 'social-repair',
    kind: 'social_script',
    label: 'תיקון אי-הבנה',
    niqqudLabel: 'תִּקּוּן אִי־הֲבָנָה',
    accentClass: 'bg-amber-50 border-amber-200 text-amber-950',
    phrases: [
      { id: 'sr-1', text: 'התכוונתי למשהו אחר, אראה שוב', niqqudText: 'הִתְכַּוַּנְתִּי לְמַשֶּׁהוּ אַחֵר', emoji: '🔁' },
      { id: 'sr-2', text: 'רגע, אני מקליד עוד מילה', niqqudText: 'רֶגַע, אֲנִי מַקְלִיד עוֹד מִלָּה', emoji: '⏳' },
      { id: 'sr-3', text: 'אפשר לשאול אותי שאלה של כן או לא?', niqqudText: 'אֶפְשָׁר שְׁאֵלָה שֶׁל כֵּן אוֹ לֹא?', emoji: '❓' },
      { id: 'sr-4', text: 'לא לזה התכוונתי', niqqudText: 'לֹא לָזֶה הִתְכַּוַּנְתִּי', emoji: '🙅' },
    ],
  },
  {
    id: 'social-humor',
    kind: 'social_script',
    label: 'דעה והומור',
    niqqudLabel: 'דֵּעָה וְהוּמוֹר',
    accentClass: 'bg-pink-50 border-pink-200 text-pink-950',
    phrases: [
      { id: 'sh-1', text: 'אני צוחק! זה מצחיק', niqqudText: 'אֲנִי צוֹחֵק! זֶה מַצְחִיק', emoji: '😄' },
      { id: 'sh-2', text: 'רעיון מעולה!', niqqudText: 'רַעְיוֹן מְעֻלֶּה!', emoji: '💡' },
      { id: 'sh-3', text: 'אני חושב אחרת', niqqudText: 'אֲנִי חוֹשֵׁב אַחֶרֶת', emoji: '💬' },
      { id: 'sh-4', text: 'אני מסכים איתך', niqqudText: 'אֲנִי מַסְכִּים אִתְּךָ', emoji: '👍' },
    ],
  },
  {
    id: 'context-recess',
    kind: 'context_board',
    label: 'לוח הפסקה וחצר',
    niqqudLabel: 'לוּחַ הַפְסָקָה',
    accentClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    phrases: [
      { id: 'cr-1', text: 'בוא נשחק בכדור', niqqudText: 'בּוֹא נְשַׂחֵק בַּכַּדּוּר', emoji: '⚽' },
      { id: 'cr-2', text: 'אני רוצה לשבת בצל ולנוח', niqqudText: 'אֲנִי רוֹצֶה לָשֶׁבֶת וְלָנוּחַ', emoji: '🌳' },
      { id: 'cr-3', text: 'איפה החבר שלי?', niqqudText: 'אֵיפֹה הֶחָבֵר שֶׁלִּי?', emoji: '🔍' },
      { id: 'cr-4', text: 'אני צמא ורוצה מים', niqqudText: 'אֲנִי צָמֵא וְרוֹצֶה מַיִם', emoji: '💧' },
    ],
  },
  {
    id: 'context-group',
    kind: 'context_board',
    label: 'עבודה בקבוצה וכיתה',
    niqqudLabel: 'עֲבוֹדָה בִּקְבוּצָה',
    accentClass: 'bg-indigo-50 border-indigo-200 text-indigo-950',
    phrases: [
      { id: 'cg-1', text: 'אני מוכן לתור שלי', niqqudText: 'אֲנִי מוּכָן לַתּוֹר שֶׁלִּי', emoji: '🙋' },
      { id: 'cg-2', text: 'אפשר להקריא שוב את ההוראות?', niqqudText: 'אֶפְשָׁר לְהַקְרִיא שׁוּב?', emoji: '🔊' },
      { id: 'cg-3', text: 'צריך עוד זמן בבקשה', niqqudText: 'צָרִיךְ עוֹד זְמַן בְּבַקָּשָׁה', emoji: '⏱️' },
      { id: 'cg-4', text: 'סיימנו את החלק שלנו', niqqudText: 'סִיַּמְנוּ אֶת הַחֵלֶק שֶׁלָּנוּ', emoji: '🌟' },
    ],
  },
];
