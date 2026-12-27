import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowRight,
  BookOpen,
  Delete,
  HeartHandshake,
  LogIn,
  PenLine,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import {
  resolveChipStyle,
  resolveIconId,
  textToTokens,
  WORD_TO_EMOJI,
} from '../data/symbols';
import { getDisplaySentence, getDisplayWord } from '../data/symbolNiqqud';
import {
  resolveUseNiqqud,
  useAccessibilitySettings,
} from '../hooks/useAccessibilitySettings';
import { useHebrewSpeech } from '../hooks/useHebrewSpeech';
import {
  clearLearnedHabits,
  getSentenceSuggestions,
  hasLearnedHabits,
  learnFromSentWords,
  type SentenceSuggestion,
} from '../lib/sentenceCompleter';
import { LIMITS } from '../lib/validation';
import type { CustomSymbolDoc, SymbolToken } from '../types';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { AccessibilityModal } from './AccessibilityModal';
import { HelpGuideModal } from './HelpGuideModal';
import { LessonTemplatesModal } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';

const PRACTICE_HISTORY_KEY = 'kesher_practice_history_v1';
const PRACTICE_HABIT_UID = 'guest_practice';
const MAX_PRACTICE_ENTRIES = 25;

interface PracticeEntry {
  id: string;
  text: string;
  tokens: SymbolToken[];
  createdAt: string;
}

interface PracticeWorkspaceProps {
  mode: 'guest' | 'member';
  defaultNiqqud?: boolean;
  customSymbols?: CustomSymbolDoc[];
  onBack: () => void;
  onSignIn?: () => void;
}

function loadPracticeHistory(): PracticeEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PRACTICE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PracticeEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          Array.isArray(item.tokens) &&
          typeof item.createdAt === 'string',
      )
      .slice(0, MAX_PRACTICE_ENTRIES);
  } catch {
    return [];
  }
}

function savePracticeHistory(entries: PracticeEntry[]) {
  try {
    localStorage.setItem(
      PRACTICE_HISTORY_KEY,
      JSON.stringify(entries.slice(0, MAX_PRACTICE_ENTRIES)),
    );
  } catch {
    // Ignore restricted storage errors
  }
}

export function PracticeWorkspace({
  mode,
  defaultNiqqud = true,
  customSymbols = [],
  onBack,
  onSignIn,
}: PracticeWorkspaceProps) {
  const { settings: a11ySettings } = useAccessibilitySettings();
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, defaultNiqqud);
  const isFocusMode = a11ySettings.focusMode;

  const { speechEnabled, toggleSpeech, speak } = useHebrewSpeech();

  const [entries, setEntries] = useState<PracticeEntry[]>(() => loadPracticeHistory());
  const [composerTokens, setComposerTokens] = useState<SymbolToken[]>([]);
  const [manualText, setManualText] = useState('');
  const [habitVersion, setHabitVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [a11yOpen, setA11yOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    savePracticeHistory(entries);
  }, [entries]);

  const composerWords = useMemo(
    () => composerTokens.map((t) => t.word),
    [composerTokens],
  );
  const isPrefixTyping = !/\s$/.test(manualText) && manualText.trim().length > 0;

  const sentenceSuggestions = useMemo(
    () =>
      getSentenceSuggestions({
        uid: PRACTICE_HABIT_UID,
        composerWords,
        manualText,
        maxResults: 6,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [composerWords, manualText, habitVersion],
  );

  const canResetHabits = useMemo(
    () => hasLearnedHabits(PRACTICE_HABIT_UID),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habitVersion, entries.length],
  );

  const openHelp = (topic?: HelpTopicId) => {
    setHelpTopic(topic ?? null);
    setHelpOpen(true);
  };

  const handleSelectSymbol = useCallback(
    (token: SymbolToken) => {
      setComposerTokens((prev) => {
        if (prev.length >= LIMITS.TOKEN_COUNT_MAX) {
          showToast('ניתן לשלב עד 20 סמלים במשפט אחד');
          return prev;
        }
        return [...prev, token];
      });
      speak(token.word);
    },
    [showToast, speak],
  );

  const handleSpeakDraft = () => {
    const trimmed = manualText.trim();
    const phrase = composerTokens
      .map((t) => t.word)
      .concat(trimmed ? [trimmed] : [])
      .join(' ')
      .trim();
    if (!phrase) {
      showToast(effectiveNiqqud ? 'אֵין מִשְׁפָּט לְהַקְרָאָה' : 'אין משפט להקראה');
      return;
    }
    speak(phrase, true);
  };

  const commitPracticeSentence = () => {
    const trimmedManual = manualText.trim();
    const extraTokens: SymbolToken[] = trimmedManual
      ? trimmedManual
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => ({
            word: w.slice(0, LIMITS.TOKEN_WORD_MAX),
            emoji: WORD_TO_EMOJI.get(w) || '💬',
          }))
      : [];

    const combinedTokens = [...composerTokens, ...extraTokens].slice(
      0,
      LIMITS.TOKEN_COUNT_MAX,
    );
    const fullText = composerTokens
      .map((t) => t.word)
      .concat(trimmedManual ? [trimmedManual] : [])
      .join(' ')
      .trim();

    if (!fullText) {
      showToast(
        effectiveNiqqud
          ? 'בַּחֲרוּ סֵמֶל אוֹ הַקְלִידוּ מִלָּה'
          : 'בחרו סמל או הקלידו מילה לפני השמירה',
      );
      return;
    }

    const now = new Date();
    const timeStr = new Intl.DateTimeFormat('he-IL', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);

    const newEntry: PracticeEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: fullText,
      tokens: combinedTokens,
      createdAt: timeStr,
    };

    setEntries((prev) => [newEntry, ...prev].slice(0, MAX_PRACTICE_ENTRIES));
    setComposerTokens([]);
    setManualText('');
    speak(fullText);

    learnFromSentWords(PRACTICE_HABIT_UID, fullText.split(/\s+/), []);
    setHabitVersion((v) => v + 1);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    commitPracticeSentence();
  };

  const handleManualKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commitPracticeSentence();
    }
  };

  const handleSelectSuggestion = (sug: SentenceSuggestion) => {
    if (sug.mode === 'complete') {
      setManualText((prev) => {
        const trimmedEnd = prev.trimEnd();
        const lastSpace = trimmedEnd.lastIndexOf(' ');
        const prefix = lastSpace >= 0 ? `${trimmedEnd.slice(0, lastSpace + 1)}` : '';
        return `${prefix}${sug.word} `;
      });
      speak(sug.word);
    } else {
      setComposerTokens((prev) => {
        if (prev.length >= LIMITS.TOKEN_COUNT_MAX) return prev;
        return [...prev, { word: sug.word, emoji: sug.emoji }];
      });
      speak(sug.word);
    }
  };

  const handleSelectTemplatePhrase = (phrase: string) => {
    const tokens = textToTokens(phrase).slice(0, LIMITS.TOKEN_COUNT_MAX);
    setComposerTokens(tokens);
    setManualText('');
    speak(phrase);
  };

  const handleReuseEntry = (entry: PracticeEntry) => {
    setComposerTokens(entry.tokens.slice(0, LIMITS.TOKEN_COUNT_MAX));
    setManualText('');
    speak(entry.text, true);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearHistory = () => {
    setEntries([]);
    showToast(effectiveNiqqud ? 'הַלּוּחַ נוּקָּה' : 'לוח האימון נוקה');
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={mode === 'member' ? 'חזרה לשיחות' : 'חזרה למסך הכניסה'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {mode === 'member'
                  ? effectiveNiqqud
                    ? 'חֲזָרָה'
                    : 'חזרה לשיחות'
                  : effectiveNiqqud
                    ? 'חֲזָרָה'
                    : 'חזרה'}
              </span>
            </button>

            <img
              src="./logo.png"
              alt="לוגו מאמן תקשורת סמלים"
              className="w-8 h-8 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0 hidden sm:block"
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <PenLine className="w-4 h-4 text-[#2B8255] shrink-0" />
                <span className="text-sm sm:text-base font-bold text-slate-900 truncate font-[var(--font-display)]">
                  {effectiveNiqqud ? 'מָסַךְ אִמּוּן חָפְשִׁי' : 'מסך אימון חופשי'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate hidden md:block">
                {mode === 'guest'
                  ? 'ללא צורך בהרשמה · הכתיבה וההקראה נשמרות במכשיר זה בלבד'
                  : 'מצב תרגול אישי · לא נשלח לאף משתתף'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setA11yOpen(true)}
              aria-label="הגדרות נגישות, ניקוד ותצוגה"
              title="נגישות, ניקוד והקראה"
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl font-semibold text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                isFocusMode || a11ySettings.highContrast || a11ySettings.largeText
                  ? 'bg-[#F0F7FC] border-[#99C2E6] text-[#173D5C]'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#2571AD]" />
              <span className="hidden md:inline">
                {effectiveNiqqud ? 'נְגִישׁוּת' : 'נגישות'}
              </span>
            </button>

            {!isFocusMode && (
              <>
                <button
                  type="button"
                  onClick={() => openHelp('symbol-board')}
                  aria-label="מדריך שימוש"
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold text-xs border border-slate-200 hover:border-blue-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden md:inline">
                    {effectiveNiqqud ? 'מַדְרִיךְ' : 'מדריך'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAboutOpen(true)}
                  aria-label="אודות"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-[#2B8255]" />
                  <span className="hidden lg:inline">
                    {effectiveNiqqud ? 'אוֹדוֹת' : 'אודות'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              aria-pressed={speechEnabled}
              aria-label={
                speechEnabled ? 'הקראה פעילה — לחץ לכיבוי' : 'כבוי — לחץ להפעלת הקראה'
              }
              title={speechEnabled ? 'הקראה פעילה (לחץ לכיבוי)' : 'כבוי (לחץ להפעלה)'}
              onClick={() => {
                const next = toggleSpeech();
                showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית כבויה');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                speechEnabled
                  ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D] hover:bg-[#e3f3ea]'
                  : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
              }`}
            >
              {speechEnabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {speechEnabled
                  ? effectiveNiqqud
                    ? 'הַקְרָאָה פְּעִילָה'
                    : 'הקראה פעילה'
                  : effectiveNiqqud
                    ? 'כָּבוּי'
                    : 'כבוי'}
              </span>
            </button>

            {mode === 'guest' && onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{effectiveNiqqud ? 'כְּנִיסָה' : 'כניסה לחשבון'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Practice Grid */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 py-4 sm:py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8 xl:gap-10 2xl:gap-12 items-start">
        {/* Practice Writing & Sentence Display Column */}
        <section
          className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col overflow-hidden"
          aria-label="אזור כתיבה ואימון"
        >
          {/* Section Header */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center shrink-0">
                <Sparkles className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate leading-normal">
                  {effectiveNiqqud ? 'לוּחַ כְּתִיבָה וְאִמּוּן' : 'לוח כתיבה ואימון'}
                </h1>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {effectiveNiqqud
                    ? 'שָׁמוּר בַּמַּכְשִׁיר זֶה בִּלְבַד'
                    : 'תרגול מקומי במכשיר זה בלבד · ללא צורך בחשבון'}
                </p>
              </div>
            </div>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-[11px] font-semibold cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{effectiveNiqqud ? 'נַקֵּה לוּחַ' : 'נקה לוח'}</span>
              </button>
            )}
          </div>

          {/* Local Practice Sentence Stream */}
          <div className="p-4 space-y-2.5 bg-[#FAFBFD] min-h-[160px] max-h-[300px] overflow-y-auto workspace-scroll border-b border-slate-100">
            {entries.length === 0 ? (
              <div className="h-full min-h-[128px] flex flex-col items-center justify-center text-center gap-2 px-4 text-slate-500">
                <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#2B8255]">
                  <PenLine className="w-5 h-5" />
                </span>
                <p className="text-xs sm:text-sm font-semibold text-slate-700">
                  {effectiveNiqqud
                    ? 'מוּכָנִים לְהִתְאַמֵּן!'
                    : 'אפשר להתחיל לכתוב ולתרגל מיד'}
                </p>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  {effectiveNiqqud
                    ? 'בַּחֲרוּ סְמָלִים אוֹ הַקְלִידוּ מִשְׁפָּט וְלַחֲצוּ ״הַצֵּג בַּמָּסָךְ״.'
                    : 'בחרו סמלים מהלוח או הקלידו מילים בחופשיות, הקשיבו להקראה ושמרו משפטים על המסך.'}
                </p>
              </div>
            ) : (
              entries.map((entry) => (
                <article
                  key={entry.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-3 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.tokens.length > 0 ? (
                      entry.tokens.map((tok, idx) => {
                        const style = resolveChipStyle(tok.word);
                        return (
                          <span
                            key={`${entry.id}-${tok.word}-${idx}`}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-xs sm:text-sm font-semibold ${style.chipClass}`}
                          >
                            <span className={style.iconTintClass} aria-hidden="true">
                              <AacPictogram
                                iconId={resolveIconId(tok.word)}
                                className="w-3.5 h-3.5"
                              />
                            </span>
                            <span>{getDisplayWord(tok.word, effectiveNiqqud)}</span>
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-sm font-semibold text-slate-900 leading-relaxed">
                        {getDisplaySentence(entry.text, effectiveNiqqud)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-400">
                    <span>{entry.createdAt}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speak(entry.text, true)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] font-semibold cursor-pointer transition-colors"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>{effectiveNiqqud ? 'הַקְרֵא' : 'הקרא'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReuseEntry(entry)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer transition-colors"
                      >
                        <PenLine className="w-3 h-3" />
                        <span>{effectiveNiqqud ? 'עֲרֹךְ' : 'החזר ללוח'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        aria-label={`מחק משפט: ${entry.text}`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          {/* Composer Form */}
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 lg:p-6 space-y-3.5 sm:space-y-4">
            {/* Active Token Tray */}
            <div className="min-h-[64px] rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 flex flex-wrap items-center gap-1.5">
              {composerTokens.length === 0 ? (
                <span className="text-xs text-slate-400 px-1">
                  {effectiveNiqqud
                    ? 'הַמִּשְׁפָּט שֶׁלָּכֶם יוֹפִיעַ כָּאן...'
                    : 'בחרו סמלים מהלוח או הקלידו מילה למטה...'}
                </span>
              ) : (
                composerTokens.map((tok, idx) => {
                  const style = resolveChipStyle(tok.word);
                  return (
                    <button
                      key={`${tok.word}-${idx}`}
                      type="button"
                      title={effectiveNiqqud ? 'לַחֲצוּ לְהָסִיר' : 'לחץ להסרה'}
                      onClick={() =>
                        setComposerTokens((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold leading-normal cursor-pointer transition-colors hover:opacity-85 ${style.chipClass}`}
                    >
                      <span className={style.iconTintClass}>
                        <AacPictogram iconId={resolveIconId(tok.word)} className="w-4 h-4" />
                      </span>
                      <span>{getDisplayWord(tok.word, effectiveNiqqud)}</span>
                      <span className="text-[10px] opacity-60">✕</span>
                    </button>
                  );
                })
              )}
            </div>

            <SentenceSuggestionBar
              suggestions={sentenceSuggestions}
              useNiqqud={effectiveNiqqud}
              isPrefixMode={isPrefixTyping}
              canResetHabits={canResetHabits}
              onSelect={handleSelectSuggestion}
              onOpenHelp={openHelp}
              onResetHabits={() => {
                clearLearnedHabits(PRACTICE_HABIT_UID);
                setHabitVersion((v) => v + 1);
                showToast(
                  effectiveNiqqud ? 'הַלְּמִידָה אֻפְּסָה' : 'למידת ההרגלים המקומית אופסה',
                );
              }}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="practice-manual-input"
                className="text-[11px] font-medium text-slate-500 block"
              >
                {effectiveNiqqud
                  ? 'כְּתִיבָה בְּמִקְלֶדֶת (אֶפְשָׁר לְהַקְלִיד חָפְשִׁי)'
                  : 'הקלדה חופשית (שילוב סמלים וכתיבה)'}
              </label>
              <input
                id="practice-manual-input"
                type="text"
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                onKeyDown={handleManualKeyDown}
                maxLength={LIMITS.MESSAGE_TEXT_MAX}
                placeholder={
                  effectiveNiqqud
                    ? 'אוֹ הַקְלִידוּ מִלָּה / מִשְׁפָּט לְאִמּוּן...'
                    : 'הקלידו מילה או משפט חופשי לאימון...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setComposerTokens((prev) => prev.slice(0, -1))}
                disabled={composerTokens.length === 0}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-slate-700 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Delete className="w-4 h-4 -scale-x-100 shrink-0 text-slate-600" />
                <span>{effectiveNiqqud ? 'מְחַק' : 'מחק אחרון'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setComposerTokens([]);
                  setManualText('');
                }}
                disabled={composerTokens.length === 0 && !manualText}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-45 text-slate-700 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>{effectiveNiqqud ? 'נַקֵּה' : 'נקה הכל'}</span>
              </button>

              <button
                type="button"
                onClick={handleSpeakDraft}
                disabled={composerTokens.length === 0 && !manualText.trim()}
                className="inline-flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] disabled:opacity-45 text-[#18442D] font-semibold text-xs border border-[#C5E4D3] cursor-pointer transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>{effectiveNiqqud ? 'הַקְרֵא' : 'הקרא'}</span>
              </button>

              <button
                type="submit"
                disabled={composerTokens.length === 0 && !manualText.trim()}
                className="inline-flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white font-semibold text-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <PenLine className="w-3.5 h-3.5 shrink-0" />
                <span>{effectiveNiqqud ? 'הַצֵּג' : 'הצג במסך'}</span>
              </button>
            </div>

            <p className="text-[11px] text-center text-slate-400 pt-0.5 leading-relaxed">
              {effectiveNiqqud
                ? 'הַכְּתִיבָה הִיא לְאִמּוּן בִּלְבַד וְאֵינָהּ נִשְׁלַחַת לְאַף אֶחָד'
                : 'מצב אימון מקומי בלבד — ההודעות אינן נשלחות לשרת או למשתמשים אחרים'}
            </p>
          </form>
        </section>

        {/* Full Symbol Board Column */}
        <div className="lg:col-span-7">
          <SymbolBoard
            onSelectSymbol={handleSelectSymbol}
            onSelectFamily={(label) => speak(label)}
            onOpenHelp={openHelp}
            onOpenTemplates={() => setTemplatesOpen(true)}
            customSymbols={customSymbols}
            useNiqqud={effectiveNiqqud}
          />
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <LicenseBadges compact />
          <span className="text-[11px] text-slate-400">
            {mode === 'guest'
              ? 'לשיחות משותפות בזמן אמת יש להתחבר לחשבון רשום בדפדפן'
              : 'מצב תרגול אישי'}
          </span>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      <AccessibilityModal
        open={a11yOpen}
        onClose={() => setA11yOpen(false)}
        defaultNiqqudForRole={defaultNiqqud}
      />

      <LessonTemplatesModal
        open={templatesOpen}
        useNiqqud={effectiveNiqqud}
        onClose={() => setTemplatesOpen(false)}
        onSelectPhrase={(phrase) => handleSelectTemplatePhrase(phrase)}
        onSpeakPhrase={(phrase) => speak(phrase, true)}
      />

      <HelpGuideModal
        open={helpOpen}
        defaultAudience={mode === 'guest' ? 'student' : 'teacher'}
        initialTopicId={helpTopic}
        onClose={() => setHelpOpen(false)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenGuide={() => openHelp('symbol-board')}
      />
    </div>
  );
}
