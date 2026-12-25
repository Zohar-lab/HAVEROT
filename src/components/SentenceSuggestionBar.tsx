import { RotateCcw, Sparkles } from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import { getDisplayWord } from '../data/symbolNiqqud';
import type { SentenceSuggestion } from '../lib/sentenceCompleter';
import { AacPictogram } from './AacPictogram';
import { InfoHelpButton } from './InfoHelpButton';

interface SentenceSuggestionBarProps {
  suggestions: SentenceSuggestion[];
  useNiqqud: boolean;
  disabled?: boolean;
  isPrefixMode?: boolean;
  canResetHabits?: boolean;
  onSelect: (suggestion: SentenceSuggestion) => void;
  onResetHabits?: () => void;
  onOpenHelp?: (topicId: HelpTopicId) => void;
}

export function SentenceSuggestionBar({
  suggestions,
  useNiqqud,
  disabled = false,
  isPrefixMode = false,
  canResetHabits = false,
  onSelect,
  onResetHabits,
  onOpenHelp,
}: SentenceSuggestionBarProps) {
  if (suggestions.length === 0) return null;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-[#FAFBFD] border border-slate-200/80 px-2.5 py-2 space-y-1.5"
      aria-label={useNiqqud ? 'הַצָּעוֹת לְהַשְׁלָמַת הַמִּשְׁפָּט' : 'הצעות להשלמת המשפט'}
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <Sparkles className="w-3.5 h-3.5 text-[#2571AD] shrink-0" />
          <span>
            {isPrefixMode
              ? useNiqqud
                ? 'הַשְׁלָמַת מִלָּה'
                : 'השלמת מילה מהירה'
              : useNiqqud
                ? 'אוּלַי תִּרְצֶה לְהוֹסִיף:'
                : 'הצעות חכמות להמשך המשפט'}
          </span>
          {onOpenHelp && (
            <InfoHelpButton
              topicId="sentence-completer"
              onOpenHelp={onOpenHelp}
              label="הסבר על השלמת משפטים חכמה"
            />
          )}
        </div>

        {canResetHabits && onResetHabits && (
          <button
            type="button"
            onClick={onResetHabits}
            title={useNiqqud ? 'אִפּוּס לְמִידָה מְקוֹמִית' : 'אפס למידת הרגלים מקומית'}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">{useNiqqud ? 'אִפּוּס' : 'אפס למידה'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {suggestions.map((sug) => (
          <button
            key={`${sug.mode}-${sug.word}`}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(sug)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-[13px] font-semibold leading-normal transition-all cursor-pointer active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed hover:shadow-xs ${sug.chipClass}`}
          >
            <span className={sug.iconTintClass}>
              <AacPictogram iconId={sug.iconId} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <span>{getDisplayWord(sug.word, useNiqqud)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
