import { useState } from 'react';
import {
  Heart,
  HelpCircle,
  Link2,
  School,
  Smile,
  Users,
  Utensils,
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
} from '../data/symbolNiqqud';
import type { SymbolToken } from '../types';
import { AacPictogram } from './AacPictogram';
import { InfoHelpButton } from './InfoHelpButton';

interface SymbolBoardProps {
  onSelectSymbol: (token: SymbolToken) => void;
  onSelectFamily?: (label: string) => void;
  onOpenHelp?: (topicId: HelpTopicId) => void;
  useNiqqud?: boolean;
  disabled?: boolean;
}

function FamilyIcon({ iconKey }: { iconKey: SymbolFamily['iconKey'] }) {
  switch (iconKey) {
    case 'smile':
      return <Smile className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'heart':
      return <Heart className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'zap':
      return <Zap className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'school':
      return <School className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'help':
      return <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'link':
      return <Link2 className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'utensils':
      return <Utensils className="w-[18px] h-[18px]" strokeWidth={1.9} />;
    case 'users':
      return <Users className="w-[18px] h-[18px]" strokeWidth={1.9} />;
  }
}

export function SymbolBoard({
  onSelectSymbol,
  onSelectFamily,
  onOpenHelp,
  useNiqqud = false,
  disabled = false,
}: SymbolBoardProps) {
  const [activeFamilyId, setActiveFamilyId] = useState<string>(SYMBOL_FAMILIES[0].id);

  const activeFamily =
    SYMBOL_FAMILIES.find((f) => f.id === activeFamilyId) || SYMBOL_FAMILIES[0];

  const activeLabel = getFamilyLabel(activeFamily.id, activeFamily.label, useNiqqud);
  const activeRoleNote = getFamilyRoleNote(activeFamily.id, activeFamily.roleNote, useNiqqud);

  return (
    <section
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-5"
      aria-label="לוח סמלים"
    >
      {/* Clean Header */}
      <div className="flex items-start justify-between gap-3">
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
            <span>
              {useNiqqud
                ? 'בָּחֲרוּ תְּמוּנָה לְפִי צֶבַע'
                : 'מפתח צבעים מאוזן לפי קטגוריית שפה'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{activeRoleNote}</span>
          </p>
        </div>
      </div>

      {/* Anchor Row: High-Frequency Hebrew Core Vocabulary */}
      <div className="space-y-2 pb-4 border-b border-slate-100">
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
        <div className="flex flex-wrap gap-2">
          {CORE_QUICK_WORDS.map((item) => {
            const style = resolveChipStyle(item.word);
            return (
              <button
                key={`core-${item.word}`}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSymbol({ word: item.word, emoji: item.emoji })}
                className={`symbol-card inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl border ${style.chipClass} text-sm font-semibold leading-normal disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`}
              >
                <span className={style.iconTintClass}>
                  <AacPictogram iconId={item.iconId} className="w-[18px] h-[18px]" />
                </span>
                <span>{getDisplayWord(item.word, useNiqqud)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 8 Family Category Tabs — calm modern pills with muted color indicators */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <span>{useNiqqud ? 'קְבוּצוֹת צִבְעוֹנִיּוֹת' : 'קטגוריות לפי צבע (Fitzgerald Key)'}</span>
          {onOpenHelp && (
            <InfoHelpButton
              topicId="family-colors"
              onOpenHelp={onOpenHelp}
              label="הסבר על צבעי הקבוצות"
            />
          )}
        </div>
        <div
          className="grid grid-cols-4 md:grid-cols-8 gap-1.5"
          role="tablist"
          aria-label="קבוצות סמלים"
        >
          {SYMBOL_FAMILIES.map((family) => {
            const isSelected = family.id === activeFamily.id;
            const famLabel = getFamilyLabel(family.id, family.label, useNiqqud);
            return (
              <button
                key={family.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveFamilyId(family.id);
                  onSelectFamily?.(family.label);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2 sm:py-2.5 px-1.5 sm:px-2 rounded-xl border transition-all min-h-[64px] sm:min-h-[70px] cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? family.tabActiveClass
                    : 'bg-slate-50/80 hover:bg-slate-100/90 border-slate-200/80 text-slate-700'
                }`}
              >
                <span
                  className={`shrink-0 ${isSelected ? 'text-white' : family.iconTintClass}`}
                  aria-hidden="true"
                >
                  <FamilyIcon iconKey={family.iconKey} />
                </span>
                <span className="text-[11px] font-semibold leading-normal text-center whitespace-nowrap">
                  {famLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Balanced Symbol Pictogram Grid */}
      <div
        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3"
        role="region"
        aria-label={`סמלים בקבוצת ${activeFamily.label}`}
      >
        {activeFamily.symbols.map((sym) => (
          <button
            key={`${activeFamily.id}-${sym.word}`}
            type="button"
            disabled={disabled}
            onClick={() => onSelectSymbol({ word: sym.word, emoji: sym.emoji })}
            className={`symbol-card ${activeFamily.cardClass} border rounded-2xl p-3 sm:p-4 flex flex-col items-center justify-center gap-2.5 sm:gap-3 min-h-[110px] sm:min-h-[122px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600`}
          >
            <span
              className={`w-12 h-12 rounded-2xl bg-white/80 flex items-center justify-center shadow-[0_1px_2px_rgba(15,23,42,0.05)] ${activeFamily.iconTintClass}`}
              aria-hidden="true"
            >
              <AacPictogram iconId={sym.iconId} className="w-8 h-8" />
            </span>
            <span className="text-sm sm:text-base font-semibold tracking-tight leading-normal">
              {getDisplayWord(sym.word, useNiqqud)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
