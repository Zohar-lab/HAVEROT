export interface PunctuationItem {
  id: string;
  word: string;
  label: string;
  niqqudLabel: string;
  spokenName: string;
  emoji: string;
  iconId: string;
  quickBar?: boolean;
}

export const PUNCTUATION_ITEMS: ReadonlyArray<PunctuationItem> = [
  {
    id: 'punct_period',
    word: '.',
    label: 'נקודה',
    niqqudLabel: 'נְקֻדָּה',
    spokenName: 'נקודה',
    emoji: '⚫',
    iconId: 'punct_period',
    quickBar: true,
  },
  {
    id: 'punct_comma',
    word: ',',
    label: 'פסיק',
    niqqudLabel: 'פְּסִיק',
    spokenName: 'פסיק',
    emoji: '،',
    iconId: 'punct_comma',
    quickBar: true,
  },
  {
    id: 'punct_question',
    word: '?',
    label: 'סימן שאלה',
    niqqudLabel: 'סִימַן שְׁאֵלָה',
    spokenName: 'סימן שאלה',
    emoji: '❓',
    iconId: 'punct_question',
    quickBar: true,
  },
  {
    id: 'punct_exclamation',
    word: '!',
    label: 'סימן קריאה',
    niqqudLabel: 'סִימַן קְרִיאָה',
    spokenName: 'סימן קריאה',
    emoji: '❗',
    iconId: 'punct_exclamation',
    quickBar: true,
  },
  {
    id: 'punct_colon',
    word: ':',
    label: 'נקודתיים',
    niqqudLabel: 'נְקֻדָּתַיִם',
    spokenName: 'נקודתיים',
    emoji: '׃',
    iconId: 'punct_colon',
    quickBar: false,
  },
  {
    id: 'punct_ellipsis',
    word: '...',
    label: 'שלוש נקודות',
    niqqudLabel: 'שָׁלוֹשׁ נְקֻדּוֹת',
    spokenName: 'שלוש נקודות',
    emoji: '…',
    iconId: 'punct_ellipsis',
    quickBar: false,
  },
];

export const QUICK_PUNCTUATION_ITEMS = PUNCTUATION_ITEMS.filter((item) => item.quickBar);

const PUNCTUATION_BY_WORD = new Map<string, PunctuationItem>(
  PUNCTUATION_ITEMS.map((item) => [item.word, item]),
);

export const SENTENCE_END_PUNCTUATION = new Set(['.', '?', '!', '...']);
export const CLAUSE_BREAK_PUNCTUATION = new Set([',', ':']);

export function isPunctuationWord(word: string): boolean {
  return PUNCTUATION_BY_WORD.has(word.trim());
}

export function getPunctuationItem(word: string): PunctuationItem | undefined {
  return PUNCTUATION_BY_WORD.get(word.trim());
}

export function getPunctuationDisplayLabel(word: string, useNiqqud: boolean): string | null {
  const item = getPunctuationItem(word);
  if (!item) return null;
  return useNiqqud ? item.niqqudLabel : item.label;
}

export function getPunctuationSpokenName(word: string): string | null {
  return getPunctuationItem(word)?.spokenName ?? null;
}
