import { RotateCcw, Sparkles } from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import { getPunctuationDisplayLabel } from '../data/punctuation';
import { getDisplayWord } from '../data/symbolNiqqud';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import type { SentenceSuggestion } from '../lib/sentenceCompleter';
import { AacPictogram } from './AacPictogram';
import { InfoHelpButton } from './InfoHelpButton';

interface SentenceSuggestionBarProps {
  suggestions: SentenceSuggestion[];
  useNiqqud: boolean;
  disabled?: boolean;
  isPrefixMode?: boolean;
  canResetHabits?: boolean;
  speakOnFocus?: boolean;
  onSelect: (suggestion: SentenceSuggestion) => void;
  onPreviewSpeak?: (text: string) => void;
  onResetHabits?: () => void;
  onOpenHelp?: (topicId: HelpTopicId) => void;
}

export function SentenceSuggestionBar({
  suggestions,
  useNiqqud,
  disabled = false,
  isPrefixMode = false,
  canResetHabits = false,
  speakOnFocus = false,
  onSelect,
  onPreviewSpeak,
  onResetHabits,
  onOpenHelp,
}: SentenceSuggestionBarProps) {
  const { isEssential, isTouch } = useDeviceProfile();

  if (suggestions.length === 0) return null;

  const visibleSuggestions = isEssential ? suggestions.slice(0, 4) : suggestions;

  return (
    <div
      dir="rtl"
      className={`rounded-xl bg-[#FAFBFD] border border-slate-200/80 ${
        isEssential ? 'px-2 py-1 space-y-1' : 'px-2.5 py-2 space-y-1.5'
      }`}
      aria-label={useNiqqud ? 'הַצָּעוֹת לְהַשְׁלָמַת הַמִּשְׁפָּט' : 'הצעות להשלמת המשפט'}
    >
      {!isEssential && (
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
      )}

      <div
        className={
          isEssential
            ? 'flex flex-nowrap items-center gap-1.5 overflow-x-auto workspace-scroll'
            : 'flex flex-wrap items-center gap-1.5'
        }
      >
        {visibleSuggestions.map((sug, index) => {
          const punctLabel = getPunctuationDisplayLabel(sug.word, useNiqqud);
          const label =
            punctLabel ||
            (useNiqqud ? sug.displayNiqqud || getDisplayWord(sug.word, true) : sug.word);
          const showPrefixHighlight =
            !useNiqqud &&
            sug.mode === 'complete' &&
            Boolean(sug.matchedPrefix) &&
            label.startsWith(sug.matchedPrefix!);

          return (
            <button
              key={`${sug.mode}-${sug.word}`}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(sug)}
              onMouseEnter={() => {
                if (speakOnFocus && !disabled) onPreviewSpeak?.(sug.word);
              }}
              onFocus={() => {
                if (speakOnFocus && !disabled) onPreviewSpeak?.(sug.word);
              }}
              title={
                !isTouch && sug.mode === 'complete' && index === 0
                  ? `${label} (לחיצה או Tab להשלמה)`
                  : label
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold leading-normal transition-all cursor-pointer active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed hover:shadow-xs shrink-0 whitespace-nowrap ${
                isEssential
                  ? 'min-h-[38px] px-2 py-1 text-xs'
                  : 'min-h-[40px] px-2.5 py-1.5 text-xs sm:text-[13px]'
              } ${sug.chipClass}`}
            >
              <span className={sug.iconTintClass}>
                <AacPictogram iconId={sug.iconId} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <span>
                {showPrefixHighlight ? (
                  <>
                    <span className="underline decoration-current/45 underline-offset-2">
                      {label.slice(0, sug.matchedPrefix!.length)}
                    </span>
                    <span>{label.slice(sug.matchedPrefix!.length)}</span>
                  </>
                ) : (
                  label
                )}
              </span>
              {!isTouch && !isEssential && isPrefixMode && sug.mode === 'complete' && index === 0 && (
                <kbd
                  dir="ltr"
                  className="hidden sm:inline-block text-[10px] font-mono font-medium px-1 py-0.5 rounded bg-white/75 border border-current/20 opacity-70 leading-none"
                >
                  Tab
                </kbd>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
