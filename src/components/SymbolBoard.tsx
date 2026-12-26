import { useEffect, useMemo, useState } from 'react';
import {
  BookTemplate,
  Clock,
  Heart,
  HelpCircle,
  Home,
  Link2,
  Plus,
  School,
  Search,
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
import type { CustomSymbolDoc, SymbolToken } from '../types';
import { AacPictogram } from './AacPictogram';
import { InfoHelpButton } from './InfoHelpButton';

const FAVORITES_STORAGE_KEY = 'kesher_haifa_favorite_symbols_v1';
const RECENTS_STORAGE_KEY = 'kesher_haifa_recent_symbols_v1';

interface SymbolBoardProps {
  onSelectSymbol: (token: SymbolToken) => void;
  onSelectFamily?: (label: string) => void;
  onOpenHelp?: (topicId: HelpTopicId) => void;
  onOpenTemplates?: () => void;
  onOpenAddCustom?: () => void;
  onDeleteCustom?: (symbolId: string) => void;
  customSymbols?: CustomSymbolDoc[];
  isStaff?: boolean;
  useNiqqud?: boolean;
  disabled?: boolean;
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
  const cls = 'w-5 h-5 sm:w-6 sm:h-6 xl:w-[26px] xl:h-[26px]';
  switch (iconKey) {
    case 'smile':
      return <Smile className={cls} strokeWidth={2} />;
    case 'heart':
      return <Heart className={cls} strokeWidth={2} />;
    case 'zap':
      return <Zap className={cls} strokeWidth={2} />;
    case 'school':
      return <School className={cls} strokeWidth={2} />;
    case 'help':
      return <HelpCircle className={cls} strokeWidth={2} />;
    case 'link':
      return <Link2 className={cls} strokeWidth={2} />;
    case 'utensils':
      return <Utensils className={cls} strokeWidth={2} />;
    case 'users':
      return <Users className={cls} strokeWidth={2} />;
    case 'home':
      return <Home className={cls} strokeWidth={2} />;
    case 'sun':
      return <Sun className={cls} strokeWidth={2} />;
    case 'custom':
      return <Sparkles className={cls} strokeWidth={2} />;
  }
}

const SIZE_CLASSES: Record<
  SymbolSize,
  { grid: string; card: string; iconWrap: string; iconSvg: string; emoji: string; word: string }
> = {
  sm: {
    grid: 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3',
    card: 'min-h-[82px] px-2.5 py-2.5 gap-2 rounded-xl',
    iconWrap: 'w-9 h-9 rounded-lg',
    iconSvg: 'w-6 h-6',
    emoji: 'text-xl',
    word: 'text-xs',
  },
  md: {
    grid: 'grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-3.5 xl:gap-4',
    card: 'min-h-[108px] sm:min-h-[118px] xl:min-h-[126px] px-3 py-3.5 gap-2.5 rounded-2xl',
    iconWrap: 'w-12 h-12 sm:w-14 sm:h-14 rounded-xl',
    iconSvg: 'w-8 h-8 sm:w-9 sm:h-9',
    emoji: 'text-2xl sm:text-3xl',
    word: 'text-sm sm:text-[15px]',
  },
  lg: {
    grid: 'grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4 xl:gap-5',
    card: 'min-h-[140px] sm:min-h-[156px] xl:min-h-[168px] px-3.5 py-4.5 gap-3 rounded-2xl',
    iconWrap: 'w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl',
    iconSvg: 'w-10 h-10 sm:w-11 sm:h-11',
    emoji: 'text-3xl sm:text-4xl',
    word: 'text-base sm:text-lg',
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
  onSelectFamily,
  onOpenHelp,
  onOpenTemplates,
  onOpenAddCustom,
  onDeleteCustom,
  customSymbols = [],
  isStaff = false,
  useNiqqud = false,
  disabled = false,
}: SymbolBoardProps) {
  const { settings, updateSettings } = useAccessibilitySettings();
  const [activeFamilyId, setActiveFamilyId] = useState<string>(SYMBOL_FAMILIES[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => loadWordList(FAVORITES_STORAGE_KEY));
  const [recents, setRecents] = useState<string[]>(() => loadWordList(RECENTS_STORAGE_KEY));

  useEffect(() => {
    saveWordList(FAVORITES_STORAGE_KEY, favorites);
  }, [favorites]);

  useEffect(() => {
    saveWordList(RECENTS_STORAGE_KEY, recents);
  }, [recents]);

  const sizeCfg = SIZE_CLASSES[settings.symbolSize];

  const allEntries = useMemo<BoardEntry[]>(() => {
    const builtIn: BoardEntry[] = [];
    for (const family of SYMBOL_FAMILIES) {
      for (const sym of family.symbols) {
        builtIn.push({
          key: `${family.id}:${sym.word}`,
          word: sym.word,
          displayWord: getDisplayWord(sym.word, useNiqqud),
          emoji: sym.emoji,
          iconId: sym.iconId,
          cardClass: family.cardClass,
          iconTintClass: family.iconTintClass,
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

  const handlePickSymbol = (word: string, emoji: string) => {
    setRecents((prev) => [word, ...prev.filter((w) => w !== word)].slice(0, 8));
    onSelectSymbol({ word, emoji });
  };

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
      displayWord: getDisplayWord(sym.word, useNiqqud),
      emoji: sym.emoji,
      iconId: sym.iconId,
      cardClass: builtIn.cardClass,
      iconTintClass: builtIn.iconTintClass,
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

  const favoriteEntries = favorites.map((w) => entryByWord.get(w)).filter(Boolean) as BoardEntry[];
  const recentEntries = recents
    .filter((w) => !favorites.includes(w))
    .map((w) => entryByWord.get(w))
    .filter(Boolean) as BoardEntry[];

  const hasCustomTab = customSymbols.length > 0 || isStaff;

  return (
    <section
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5 lg:p-6 xl:p-7 space-y-5 lg:space-y-6"
      aria-label="לוח סמלים"
    >
      {/* Header with quick actions */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {useNiqqud ? 'סִפְרִיַּת הַסְּמָלִים' : 'ספריית סמלים'}
            </h2>
            {onOpenHelp && (
              <InfoHelpButton
                topicId="symbol-board"
                onOpenHelp={onOpenHelp}
                label="הסבר על לוח הסמלים"
              />
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-relaxed">
            <span>{activeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{activeRoleNote}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Compact size selector */}
          <div
            className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/70"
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
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  settings.symbolSize === opt.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {onOpenTemplates && (
            <button
              type="button"
              onClick={onOpenTemplates}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#C5E4D3] bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] text-xs font-semibold cursor-pointer transition-colors"
            >
              <BookTemplate className="w-3.5 h-3.5 text-[#2B8255]" />
              <span>{useNiqqud ? 'תַּבְנִיּוֹת' : 'תבניות לשיעור'}</span>
            </button>
          )}

          {isStaff && onOpenAddCustom && (
            <button
              type="button"
              onClick={onOpenAddCustom}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#DDD2F2] bg-[#F5F1FC] hover:bg-[#ebe3f9] text-[#3B266B] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#6847B0]" />
              <span>סמל אישי</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            useNiqqud
              ? 'חִפּוּשׂ מָהִיר בְּכָל הַסְּמָלִים...'
              : 'חיפוש מהיר בכל הסמלים והקטגוריות...'
          }
          aria-label="חיפוש סמל"
          className="w-full pr-9 pl-9 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="נקה חיפוש"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Core quick words + Favorites / Recents row */}
      <div className="space-y-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <span>{useNiqqud ? 'מִלִּים מְהִירוֹת' : 'מילות ליבה מהירות'}</span>
          {onOpenHelp && (
            <InfoHelpButton
              topicId="core-words"
              onOpenHelp={onOpenHelp}
              label="הסבר על מילות הליבה"
            />
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CORE_QUICK_WORDS.map((item) => {
            const style = resolveChipStyle(item.word);
            const displayWord = getDisplayWord(item.word, useNiqqud);
            return (
              <button
                key={item.word}
                type="button"
                disabled={disabled}
                onClick={() => handlePickSymbol(item.word, item.emoji)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${style.chipClass}`}
              >
                <span className={style.iconTintClass} aria-hidden="true">
                  <AacPictogram iconId={item.iconId} className="w-4 h-4" />
                </span>
                <span>{displayWord}</span>
              </button>
            );
          })}
        </div>

        {(favoriteEntries.length > 0 || recentEntries.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {favoriteEntries.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 ml-1">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                {useNiqqud ? 'מוּעֳדָפִים:' : 'מועדפים:'}
              </span>
            )}
            {favoriteEntries.map((entry) => (
              <button
                key={`fav:${entry.key}`}
                type="button"
                disabled={disabled}
                onClick={() => handlePickSymbol(entry.word, entry.emoji)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-200 bg-amber-50/80 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
              >
                {entry.iconId ? (
                  <AacPictogram iconId={entry.iconId} className="w-3.5 h-3.5" />
                ) : (
                  <span aria-hidden="true">{entry.emoji}</span>
                )}
                <span>{entry.displayWord}</span>
              </button>
            ))}

            {recentEntries.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1 ml-1">
                <Clock className="w-3 h-3" />
                {useNiqqud ? 'אַחֲרוֹנִים:' : 'אחרונים:'}
              </span>
            )}
            {recentEntries.slice(0, 5).map((entry) => (
              <button
                key={`rec:${entry.key}`}
                type="button"
                disabled={disabled}
                onClick={() => handlePickSymbol(entry.word, entry.emoji)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer disabled:opacity-50 transition-colors"
              >
                {entry.iconId ? (
                  <AacPictogram iconId={entry.iconId} className="w-3.5 h-3.5" />
                ) : (
                  <span aria-hidden="true">{entry.emoji}</span>
                )}
                <span>{entry.displayWord}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category tabs (hidden only when searching) */}
      {!isSearching && (
        <div
          className="flex flex-wrap gap-2 sm:gap-2.5 lg:gap-3"
          role="tablist"
          aria-label="משפחות סמלים"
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
                className={`inline-flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  selected
                    ? family.tabActiveClass
                    : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <span
                  className={`w-8 h-8 sm:w-9 sm:h-9 xl:w-10 xl:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    selected
                      ? 'bg-white/20 text-white'
                      : `bg-slate-50 ${family.iconTintClass}`
                  }`}
                  aria-hidden="true"
                >
                  <FamilyIcon iconKey={family.iconKey} />
                </span>
                <span>{label}</span>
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
              className={`inline-flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeFamilyId === 'custom'
                  ? CUSTOM_FAMILY_STYLE.tabActiveClass
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <span
                className={`w-8 h-8 sm:w-9 sm:h-9 xl:w-10 xl:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  activeFamilyId === 'custom'
                    ? 'bg-white/20 text-white'
                    : `bg-slate-50 ${CUSTOM_FAMILY_STYLE.iconTintClass}`
                }`}
                aria-hidden="true"
              >
                <FamilyIcon iconKey="custom" />
              </span>
              <span>
                {useNiqqud ? 'סְמָלִים אִישִׁיִּים' : 'סמלים אישיים'}
                {customSymbols.length > 0 ? ` (${customSymbols.length})` : ''}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Symbol Grid */}
      {visibleEntries.length === 0 ? (
        <div className="py-10 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-2xl">
          {isSearching
            ? 'לא נמצאו סמלים התואמים לחיפוש.'
            : 'עדיין לא נוספו סמלים אישיים בדומיין זה.'}
        </div>
      ) : (
        <div className={`grid ${sizeCfg.grid}`}>
          {visibleEntries.map((entry) => {
            const isFav = favorites.includes(entry.word);
            return (
              <div key={entry.key} className="relative group">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handlePickSymbol(entry.word, entry.emoji)}
                  className={`symbol-card w-full flex flex-col items-center justify-center border cursor-pointer disabled:opacity-50 ${sizeCfg.card} ${entry.cardClass}`}
                >
                  <span
                    className={`${sizeCfg.iconWrap} bg-white/80 flex items-center justify-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${entry.iconTintClass}`}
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
                </button>

                {/* Star favorite pin */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(entry.word);
                  }}
                  aria-label={isFav ? `הסר ${entry.word} ממועדפים` : `הוסף ${entry.word} למועדפים`}
                  title={isFav ? 'הסר ממועדפים' : 'הוסף למועדפים'}
                  className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-opacity ${
                    isFav
                      ? 'opacity-100 bg-white/90 text-amber-500 shadow-xs'
                      : 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-white/80 text-slate-400 hover:text-amber-500'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                </button>

                {/* Delete custom symbol (staff only) */}
                {isStaff && entry.customId && onDeleteCustom && (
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
    </section>
  );
}
