import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookTemplate,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Heart,
  HelpCircle,
  Home,
  Link2,
  Plus,
  School,
  Search,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Users,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import {
  getPunctuationDisplayLabel,
  isPunctuationWord,
  QUICK_PUNCTUATION_ITEMS,
} from '../data/punctuation';
import {
  CORE_QUICK_WORDS,
  resolveChipStyle,
  SYMBOL_FAMILIES,
  type SymbolFamily,
} from '../data/symbols';
import {
  getDisplayWord,
  getFamilyLabel,
  getFamilyRoleNote,
  stripNiqqud,
} from '../data/symbolNiqqud';
import { useAccessibilitySettings, type SymbolSize } from '../hooks/useAccessibilitySettings';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import {
  computeNextGridIndex,
  useAccessibilityInputController,
} from '../lib/accessibilityInputController';
import type { CustomSymbolDoc, SymbolToken } from '../types';
import { AacPictogram } from './AacPictogram';
import { InfoHelpButton } from './InfoHelpButton';
import { TeacherPinMenu } from './TeacherPinMenu';

const FAVORITES_STORAGE_KEY = 'kesher_haifa_favorite_symbols_v1';
const RECENTS_STORAGE_KEY = 'kesher_haifa_recent_symbols_v1';
const CORE_WORD_SET = new Set(CORE_QUICK_WORDS.map((c) => c.word));

interface SymbolBoardProps {
  onSelectSymbol: (token: SymbolToken) => void;
  onPreviewSpeak?: (word: string) => void;
  onSelectFamily?: (label: string) => void;
  onOpenHelp?: (topicId: HelpTopicId) => void;
  onOpenTemplates?: () => void;
  onOpenAddCustom?: () => void;
  onDeleteCustom?: (symbolId: string) => void;
  customSymbols?: CustomSymbolDoc[];
  isStaff?: boolean;
  useNiqqud?: boolean;
  disabled?: boolean;
  /** 'messenger' collapses teacher toolbar into PIN-protected menu (CHG-017). */
  boardMode?: 'messenger' | 'training';
  /** Optional target window when portaled into Document Picture-in-Picture */
  portalWindow?: Window | null;
  /** Streamlined spacing when rendered in floating / side-panel virtual keyboard */
  compactFloating?: boolean;
}

interface BoardEntry {
  key: string;
  word: string;
  displayWord: string;
  emoji: string;
  iconId?: string;
  cardClass: string;
  iconTintClass: string;
  familyLabel: string;
  customId?: string;
}

function loadWordList(key: string): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((w): w is string => typeof w === 'string' && w.trim().length > 0).slice(0, 14)
      : [];
  } catch {
    return [];
  }
}

function saveWordList(key: string, words: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(words.slice(0, 14)));
  } catch {
    // Ignore restricted storage errors
  }
}

function FamilyIcon({ iconKey }: { iconKey: SymbolFamily['iconKey'] | 'custom' }) {
  const cls = 'w-4 h-4 sm:w-5 sm:h-5';
  switch (iconKey) {
    case 'smile':
      return <Smile className={cls} strokeWidth={2.2} />;
    case 'heart':
      return <Heart className={cls} strokeWidth={2.2} />;
    case 'zap':
      return <Zap className={cls} strokeWidth={2.2} />;
    case 'school':
      return <School className={cls} strokeWidth={2.2} />;
    case 'help':
      return <HelpCircle className={cls} strokeWidth={2.2} />;
    case 'link':
      return <Link2 className={cls} strokeWidth={2.2} />;
    case 'utensils':
      return <Utensils className={cls} strokeWidth={2.2} />;
    case 'users':
      return <Users className={cls} strokeWidth={2.2} />;
    case 'home':
      return <Home className={cls} strokeWidth={2.2} />;
    case 'sun':
      return <Sun className={cls} strokeWidth={2.2} />;
    case 'punctuation':
      return (
        <span className="text-[13px] sm:text-sm font-black leading-none tracking-tight">
          ?!
        </span>
      );
    case 'custom':
      return <Sparkles className={cls} strokeWidth={2.2} />;
  }
}

const SIZE_CLASSES: Record<
  SymbolSize,
  { grid: string; card: string; iconWrap: string; iconSvg: string; emoji: string; word: string }
> = {
  sm: {
    grid: 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 auto-rows-fr gap-2.5',
    card: 'min-w-[56px] min-h-[88px] px-2.5 py-2.5 gap-1.5 rounded-xl',
    iconWrap: 'w-10 h-10 rounded-xl',
    iconSvg: 'w-7 h-7',
    emoji: 'text-2xl',
    word: 'text-xs sm:text-[13px]',
  },
  md: {
    grid: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 auto-rows-fr gap-3',
    card: 'min-w-[56px] min-h-[108px] px-3 py-3 gap-2 rounded-2xl',
    iconWrap: 'w-12 h-12 sm:w-14 sm:h-14 rounded-xl',
    iconSvg: 'w-9 h-9 sm:w-10 sm:h-10',
    emoji: 'text-2xl sm:text-3xl',
    word: 'text-sm sm:text-[15px]',
  },
  lg: {
    grid: 'grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 auto-rows-fr gap-3.5',
    card: 'min-w-[56px] min-h-[132px] px-3.5 py-4 gap-2.5 rounded-2xl',
    iconWrap: 'w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl',
    iconSvg: 'w-11 h-11',
    emoji: 'text-3xl sm:text-4xl',
    word: 'text-base sm:text-lg',
  },
};

const ESSENTIAL_SIZE_CLASSES: Record<
  SymbolSize,
  { grid: string; card: string; iconWrap: string; iconSvg: string; emoji: string; word: string }
> = {
  sm: {
    grid: 'grid-cols-3 sm:grid-cols-4 auto-rows-min gap-1.5',
    card: 'min-w-[52px] min-h-[70px] px-1.5 py-1.5 gap-1 rounded-xl',
    iconWrap: 'w-8 h-8 rounded-lg',
    iconSvg: 'w-5 h-5',
    emoji: 'text-lg',
    word: 'text-[11px] leading-tight',
  },
  md: {
    grid: 'grid-cols-3 sm:grid-cols-4 auto-rows-min gap-2',
    card: 'min-w-[56px] min-h-[82px] px-2 py-2 gap-1 rounded-xl',
    iconWrap: 'w-9 h-9 rounded-lg',
    iconSvg: 'w-6 h-6',
    emoji: 'text-xl',
    word: 'text-xs leading-tight',
  },
  lg: {
    grid: 'grid-cols-2 sm:grid-cols-3 auto-rows-min gap-2',
    card: 'min-w-[60px] min-h-[96px] px-2.5 py-2.5 gap-1.5 rounded-2xl',
    iconWrap: 'w-11 h-11 rounded-xl',
    iconSvg: 'w-8 h-8',
    emoji: 'text-2xl',
    word: 'text-sm leading-tight',
  },
};

const CUSTOM_FAMILY_STYLE = {
  cardClass: 'bg-[#F8F3FC] border-[#E0CCF2] hover:border-[#B587DF] text-[#422061]',
  iconTintClass: 'text-[#7C3AED]',
  tabActiveClass: 'bg-[#7C3AED] border-[#7C3AED] text-white shadow-sm',
  tabDotColor: 'bg-[#7C3AED]',
};

export function SymbolBoard({
  onSelectSymbol,
  onPreviewSpeak,
  onSelectFamily,
  onOpenHelp,
  onOpenTemplates,
  onOpenAddCustom,
  onDeleteCustom,
  customSymbols = [],
  isStaff = false,
  useNiqqud = false,
  disabled = false,
  boardMode = 'training',
  portalWindow = null,
  compactFloating = false,
}: SymbolBoardProps) {
  const { settings, updateSettings, toggleMaskedWord, clearMaskedWords } =
    useAccessibilitySettings();
  const { isEssential: deviceEssential, isTouch } = useDeviceProfile();
  const isEssential = deviceEssential || compactFloating;
  const [activeFamilyId, setActiveFamilyId] = useState<string>(SYMBOL_FAMILIES[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [maskEditMode, setMaskEditMode] = useState(false);
  const [boardConfigOpen, setBoardConfigOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => loadWordList(FAVORITES_STORAGE_KEY));
  const [recents, setRecents] = useState<string[]>(() => loadWordList(RECENTS_STORAGE_KEY));
  const gridRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const boardConfigRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!boardConfigOpen) return undefined;
    const ownerDoc = portalWindow?.document ?? document;
    const handlePointerDown = (e: MouseEvent) => {
      if (boardConfigRef.current && !boardConfigRef.current.contains(e.target as Node)) {
        setBoardConfigOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBoardConfigOpen(false);
    };
    ownerDoc.addEventListener('mousedown', handlePointerDown);
    ownerDoc.addEventListener('keydown', handleKeyDown);
    return () => {
      ownerDoc.removeEventListener('mousedown', handlePointerDown);
      ownerDoc.removeEventListener('keydown', handleKeyDown);
    };
  }, [boardConfigOpen, portalWindow]);

  useEffect(() => {
    saveWordList(FAVORITES_STORAGE_KEY, favorites);
  }, [favorites]);

  useEffect(() => {
    saveWordList(RECENTS_STORAGE_KEY, recents);
  }, [recents]);

  const sizeCfg = isEssential
    ? ESSENTIAL_SIZE_CLASSES[settings.symbolSize]
    : SIZE_CLASSES[settings.symbolSize];
  const showInlineSearch = !isEssential || searchExpanded || searchQuery.length > 0;

  const allEntries = useMemo<BoardEntry[]>(() => {
    const builtIn: BoardEntry[] = [];
    for (const family of SYMBOL_FAMILIES) {
      for (const sym of family.symbols) {
        builtIn.push({
          key: `${family.id}:${sym.word}`,
          word: sym.word,
          displayWord:
            getPunctuationDisplayLabel(sym.word, useNiqqud) ??
            getDisplayWord(sym.word, useNiqqud),
          emoji: sym.emoji,
          iconId: sym.iconId,
          cardClass: sym.cardClass || family.cardClass,
          iconTintClass: sym.iconTintClass || family.iconTintClass,
          familyLabel: family.label,
        });
      }
    }

    const customEntries: BoardEntry[] = customSymbols.map((sym) => {
      const targetFamily = SYMBOL_FAMILIES.find((f) => f.id === sym.familyId);
      return {
        key: `custom:${sym.id}`,
        word: sym.word,
        displayWord: useNiqqud && sym.niqqudWord ? sym.niqqudWord : getDisplayWord(sym.word, useNiqqud),
        emoji: sym.emoji || '⭐',
        cardClass: targetFamily?.cardClass || CUSTOM_FAMILY_STYLE.cardClass,
        iconTintClass: targetFamily?.iconTintClass || CUSTOM_FAMILY_STYLE.iconTintClass,
        familyLabel: targetFamily?.label || 'מותאמים אישית',
        customId: sym.id,
      };
    });

    return [...builtIn, ...customEntries];
  }, [customSymbols, useNiqqud]);

  const entryByWord = useMemo(() => {
    const map = new Map<string, BoardEntry>();
    for (const entry of allEntries) {
      if (!map.has(entry.word)) {
        map.set(entry.word, entry);
      }
    }
    return map;
  }, [allEntries]);

  const handlePickSymbol = useCallback(
    (word: string, emoji: string) => {
      if (!CORE_WORD_SET.has(word) && !isPunctuationWord(word)) {
        setRecents((prev) => [word, ...prev.filter((w) => w !== word)].slice(0, 8));
      }
      onSelectSymbol({ word, emoji });
    },
    [onSelectSymbol],
  );

  const toggleFavorite = (word: string) => {
    setFavorites((prev) =>
      prev.includes(word) ? prev.filter((w) => w !== word) : [word, ...prev].slice(0, 12),
    );
  };

  const normalizedQuery = stripNiqqud(searchQuery.trim()).toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const visibleEntries = useMemo<BoardEntry[]>(() => {
    if (isSearching) {
      return allEntries.filter(
        (entry) =>
          stripNiqqud(entry.word).toLowerCase().includes(normalizedQuery) ||
          stripNiqqud(entry.displayWord).toLowerCase().includes(normalizedQuery) ||
          stripNiqqud(entry.familyLabel).toLowerCase().includes(normalizedQuery),
      );
    }

    if (activeFamilyId === 'custom') {
      return allEntries.filter((e) => Boolean(e.customId));
    }

    const builtIn = SYMBOL_FAMILIES.find((f) => f.id === activeFamilyId) || SYMBOL_FAMILIES[0];
    const baseEntries: BoardEntry[] = builtIn.symbols.map((sym) => ({
      key: `${builtIn.id}:${sym.word}`,
      word: sym.word,
      displayWord:
        getPunctuationDisplayLabel(sym.word, useNiqqud) ??
        getDisplayWord(sym.word, useNiqqud),
      emoji: sym.emoji,
      iconId: sym.iconId,
      cardClass: sym.cardClass || builtIn.cardClass,
      iconTintClass: sym.iconTintClass || builtIn.iconTintClass,
      familyLabel: builtIn.label,
    }));

    const attachedCustom = allEntries.filter(
      (e) => e.customId && customSymbols.find((c) => c.id === e.customId)?.familyId === activeFamilyId,
    );

    return [...baseEntries, ...attachedCustom];
  }, [activeFamilyId, allEntries, customSymbols, isSearching, normalizedQuery, useNiqqud]);

  const activeFamily = SYMBOL_FAMILIES.find((f) => f.id === activeFamilyId) || SYMBOL_FAMILIES[0];
  const activeLabel =
    activeFamilyId === 'custom'
      ? useNiqqud
        ? 'סְמָלִים אִישִׁיִּים'
        : 'סמלים אישיים'
      : getFamilyLabel(activeFamily.id, activeFamily.label, useNiqqud);
  const activeRoleNote =
    activeFamilyId === 'custom'
      ? useNiqqud
        ? 'שֶׁל בֵּית הַסֵּפֶר'
        : 'מותאם לדומיין שלך'
      : getFamilyRoleNote(activeFamily.id, activeFamily.roleNote, useNiqqud);

  const favoriteEntries = favorites
    .filter((w) => !CORE_WORD_SET.has(w))
    .map((w) => entryByWord.get(w))
    .filter(Boolean) as BoardEntry[];
  // CHG-008: Deduplicate recents against both favorites and quick core words
  const recentEntries = recents
    .filter((w) => !favorites.includes(w) && !CORE_WORD_SET.has(w))
    .map((w) => entryByWord.get(w))
    .filter(Boolean) as BoardEntry[];

  const hasCustomTab = customSymbols.length > 0 || isStaff;
  const maskedSet = useMemo(() => new Set(settings.maskedWords), [settings.maskedWords]);

  const gridItemById = useMemo(() => {
    const map = new Map<string, BoardEntry>();
    for (const entry of visibleEntries) {
      map.set(entry.key, entry);
    }
    for (const quick of CORE_QUICK_WORDS) {
      map.set(`quick:${quick.word}`, {
        key: `quick:${quick.word}`,
        word: quick.word,
        displayWord: getDisplayWord(quick.word, useNiqqud),
        emoji: quick.emoji,
        iconId: quick.iconId,
        cardClass: '',
        iconTintClass: '',
        familyLabel: 'ליבה',
      });
    }
    for (const punct of QUICK_PUNCTUATION_ITEMS) {
      map.set(`quick-punct:${punct.word}`, {
        key: `quick-punct:${punct.word}`,
        word: punct.word,
        displayWord: useNiqqud ? punct.niqqudLabel : punct.label,
        emoji: punct.emoji,
        iconId: punct.iconId,
        cardClass: '',
        iconTintClass: '',
        familyLabel: 'פיסוק',
      });
    }
    return map;
  }, [useNiqqud, visibleEntries]);

  const inputController = useAccessibilityInputController({
    disabled: disabled && !maskEditMode,
    holdDwellEnabled: maskEditMode ? false : settings.holdDwellEnabled,
    holdMs: settings.holdMs,
    releaseToCommit: maskEditMode ? false : settings.releaseToCommit,
    debounceMs: maskEditMode ? 120 : settings.debounceMs,
    targetWindow: portalWindow,
    onActivate: (itemId) => {
      const entry = gridItemById.get(itemId);
      if (!entry) return;
      if (maskEditMode && !itemId.startsWith('quick:') && !itemId.startsWith('quick-punct:')) {
        toggleMaskedWord(entry.word);
        return;
      }
      handlePickSymbol(entry.word, entry.emoji);
    },
    onPreview: (itemId) => {
      const entry = gridItemById.get(itemId);
      if (entry) onPreviewSpeak?.(entry.word);
    },
    onRepeatAudio: (itemId) => {
      const entry = gridItemById.get(itemId);
      if (entry) onPreviewSpeak?.(entry.word);
    },
  });

  const getColumnCount = useCallback(() => {
    const el = gridRef.current;
    const ownerWin = portalWindow ?? (typeof window !== 'undefined' ? window : null);
    if (!el || !ownerWin) return 4;
    const cols = ownerWin.getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length;
    return Math.max(1, cols || 4);
  }, [portalWindow]);

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const nextIdx = computeNextGridIndex({
        currentIndex,
        totalItems: visibleEntries.length,
        columns: getColumnCount(),
        key: e.key,
        isBlocked: maskEditMode
          ? undefined
          : (idx) => {
              const target = visibleEntries[idx];
              return target ? maskedSet.has(target.word) : false;
            },
      });
      if (nextIdx !== null) {
        cardRefs.current[nextIdx]?.focus();
      }
    } else if (e.key === 'Escape' && maskEditMode) {
      setMaskEditMode(false);
    }
  };

  return (
    <section
      className={`bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col flex-1 h-full min-h-0 ${
        isEssential
          ? 'rounded-xl p-2 gap-1.5'
          : 'rounded-2xl p-3.5 sm:p-4 lg:p-5 gap-3'
      }`}
      aria-label="לוח סמלים"
    >
      {/* Compact Header with Mode-Aware Teacher Controls (CHG-017) */}
      <div className={`flex items-center justify-between gap-2 shrink-0 ${isEssential ? 'flex-nowrap' : 'flex-wrap'}`}>
        <div className={`flex items-center gap-1.5 min-w-0 ${isEssential && showInlineSearch ? 'hidden' : ''}`}>
          <h2 className={`${isEssential ? 'text-[13px]' : 'text-sm sm:text-base'} font-bold text-slate-900 leading-snug whitespace-nowrap truncate`}>
            {isEssential
              ? activeLabel
              : useNiqqud
                ? 'סִפְרִיַּת הַסְּמָלִים'
                : 'ספריית סמלים'}
          </h2>
          {onOpenHelp && !isEssential && (
            <InfoHelpButton
              topicId="symbol-board"
              onOpenHelp={onOpenHelp}
              label="הסבר על לוח הסמלים"
            />
          )}
          {!isEssential && (
            <span className="text-xs text-slate-500 hidden sm:inline truncate">
              · {activeLabel} · {activeRoleNote}
            </span>
          )}
        </div>

        <div className={`flex items-center gap-1.5 ${isEssential && showInlineSearch ? 'flex-1 min-w-0' : 'shrink-0'}`}>
          {showInlineSearch ? (
            <div className={`relative ${isEssential ? 'flex-1 min-w-0' : 'w-44 sm:w-52'}`}>
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && isEssential && !searchQuery) {
                    setSearchExpanded(false);
                  }
                }}
                placeholder={useNiqqud ? 'חִפּוּשׂ סֵמֶל...' : 'חיפוש מהיר בסמלים...'}
                aria-label="חיפוש סמל"
                className="w-full pr-8 pl-7 py-1.5 min-h-[38px] text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
              />
              {(searchQuery || (isEssential && searchExpanded)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery) {
                      setSearchQuery('');
                    } else {
                      setSearchExpanded(false);
                    }
                  }}
                  aria-label={searchQuery ? 'נקה חיפוש' : 'סגור חיפוש'}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 absolute left-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearchExpanded(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 0);
              }}
              aria-label="פתח חיפוש סמלים"
              title="חיפוש סמל"
              className="adaptive-tap-target inline-flex items-center justify-center w-10 h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 cursor-pointer shrink-0 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {boardMode === 'messenger' ? (
            <TeacherPinMenu
              symbolSize={settings.symbolSize}
              maskEditMode={maskEditMode}
              maskedCount={maskedSet.size}
              isStaff={isStaff}
              useNiqqud={useNiqqud}
              onChangeSize={(size) => updateSettings({ symbolSize: size })}
              onToggleMaskEdit={() => setMaskEditMode((prev) => !prev)}
              onOpenTemplates={onOpenTemplates}
              onOpenAddCustom={onOpenAddCustom}
            />
          ) : (
            <div ref={boardConfigRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={boardConfigOpen}
                onClick={() => setBoardConfigOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  boardConfigOpen || maskEditMode
                    ? 'bg-blue-50 border-blue-300 text-blue-800 shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#2571AD] shrink-0" />
                <span>
                  {useNiqqud ? 'הַתְאָמַת לוּחַ' : 'התאמת לוח'}
                  {maskedSet.size > 0 ? ` (${maskedSet.size})` : ''}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    boardConfigOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {boardConfigOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setBoardConfigOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px]"
                  />
                  <div
                    role="dialog"
                    aria-label="התאמת לוח הסמלים"
                    className="absolute left-0 mt-2 w-72 max-w-[92vw] rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl p-3.5 space-y-3 z-50 text-right"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900">
                        {useNiqqud ? 'הַתְאָמַת לוּחַ הַסְּמָלִים' : 'התאמת לוח הסמלים'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBoardConfigOpen(false)}
                        aria-label="סגור"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Size selector */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {useNiqqud ? 'גֹּדֶל כַּפְתּוֹרֵי הַסְּמָלִים' : 'גודל כפתורי סמלים'}
                      </span>
                      <div
                        className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/70"
                        role="group"
                        aria-label="גודל כפתורי סמלים"
                      >
                        {(
                          [
                            { id: 'sm', label: 'קטן' },
                            { id: 'md', label: 'רגיל' },
                            { id: 'lg', label: 'גדול' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ symbolSize: opt.id })}
                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              settings.symbolSize === opt.id
                                ? 'bg-white text-blue-700 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Spatial masking + lesson templates + custom symbol */}
                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setMaskEditMode((prev) => !prev);
                          setBoardConfigOpen(false);
                        }}
                        aria-pressed={maskEditMode}
                        className={`w-full inline-flex items-center justify-between gap-2 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                          maskEditMode
                            ? 'bg-amber-100 border-amber-400 text-amber-950'
                            : maskedSet.size > 0
                              ? 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          {maskEditMode ? (
                            <Eye className="w-4 h-4 shrink-0" />
                          ) : (
                            <EyeOff className="w-4 h-4 shrink-0" />
                          )}
                          <span>
                            {maskEditMode
                              ? 'סיום מצב מיסוך מרחבי'
                              : maskedSet.size > 0
                                ? `מיסוך מרחבי (${maskedSet.size} מוסתרים)`
                                : 'מיסוך מרחבי קבוע'}
                          </span>
                        </span>
                      </button>

                      {onOpenTemplates && (
                        <button
                          type="button"
                          onClick={() => {
                            setBoardConfigOpen(false);
                            onOpenTemplates();
                          }}
                          className="w-full inline-flex items-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-[#C5E4D3] bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <BookTemplate className="w-4 h-4 text-[#2B8255] shrink-0" />
                          <span>{useNiqqud ? 'תַּבְנִיּוֹת וְתַסְרִיטִים לְשִׁעוּר' : 'תבניות לשיעור ותסריטים'}</span>
                        </button>
                      )}

                      {isStaff && onOpenAddCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            setBoardConfigOpen(false);
                            onOpenAddCustom();
                          }}
                          className="w-full inline-flex items-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD2F2] bg-[#F5F1FC] hover:bg-[#ebe3f9] text-[#3B266B] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <Plus className="w-4 h-4 text-[#6847B0] shrink-0" />
                          <span>הוסף סמל אישי</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {maskEditMode && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 shrink-0">
          <span>
            <strong>מצב מיסוך מרחבי:</strong> לחצו על כל סמל להסתרה/הצגה. מיקום שאר הסמלים יישאר קבוע לחלוטין.
          </span>
          <div className="flex items-center gap-2">
            {maskedSet.size > 0 && (
              <button
                type="button"
                onClick={clearMaskedWords}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-semibold hover:bg-amber-100 cursor-pointer"
              >
                הצג הכול
              </button>
            )}
            <button
              type="button"
              onClick={() => setMaskEditMode(false)}
              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer"
            >
              סיום
            </button>
          </div>
        </div>
      )}

      {/* Single unified horizontally-scrollable strip: Core quick words + deduplicated Favorites & Recents */}
      <div
        className={`flex items-center border-b border-slate-100 overflow-x-auto workspace-scroll shrink-0 ${
          isEssential ? 'gap-1 pb-1.5' : 'gap-1.5 pb-2.5'
        }`}
        aria-label="מילות ליבה, מועדפים ואחרונים"
      >
        {!isEssential && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 ml-0.5 shrink-0 whitespace-nowrap">
            <span>{useNiqqud ? 'מִלּוֹת לִבָּה:' : 'ליבה:'}</span>
            {onOpenHelp && (
              <InfoHelpButton
                topicId="core-words"
                onOpenHelp={onOpenHelp}
                label="הסבר על מילות הליבה"
              />
            )}
          </span>
        )}

        {CORE_QUICK_WORDS.map((item) => {
          const style = resolveChipStyle(item.word);
          const displayWord = getDisplayWord(item.word, useNiqqud);
          const quickId = `quick:${item.word}`;
          const handlers = inputController.getPointerHandlers(quickId);
          const isHolding = inputController.holdingId === quickId;
          const isPreview = inputController.previewId === quickId;
          return (
            <button
              key={item.word}
              type="button"
              disabled={disabled}
              onPointerDown={handlers.onPointerDown}
              onPointerEnter={handlers.onPointerEnter}
              onPointerLeave={handlers.onPointerLeave}
              onPointerUp={handlers.onPointerUp}
              onPointerCancel={handlers.onPointerCancel}
              onClick={handlers.onClick}
              onKeyDown={handlers.onKeyDown}
              className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 min-w-[54px] min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-bold transition-transform active:scale-95 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${style.chipClass} ${
                isPreview ? 'ring-2 ring-blue-600' : ''
              }`}
            >
              {isHolding && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 bg-blue-500/20 pointer-events-none"
                  style={{ width: `${Math.round(inputController.holdProgress * 100)}%` }}
                />
              )}
              <span className={style.iconTintClass} aria-hidden="true">
                <AacPictogram iconId={item.iconId} className="w-4 h-4" />
              </span>
              <span>{displayWord}</span>
            </button>
          );
        })}

        <span className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" aria-hidden="true" />
        {!isEssential && (
          <span className="text-[11px] font-semibold text-slate-500 ml-0.5 shrink-0 whitespace-nowrap">
            {useNiqqud ? 'פִּסּוּק:' : 'פיסוק:'}
          </span>
        )}

        {QUICK_PUNCTUATION_ITEMS.map((item) => {
          const style = resolveChipStyle(item.word);
          const punctLabel = useNiqqud ? item.niqqudLabel : item.label;
          const quickId = `quick-punct:${item.word}`;
          const handlers = inputController.getPointerHandlers(quickId);
          const isHolding = inputController.holdingId === quickId;
          const isPreview = inputController.previewId === quickId;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              title={punctLabel}
              aria-label={punctLabel}
              onPointerDown={handlers.onPointerDown}
              onPointerEnter={handlers.onPointerEnter}
              onPointerLeave={handlers.onPointerLeave}
              onPointerUp={handlers.onPointerUp}
              onPointerCancel={handlers.onPointerCancel}
              onClick={handlers.onClick}
              onKeyDown={handlers.onKeyDown}
              className={`relative overflow-hidden inline-flex items-center justify-center min-w-[42px] min-h-[40px] px-2 py-1.5 rounded-xl border text-sm font-bold transition-transform active:scale-95 cursor-pointer disabled:opacity-50 shrink-0 ${style.chipClass} ${
                isPreview ? 'ring-2 ring-blue-600' : ''
              }`}
            >
              {isHolding && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 bg-blue-500/20 pointer-events-none"
                  style={{ width: `${Math.round(inputController.holdProgress * 100)}%` }}
                />
              )}
              <span className={style.iconTintClass} aria-hidden="true">
                <AacPictogram iconId={item.iconId} className="w-5 h-5" />
              </span>
            </button>
          );
        })}

        {(favoriteEntries.length > 0 || recentEntries.length > 0) && (
          <>
            <span className="w-px h-6 bg-slate-200 mx-1 shrink-0" aria-hidden="true" />
            {favoriteEntries.map((entry) => (
              <button
                key={`fav:${entry.key}`}
                type="button"
                disabled={disabled}
                onClick={() => handlePickSymbol(entry.word, entry.emoji)}
                title={useNiqqud ? 'מוּעֳדָף' : 'מועדף'}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1 rounded-xl border border-amber-200 bg-amber-50/90 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors shrink-0 whitespace-nowrap"
              >
                <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" aria-hidden="true" />
                {entry.iconId ? (
                  <AacPictogram iconId={entry.iconId} className="w-3.5 h-3.5" />
                ) : (
                  <span aria-hidden="true">{entry.emoji}</span>
                )}
                <span>{entry.displayWord}</span>
              </button>
            ))}

            {recentEntries.slice(0, 5).map((entry) => (
              <button
                key={`rec:${entry.key}`}
                type="button"
                disabled={disabled}
                onClick={() => handlePickSymbol(entry.word, entry.emoji)}
                title={useNiqqud ? 'אַחֲרוֹן' : 'אחרון'}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer disabled:opacity-50 transition-colors shrink-0 whitespace-nowrap"
              >
                <Clock className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                {entry.iconId ? (
                  <AacPictogram iconId={entry.iconId} className="w-3.5 h-3.5" />
                ) : (
                  <span aria-hidden="true">{entry.emoji}</span>
                )}
                <span>{entry.displayWord}</span>
              </button>
            ))}
          </>
        )}
      </div>

      {/* Main Split: Fixed Vertical Category Column on tablet/desktop; single-row horizontal strip on essential/compact screens */}
      <div
        className={`flex flex-1 min-h-0 ${
          isEssential ? 'flex-col gap-1.5' : 'flex-col md:flex-row gap-3'
        }`}
      >
        {!isSearching && (
          <nav
            role="tablist"
            aria-orientation={isEssential ? 'horizontal' : 'vertical'}
            aria-label="משפחות סמלים"
            className={
              isEssential
                ? 'flex flex-nowrap overflow-x-auto gap-1.5 pb-1 shrink-0 workspace-scroll'
                : 'grid grid-cols-3 sm:grid-cols-5 md:flex md:flex-col gap-1.5 w-full md:w-[148px] xl:w-[162px] shrink-0 md:pl-2.5 md:border-l md:border-slate-100 overflow-y-auto workspace-scroll'
            }
          >
            {SYMBOL_FAMILIES.map((family) => {
              const selected = family.id === activeFamilyId;
              const label = getFamilyLabel(family.id, family.label, useNiqqud);
              return (
                <button
                  key={family.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveFamilyId(family.id);
                    onSelectFamily?.(family.label);
                  }}
                  className={`rounded-xl border font-bold flex items-center transition-colors cursor-pointer whitespace-nowrap ${
                    isEssential
                      ? 'adaptive-tap-target shrink-0 min-h-[38px] px-2.5 py-1.5 gap-1.5 text-[12px]'
                      : 'w-full min-h-[42px] px-2.5 py-2 gap-2 text-xs sm:text-[13px]'
                  } ${
                    selected
                      ? family.tabActiveClass
                      : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-slate-100 hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`${isEssential ? 'w-6 h-6' : 'w-7 h-7'} rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      selected
                        ? 'bg-white/20 text-white'
                        : `bg-white ${family.iconTintClass}`
                    }`}
                    aria-hidden="true"
                  >
                    <FamilyIcon iconKey={family.iconKey} />
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}

            {hasCustomTab && (
              <button
                type="button"
                role="tab"
                aria-selected={activeFamilyId === 'custom'}
                onClick={() => {
                  setActiveFamilyId('custom');
                  onSelectFamily?.('סמלים אישיים');
                }}
                className={`rounded-xl border font-bold flex items-center transition-colors cursor-pointer whitespace-nowrap ${
                  isEssential
                    ? 'adaptive-tap-target shrink-0 min-h-[38px] px-2.5 py-1.5 gap-1.5 text-[12px]'
                    : 'w-full min-h-[42px] px-2.5 py-2 gap-2 text-xs sm:text-[13px]'
                } ${
                  activeFamilyId === 'custom'
                    ? CUSTOM_FAMILY_STYLE.tabActiveClass
                    : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <span
                  className={`${isEssential ? 'w-6 h-6' : 'w-7 h-7'} rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    activeFamilyId === 'custom'
                      ? 'bg-white/20 text-white'
                      : `bg-white ${CUSTOM_FAMILY_STYLE.iconTintClass}`
                  }`}
                  aria-hidden="true"
                >
                  <FamilyIcon iconKey="custom" />
                </span>
                <span className="truncate">
                  {useNiqqud ? 'אִישִׁיִּים' : 'אישיים'}
                  {customSymbols.length > 0 ? ` (${customSymbols.length})` : ''}
                </span>
              </button>
            )}
          </nav>
        )}

        {/* Dynamic Full-Height Symbol Grid (CHG-009 & CHG-010) */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto workspace-scroll">
          {visibleEntries.length === 0 ? (
            <div className="flex-1 min-h-[160px] flex items-center justify-center text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-2xl p-6">
              {isSearching
                ? 'לא נמצאו סמלים התואמים לחיפוש.'
                : 'עדיין לא נוספו סמלים אישיים בדומיין זה.'}
            </div>
          ) : (
            <div
              ref={gridRef}
              className={`grid flex-1 ${isEssential ? 'content-start pb-2' : 'h-full min-h-[240px]'} ${sizeCfg.grid}`}
            >
              {visibleEntries.map((entry, idx) => {
                const isFav = favorites.includes(entry.word);
                const isMasked = maskedSet.has(entry.word);

                // Stationary spatial masking: keep exact DOM slot empty so neighbors never shift
                if (isMasked && !maskEditMode) {
                  return (
                    <div
                      key={entry.key}
                      aria-hidden="true"
                      className={`w-full h-full border border-dashed border-slate-200/70 bg-slate-50/40 pointer-events-none select-none ${sizeCfg.card}`}
                    />
                  );
                }

                const handlers = inputController.getPointerHandlers(entry.key);
                const isHolding = inputController.holdingId === entry.key;
                const isPreview = inputController.previewId === entry.key;

                return (
                  <div key={entry.key} className="relative group h-full">
                    <button
                      ref={(el) => {
                        cardRefs.current[idx] = el;
                      }}
                      type="button"
                      disabled={disabled && !maskEditMode}
                      onPointerDown={handlers.onPointerDown}
                      onPointerEnter={handlers.onPointerEnter}
                      onPointerLeave={handlers.onPointerLeave}
                      onPointerUp={handlers.onPointerUp}
                      onPointerCancel={handlers.onPointerCancel}
                      onClick={handlers.onClick}
                      onKeyDown={(e) => {
                        handlers.onKeyDown(e);
                        handleGridKeyDown(e, idx);
                      }}
                      className={`symbol-card relative overflow-hidden w-full h-full flex flex-col items-center justify-center border-2 cursor-pointer disabled:opacity-50 transition-transform active:scale-[0.98] ${sizeCfg.card} ${entry.cardClass} ${
                        isMasked && maskEditMode
                          ? 'opacity-40 border-dashed border-amber-400 grayscale'
                          : ''
                      } ${isPreview ? 'ring-2 ring-blue-600 shadow-md' : ''}`}
                    >
                      {isHolding && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 bg-blue-500/20 pointer-events-none transition-none"
                          style={{ height: `${Math.round(inputController.holdProgress * 100)}%` }}
                        />
                      )}
                      <span
                        className={`${sizeCfg.iconWrap} bg-white/90 flex items-center justify-center shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${entry.iconTintClass}`}
                        aria-hidden="true"
                      >
                        {entry.iconId ? (
                          <AacPictogram iconId={entry.iconId} className={sizeCfg.iconSvg} />
                        ) : (
                          <span className={sizeCfg.emoji}>{entry.emoji}</span>
                        )}
                      </span>
                      <span className={`${sizeCfg.word} font-bold text-center leading-tight`}>
                        {entry.displayWord}
                      </span>
                      {maskEditMode && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/90 border border-slate-300 text-slate-700">
                          {isMasked ? 'מוסתר' : 'גלוי'}
                        </span>
                      )}
                    </button>

                    {/* Star favorite pin (avoid clutter & accidental taps on touch/essential unless already pinned) */}
                    {!maskEditMode && (!isTouch || !isEssential || isFav) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(entry.word);
                        }}
                        aria-label={isFav ? `הסר ${entry.word} ממועדפים` : `הוסף ${entry.word} למועדפים`}
                        title={isFav ? 'הסר ממועדפים' : 'הוסף למועדפים'}
                        className={`absolute top-1 left-1 w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-opacity ${
                          isFav
                            ? 'opacity-100 bg-white/90 text-amber-500 shadow-xs'
                            : 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-white/85 text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                      </button>
                    )}

                    {/* Delete custom symbol (staff only) */}
                    {!maskEditMode && isStaff && entry.customId && onDeleteCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustom(entry.customId!);
                        }}
                        aria-label={`מחק סמל אישי ${entry.word}`}
                        title="מחק סמל אישי"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-white/90 text-rose-500 hover:bg-rose-50 hover:text-rose-700 flex items-center justify-center cursor-pointer opacity-80 hover:opacity-100 shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
