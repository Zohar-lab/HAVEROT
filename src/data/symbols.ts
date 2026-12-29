import type { SymbolToken } from '../types';
import { PUNCTUATION_ITEMS } from './punctuation';

export interface SymbolItem {
  word: string;
  /** Compact fallback emoji stored in Firestore `tokens[].emoji` for backwards compatibility */
  emoji: string;
  /** Modern vector pictogram identifier rendered via <AacPictogram /> */
  iconId: string;
  /** Optional semantic color overrides for individual symbols (e.g. emotions differentiation) */
  cardClass?: string;
  iconTintClass?: string;
  chipClass?: string;
}

export interface SymbolFamily {
  id: string;
  label: string;
  /** Modified Fitzgerald Key grammatical role descriptor */
  roleNote: string;
  iconKey:
    | 'smile'
    | 'heart'
    | 'zap'
    | 'school'
    | 'help'
    | 'link'
    | 'utensils'
    | 'users'
    | 'home'
    | 'sun'
    | 'punctuation';
  /** Balanced, sensory-friendly muted pastel Fitzgerald palette */
  cardClass: string;
  iconTintClass: string;
  tabActiveClass: string;
  tabDotColor: string;
  chipClass: string;
  symbols: SymbolItem[];
}

/**
 * Organized using the Modified Fitzgerald Key with sensory-friendly muted tints:
 * - Sky Blue: Feelings / Descriptors
 * - Soft Rose: Needs & Requests
 * - Sage Green: Verbs / Actions
 * - Gentle Apricot: School & Food Nouns
 * - Soft Lavender: Questions & Connectors
 * - Warm Yellow: People & Pronouns
 */
export const SYMBOL_FAMILIES: SymbolFamily[] = [
  {
    id: 'feelings',
    label: 'רגשות',
    roleNote: 'תיאורים',
    iconKey: 'smile',
    cardClass: 'bg-[#F0F7FC] border-[#CFE3F3] hover:border-[#7CB4DF] text-[#173D5C]',
    iconTintClass: 'text-[#2571AD]',
    tabActiveClass: 'bg-[#2571AD] border-[#2571AD] text-white shadow-sm',
    tabDotColor: 'bg-[#2571AD]',
    chipClass: 'bg-[#F0F7FC] border-[#CFE3F3] text-[#173D5C]',
    symbols: [
      {
        word: 'שמח',
        emoji: '😊',
        iconId: 'face_happy',
        cardClass: 'bg-[#FEF9E1] border-[#F0D975] hover:border-[#D9B428] text-[#5C4408]',
        iconTintClass: 'text-[#B8860B]',
        chipClass: 'bg-[#FEF9E1] border-[#F0D975] text-[#5C4408]',
      },
      {
        word: 'עצוב',
        emoji: '😢',
        iconId: 'face_sad',
        cardClass: 'bg-[#EBF4FC] border-[#B4D4EF] hover:border-[#5D9FD6] text-[#153A5C]',
        iconTintClass: 'text-[#1E6BA8]',
        chipClass: 'bg-[#EBF4FC] border-[#B4D4EF] text-[#153A5C]',
      },
      {
        word: 'כועס',
        emoji: '😠',
        iconId: 'face_angry',
        cardClass: 'bg-[#FDEEEF] border-[#F2B8BE] hover:border-[#D96B76] text-[#631B24]',
        iconTintClass: 'text-[#BE2C3E]',
        chipClass: 'bg-[#FDEEEF] border-[#F2B8BE] text-[#631B24]',
      },
      {
        word: 'עייף',
        emoji: '🥱',
        iconId: 'face_tired',
        cardClass: 'bg-[#F2F3F7] border-[#CFD3DF] hover:border-[#8D95AB] text-[#2F364A]',
        iconTintClass: 'text-[#525D7A]',
        chipClass: 'bg-[#F2F3F7] border-[#CFD3DF] text-[#2F364A]',
      },
      {
        word: 'מפחד',
        emoji: '😨',
        iconId: 'face_scared',
        cardClass: 'bg-[#F4EFFB] border-[#D3C0EE] hover:border-[#9B77D4] text-[#3B2163]',
        iconTintClass: 'text-[#6D41B5]',
        chipClass: 'bg-[#F4EFFB] border-[#D3C0EE] text-[#3B2163]',
      },
      {
        word: 'מתרגש',
        emoji: '🤩',
        iconId: 'face_excited',
        cardClass: 'bg-[#FFF3E6] border-[#F6C89A] hover:border-[#DF8E3C] text-[#623308]',
        iconTintClass: 'text-[#C86A14]',
        chipClass: 'bg-[#FFF3E6] border-[#F6C89A] text-[#623308]',
      },
      {
        word: 'מבולבל',
        emoji: '😕',
        iconId: 'face_confused',
        cardClass: 'bg-[#F7F1FA] border-[#DFC4EB] hover:border-[#B57FD1] text-[#4B2361]',
        iconTintClass: 'text-[#8443A8]',
        chipClass: 'bg-[#F7F1FA] border-[#DFC4EB] text-[#4B2361]',
      },
      {
        word: 'רגוע',
        emoji: '😌',
        iconId: 'face_calm',
        cardClass: 'bg-[#EAF8F2] border-[#B2DEC8] hover:border-[#4EAD82] text-[#144732]',
        iconTintClass: 'text-[#1F8359]',
        chipClass: 'bg-[#EAF8F2] border-[#B2DEC8] text-[#144732]',
      },
      {
        word: 'גאה',
        emoji: '🥹',
        iconId: 'face_proud',
        cardClass: 'bg-[#EEF6EC] border-[#B8D8B0] hover:border-[#62A453] text-[#1E4716]',
        iconTintClass: 'text-[#397D29]',
        chipClass: 'bg-[#EEF6EC] border-[#B8D8B0] text-[#1E4716]',
      },
      {
        word: 'משעמם לי',
        emoji: '😐',
        iconId: 'face_bored',
        cardClass: 'bg-[#F6F2EC] border-[#DDD2C3] hover:border-[#AA967D] text-[#473B2C]',
        iconTintClass: 'text-[#756147]',
        chipClass: 'bg-[#F6F2EC] border-[#DDD2C3] text-[#473B2C]',
      },
    ],
  },
  {
    id: 'actions',
    label: 'פעולות',
    roleNote: 'פעלים',
    iconKey: 'zap',
    cardClass: 'bg-[#EFF8F3] border-[#C5E4D3] hover:border-[#6FC096] text-[#18442D]',
    iconTintClass: 'text-[#2B8255]',
    tabActiveClass: 'bg-[#2B8255] border-[#2B8255] text-white shadow-sm',
    tabDotColor: 'bg-[#2B8255]',
    chipClass: 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]',
    symbols: [
      { word: 'רוצה', emoji: '👉', iconId: 'want' },
      { word: 'לא רוצה', emoji: '🙅', iconId: 'dont_want' },
      { word: 'לשחק', emoji: '🎲', iconId: 'play' },
      { word: 'לקרוא', emoji: '📖', iconId: 'read' },
      { word: 'לכתוב', emoji: '✏️', iconId: 'write' },
      { word: 'לשמוע', emoji: '👂', iconId: 'listen' },
      { word: 'ללכת', emoji: '🚶', iconId: 'walk' },
      { word: 'לסיים', emoji: '✅', iconId: 'finish' },
    ],
  },
  {
    id: 'needs',
    label: 'צרכים',
    roleNote: 'בקשות',
    iconKey: 'heart',
    cardClass: 'bg-[#FDF2F4] border-[#F2CFD7] hover:border-[#DC8FA0] text-[#5C1F2F]',
    iconTintClass: 'text-[#B3435E]',
    tabActiveClass: 'bg-[#B3435E] border-[#B3435E] text-white shadow-sm',
    tabDotColor: 'bg-[#B3435E]',
    chipClass: 'bg-[#FDF2F4] border-[#F2CFD7] text-[#5C1F2F]',
    symbols: [
      { word: 'עזרה', emoji: '🙋', iconId: 'help_hand' },
      { word: 'הפסקה', emoji: '⏸️', iconId: 'pause' },
      { word: 'שירותים', emoji: '🚻', iconId: 'restroom' },
      { word: 'מים', emoji: '💧', iconId: 'water' },
      { word: 'אוכל', emoji: '🍎', iconId: 'apple' },
      { word: 'שקט', emoji: '🤫', iconId: 'quiet' },
      { word: 'חיבוק', emoji: '🤗', iconId: 'hug' },
      { word: 'די', emoji: '✋', iconId: 'stop' },
      { word: 'כואב לי', emoji: '🤕', iconId: 'hard' },
      { word: 'רגע', emoji: '⏳', iconId: 'pause' },
    ],
  },
  {
    id: 'school',
    label: 'בית ספר',
    roleNote: 'שמות עצם',
    iconKey: 'school',
    cardClass: 'bg-[#FEF5EE] border-[#F4D6BE] hover:border-[#E2A578] text-[#5E2F12]',
    iconTintClass: 'text-[#C05E22]',
    tabActiveClass: 'bg-[#C05E22] border-[#C05E22] text-white shadow-sm',
    tabDotColor: 'bg-[#C05E22]',
    chipClass: 'bg-[#FEF5EE] border-[#F4D6BE] text-[#5E2F12]',
    symbols: [
      { word: 'מורה', emoji: '👩‍🏫', iconId: 'teacher' },
      { word: 'כיתה', emoji: '🏫', iconId: 'classroom' },
      { word: 'מחברת', emoji: '📓', iconId: 'notebook' },
      { word: 'עיפרון', emoji: '✏️', iconId: 'write' },
      { word: 'מחשב', emoji: '💻', iconId: 'computer' },
      { word: 'משימה', emoji: '📝', iconId: 'task' },
      { word: 'קשה לי', emoji: '😓', iconId: 'hard' },
      { word: 'הבנתי', emoji: '💡', iconId: 'understood' },
    ],
  },
  {
    id: 'questions',
    label: 'שאלות',
    roleNote: 'מילות שאלה',
    iconKey: 'help',
    cardClass: 'bg-[#F5F1FC] border-[#DDD2F2] hover:border-[#A992DF] text-[#3B266B]',
    iconTintClass: 'text-[#6847B0]',
    tabActiveClass: 'bg-[#6847B0] border-[#6847B0] text-white shadow-sm',
    tabDotColor: 'bg-[#6847B0]',
    chipClass: 'bg-[#F5F1FC] border-[#DDD2F2] text-[#3B266B]',
    symbols: [
      { word: 'מה', emoji: '❓', iconId: 'what' },
      { word: 'מי', emoji: '👤', iconId: 'who' },
      { word: 'איפה', emoji: '📍', iconId: 'where' },
      { word: 'מתי', emoji: '⏰', iconId: 'when' },
      { word: 'למה', emoji: '🤔', iconId: 'why' },
      { word: 'אפשר', emoji: '🙏', iconId: 'please' },
      { word: 'כן', emoji: '👍', iconId: 'yes' },
      { word: 'לא', emoji: '👎', iconId: 'no' },
    ],
  },
  {
    id: 'connectors',
    label: 'קישור',
    roleNote: 'מילות ליבה',
    iconKey: 'link',
    cardClass: 'bg-[#EEF8F7] border-[#C1E2DE] hover:border-[#6FBAB1] text-[#174642]',
    iconTintClass: 'text-[#1F7A70]',
    tabActiveClass: 'bg-[#1F7A70] border-[#1F7A70] text-white shadow-sm',
    tabDotColor: 'bg-[#1F7A70]',
    chipClass: 'bg-[#EEF8F7] border-[#C1E2DE] text-[#174642]',
    symbols: [
      { word: 'אני', emoji: '🙋‍♂️', iconId: 'point_self' },
      { word: 'אתה', emoji: '🫵', iconId: 'point_you' },
      { word: 'את', emoji: '🫵', iconId: 'point_you_f' },
      { word: 'ו-', emoji: '➕', iconId: 'and' },
      { word: 'וגם', emoji: '➕', iconId: 'and' },
      { word: 'אבל', emoji: '🔀', iconId: 'but' },
      { word: 'עכשיו', emoji: '⚡', iconId: 'now' },
      { word: 'אחר כך', emoji: '⏭️', iconId: 'later' },
      { word: 'עוד', emoji: '🔁', iconId: 'more' },
      { word: 'כי', emoji: '💡', iconId: 'understood' },
      { word: 'בגלל', emoji: '🔍', iconId: 'why' },
      { word: 'אז', emoji: '➡️', iconId: 'want' },
      { word: 'או', emoji: '🔀', iconId: 'but' },
      { word: 'אם', emoji: '❓', iconId: 'what' },
      { word: 'גם', emoji: '➕', iconId: 'and' },
      { word: 'רק', emoji: '1️⃣', iconId: 'pause' },
      { word: 'עדיין', emoji: '⏳', iconId: 'when' },
      { word: 'במקום', emoji: '🔁', iconId: 'more' },
      { word: 'למרות', emoji: '💪', iconId: 'hard' },
      { word: 'כדי', emoji: '🎯', iconId: 'finish' },
      { word: 'מעל', emoji: '⬆️', iconId: 'where' },
      { word: 'מחוץ', emoji: '📤', iconId: 'exit' },
      { word: 'מול', emoji: '↔️', iconId: 'friend' },
      { word: 'מסביב', emoji: '🔄', iconId: 'more' },
      { word: 'בזמן', emoji: '⏱️', iconId: 'when' },
      { word: 'מאז', emoji: '➡️', iconId: 'later' },
    ],
  },
  {
    id: 'food',
    label: 'אוכל',
    roleNote: 'שתייה וחפצים',
    iconKey: 'utensils',
    cardClass: 'bg-[#FEF7EC] border-[#F3DCBA] hover:border-[#DFB170] text-[#5C3D12]',
    iconTintClass: 'text-[#B5741A]',
    tabActiveClass: 'bg-[#B5741A] border-[#B5741A] text-white shadow-sm',
    tabDotColor: 'bg-[#B5741A]',
    chipClass: 'bg-[#FEF7EC] border-[#F3DCBA] text-[#5C3D12]',
    symbols: [
      { word: 'כריך', emoji: '🥪', iconId: 'sandwich' },
      { word: 'פרי', emoji: '🍌', iconId: 'fruit' },
      { word: 'חטיף', emoji: '🥨', iconId: 'snack' },
      { word: 'חלב', emoji: '🥛', iconId: 'milk' },
      { word: 'מיץ', emoji: '🧃', iconId: 'juice' },
      { word: 'רעב', emoji: '🍽️', iconId: 'hungry' },
      { word: 'צמא', emoji: '🥤', iconId: 'thirsty' },
      { word: 'טעים', emoji: '😋', iconId: 'tasty' },
    ],
  },
  {
    id: 'people',
    label: 'אנשים',
    roleNote: 'דמויות וחברה',
    iconKey: 'users',
    cardClass: 'bg-[#FEFAEB] border-[#F0E1AE] hover:border-[#D9BD62] text-[#55420E]',
    iconTintClass: 'text-[#A07A12]',
    tabActiveClass: 'bg-[#A07A12] border-[#A07A12] text-white shadow-sm',
    tabDotColor: 'bg-[#A07A12]',
    chipClass: 'bg-[#FEFAEB] border-[#F0E1AE] text-[#55420E]',
    symbols: [
      { word: 'חבר', emoji: '🤝', iconId: 'friend' },
      { word: 'חברה', emoji: '👯‍♀️', iconId: 'friend_f' },
      { word: 'אמא', emoji: '👩', iconId: 'person_mom' },
      { word: 'אבא', emoji: '👨', iconId: 'person_dad' },
      { word: 'יועצת', emoji: '💬', iconId: 'counselor' },
      { word: 'סייעת', emoji: '🩺', iconId: 'assistant' },
      { word: 'שלום', emoji: '👋', iconId: 'gesture_wave' },
      { word: 'תודה', emoji: '💖', iconId: 'please' },
    ],
  },
  {
    id: 'home',
    label: 'בית ויומיום',
    roleNote: 'חפצים ושגרה',
    iconKey: 'home',
    cardClass: 'bg-[#F3F5FC] border-[#CBD5F0] hover:border-[#7B95DC] text-[#1E2E5C]',
    iconTintClass: 'text-[#3B5BB5]',
    tabActiveClass: 'bg-[#3B5BB5] border-[#3B5BB5] text-white shadow-sm',
    tabDotColor: 'bg-[#3B5BB5]',
    chipClass: 'bg-[#F3F5FC] border-[#CBD5F0] text-[#1E2E5C]',
    symbols: [
      { word: 'בית', emoji: '🏠', iconId: 'classroom' },
      { word: 'תיק', emoji: '🎒', iconId: 'notebook' },
      { word: 'בגד', emoji: '👕', iconId: 'default' },
      { word: 'טלפון', emoji: '📱', iconId: 'computer' },
      { word: 'לישון', emoji: '🛏️', iconId: 'face_tired' },
      { word: 'להתקלח', emoji: '🚿', iconId: 'water' },
      { word: 'אוטובוס', emoji: '🚌', iconId: 'walk' },
      { word: 'הסעה', emoji: '🚐', iconId: 'walk' },
    ],
  },
  {
    id: 'nature',
    label: 'טבע ופנאי',
    roleNote: 'חצר וזמן פנוי',
    iconKey: 'sun',
    cardClass: 'bg-[#F1F9F1] border-[#C6E4C6] hover:border-[#72BE72] text-[#1B471B]',
    iconTintClass: 'text-[#2E7D32]',
    tabActiveClass: 'bg-[#2E7D32] border-[#2E7D32] text-white shadow-sm',
    tabDotColor: 'bg-[#2E7D32]',
    chipClass: 'bg-[#F1F9F1] border-[#C6E4C6] text-[#1B471B]',
    symbols: [
      { word: 'חצר', emoji: '🌳', iconId: 'play' },
      { word: 'כדור', emoji: '⚽', iconId: 'play' },
      { word: 'מוזיקה', emoji: '🎵', iconId: 'listen' },
      { word: 'ציור', emoji: '🎨', iconId: 'write' },
      { word: 'ספר', emoji: '📚', iconId: 'read' },
      { word: 'חם לי', emoji: '☀️', iconId: 'default' },
      { word: 'קר לי', emoji: '❄️', iconId: 'default' },
      { word: 'גשם', emoji: '🌧️', iconId: 'water' },
    ],
  },
  {
    id: 'punctuation',
    label: 'פיסוק',
    roleNote: 'סימני פיסוק',
    iconKey: 'punctuation',
    cardClass: 'bg-[#F5F6F8] border-[#D3D9E4] hover:border-[#7B8BA5] text-[#222B3B]',
    iconTintClass: 'text-[#475569]',
    tabActiveClass: 'bg-[#475569] border-[#475569] text-white shadow-sm',
    tabDotColor: 'bg-[#475569]',
    chipClass: 'bg-[#F5F6F8] border-[#D3D9E4] text-[#222B3B]',
    symbols: PUNCTUATION_ITEMS.map((item) => ({
      word: item.word,
      emoji: item.emoji,
      iconId: item.iconId,
    })),
  },
];

export const WORD_TO_EMOJI = new Map<string, string>();
export const WORD_TO_ICON = new Map<string, string>();
export const WORD_TO_CHIP_STYLE = new Map<string, { chipClass: string; iconTintClass: string }>();

for (const family of SYMBOL_FAMILIES) {
  for (const symbol of family.symbols) {
    WORD_TO_EMOJI.set(symbol.word, symbol.emoji);
    WORD_TO_ICON.set(symbol.word, symbol.iconId);
    WORD_TO_CHIP_STYLE.set(symbol.word, {
      chipClass: symbol.chipClass || family.chipClass,
      iconTintClass: symbol.iconTintClass || family.iconTintClass,
    });
  }
}

/**
 * Anchor Row of high-frequency Hebrew core vocabulary words (always one click away)
 */
export const CORE_QUICK_WORDS: SymbolItem[] = [
  { word: 'שלום', emoji: '👋', iconId: 'gesture_wave' },
  { word: 'אני', emoji: '🙋‍♂️', iconId: 'point_self' },
  { word: 'רוצה', emoji: '👉', iconId: 'want' },
  { word: 'עזרה', emoji: '🙋', iconId: 'help_hand' },
  { word: 'כן', emoji: '👍', iconId: 'yes' },
  { word: 'לא', emoji: '👎', iconId: 'no' },
  { word: 'תודה', emoji: '💖', iconId: 'please' },
];

export function textToTokens(text: string): SymbolToken[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ({
      word,
      emoji: WORD_TO_EMOJI.get(word) || '💬',
    }));
}

export function resolveIconId(word: string): string {
  return WORD_TO_ICON.get(word.trim()) || 'default';
}

export function resolveChipStyle(word: string): {
  chipClass: string;
  iconTintClass: string;
} {
  return (
    WORD_TO_CHIP_STYLE.get(word.trim()) || {
      chipClass: 'bg-slate-50 border-slate-200 text-slate-800',
      iconTintClass: 'text-slate-500',
    }
  );
}
