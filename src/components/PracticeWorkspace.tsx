import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Delete,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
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
  buildNiqqudLookup,
  formatSyncedTextInputValue,
  reconcileSyncedTextEdit,
  removeLastSyncedUnit,
  reorderComposerTokens,
} from '../lib/composerSync';
import { joinSentenceWithPrepositions } from '../lib/hebrewSentenceJoiner';
import { useLocalRepositoryStore } from '../lib/localRepositoryStore';
import {
  clearLearnedHabits,
  getSentenceSuggestions,
  hasLearnedHabits,
  isManualTextPrefix,
  learnFromSentWords,
  type SentenceSuggestion,
} from '../lib/sentenceCompleter';
import { LIMITS } from '../lib/validation';
import type { CustomSymbolDoc, SymbolToken, UserProfile, UserRole } from '../types';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { AccessibilityModal } from './AccessibilityModal';
import { ComposerSentenceTray } from './ComposerSentenceTray';
import { HelpGuideModal } from './HelpGuideModal';
import { LessonTemplatesModal, type ExtraTemplatePhrase } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { RegulationBreakBar } from './RegulationBreakBar';
import { RepositoryPortalModal } from './RepositoryPortalModal';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';
import { VisualScheduleModal } from './VisualScheduleModal';
import {
  ManagementMenuButton,
  ModeToggleSwitch,
  UserAvatarDetailsButton,
} from './WorkspaceHeaderMenus';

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
  userProfile?: UserProfile;
  userEmail?: string;
  assignedDomains?: string[];
  onBack: () => void;
  onSwitchToChat?: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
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
  userProfile,
  userEmail,
  assignedDomains = [],
  onBack,
  onSwitchToChat,
  onSignIn,
  onSignOut,
}: PracticeWorkspaceProps) {
  const { settings: a11ySettings } = useAccessibilitySettings();
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, defaultNiqqud);
  const isFocusMode = a11ySettings.focusMode;

  const { speechEnabled, toggleSpeech, speak, speakTokens } = useHebrewSpeech();

  const [entries, setEntries] = useState<PracticeEntry[]>(() => loadPracticeHistory());
  const [composerTokens, setComposerTokens] = useState<SymbolToken[]>([]);
  const [manualText, setManualText] = useState('');
  const [habitVersion, setHabitVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  const [clearedBackup, setClearedBackup] = useState<{
    tokens: SymbolToken[];
    manualText: string;
  } | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const [a11yOpen, setA11yOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [repoOpen, setRepoOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const localRepo = useLocalRepositoryStore();

  useEffect(() => {
    if (!clearedBackup) return;
    const id = window.setTimeout(() => setClearedBackup(null), 6500);
    return () => window.clearTimeout(id);
  }, [clearedBackup]);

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

  const repoApprovedSymbols = useMemo<CustomSymbolDoc[]>(
    () =>
      localRepo.state.contributions
        .filter((c) => c.status === 'approved' && c.kind === 'symbol')
        .map((c) => ({
          id: `repo_${c.id}`,
          word: c.title,
          niqqudWord: c.niqqudText,
          emoji: c.emoji,
          familyId: c.familyId || 'custom',
          domain: 'local-repo',
          createdBy: 'repository',
        })),
    [localRepo.state.contributions],
  );

  const mergedCustomSymbols = useMemo(
    () => [...customSymbols, ...repoApprovedSymbols],
    [customSymbols, repoApprovedSymbols],
  );

  const niqqudLookup = useMemo(
    () => buildNiqqudLookup(mergedCustomSymbols),
    [mergedCustomSymbols],
  );

  const syncedTextInputValue = useMemo(
    () =>
      formatSyncedTextInputValue(
        composerTokens,
        manualText,
        effectiveNiqqud,
        niqqudLookup,
      ),
    [composerTokens, manualText, effectiveNiqqud, niqqudLookup],
  );

  const activeUserRole: UserRole =
    mode === 'member' && userProfile
      ? userProfile.role
      : localRepo.state.activeSimulatedRole;
  const activeDisplayName =
    userProfile?.displayName ||
    (mode === 'member' ? 'משתמש מחובר' : 'אורח באימון חופשי');
  const activeOrgAddress = userProfile
    ? `${userProfile.orgHandle}@${userProfile.domain}`
    : undefined;

  const repoExtraTemplatePhrases = useMemo<ExtraTemplatePhrase[]>(
    () =>
      localRepo.state.contributions
        .filter(
          (c) =>
            c.status === 'approved' &&
            (c.kind === 'social_script' || c.kind === 'context_board'),
        )
        .map((c) => ({
          id: c.id,
          text: c.title,
          niqqudText: c.niqqudText,
          emoji: c.emoji,
          kind: c.kind === 'social_script' ? 'social_script' : 'context_board',
        })),
    [localRepo.state.contributions],
  );

  const composerWords = useMemo(
    () => composerTokens.map((t) => t.word),
    [composerTokens],
  );
  const isPrefixTyping = isManualTextPrefix(manualText);
  const extraDictWords = useMemo(
    () => mergedCustomSymbols.map((s) => s.word),
    [mergedCustomSymbols],
  );

  const sentenceSuggestions = useMemo(
    () =>
      getSentenceSuggestions({
        uid: PRACTICE_HABIT_UID,
        composerWords,
        manualText,
        extraWords: extraDictWords,
        phoneticPrediction: a11ySettings.phoneticPrediction,
        maxResults: 6,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [composerWords, manualText, extraDictWords, habitVersion, a11ySettings.phoneticPrediction],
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
    const extraTokens = trimmed
      ? trimmed.split(/\s+/).filter(Boolean).map((word) => ({ word }))
      : [];
    const tokensForSpeech = [...composerTokens, ...extraTokens];
    if (tokensForSpeech.length === 0) {
      showToast(effectiveNiqqud ? 'אֵין מִשְׁפָּט לְהַקְרָאָה' : 'אין משפט להקראה');
      return;
    }
    speakTokens(tokensForSpeech, true);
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
    const fullText = joinSentenceWithPrepositions(combinedTokens, false).trim();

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

  const applyCompleteSuggestion = (sug: SentenceSuggestion) => {
    setManualText((prev) => {
      const trimmedEnd = prev.trimEnd();
      const lastSpace = trimmedEnd.lastIndexOf(' ');
      const prefix = lastSpace >= 0 ? `${trimmedEnd.slice(0, lastSpace + 1)}` : '';
      return `${prefix}${sug.word} `;
    });
    speak(sug.word);
    window.requestAnimationFrame(() => manualInputRef.current?.focus());
  };

  const handleSyncedInputChange = (nextVal: string) => {
    const next = reconcileSyncedTextEdit(
      nextVal,
      composerTokens,
      effectiveNiqqud,
      niqqudLookup,
    );
    setComposerTokens(next.tokens);
    setManualText(next.manualText);
  };

  const handleUndoLast = () => {
    const next = removeLastSyncedUnit(composerTokens, manualText);
    setComposerTokens(next.tokens);
    setManualText(next.manualText);
  };

  const handleManualKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (
      e.key === 'Tab' &&
      !e.shiftKey &&
      isPrefixTyping &&
      sentenceSuggestions[0]?.mode === 'complete'
    ) {
      e.preventDefault();
      applyCompleteSuggestion(sentenceSuggestions[0]);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      commitPracticeSentence();
    }
  };

  const handleSelectSuggestion = (sug: SentenceSuggestion) => {
    if (sug.mode === 'complete') {
      applyCompleteSuggestion(sug);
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
      {/* Grouped Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Group 1: Back + Brand */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={mode === 'member' ? 'חזרה לשיחות' : 'חזרה למסך הכניסה'}
              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {effectiveNiqqud ? 'חֲזָרָה' : 'חזרה'}
              </span>
            </button>

            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0 hidden sm:block"
            />

            <div className="min-w-0 leading-tight">
              <span className="brand-wordmark block text-base sm:text-lg font-bold text-slate-900 truncate whitespace-nowrap leading-none">
                חברימ<span className="text-[#2571AD]">.</span>ות
                <span className="font-sans text-xs sm:text-sm font-semibold text-slate-500">
                  {' · '}{effectiveNiqqud ? 'אִמּוּן חָפְשִׁי' : 'אימון חופשי'}
                </span>
              </span>
              <p className="text-[11px] font-medium text-slate-500 truncate hidden xl:block mt-0.5">
                {effectiveNiqqud ? 'מְאַמֵּן תִּקְשׁוֹרֶת חֲלִיפִית' : 'מאמן תקשורת חליפית'} ·{' '}
                {mode === 'guest'
                  ? 'תרגול מקומי במכשיר זה בלבד'
                  : 'מצב תרגול אישי · לא נשלח לאף משתתף'}
              </p>
            </div>
          </div>

          {/* Group 2: Prominent Practice <-> Chat Switcher */}
          <ModeToggleSwitch
            activeMode="practice"
            useNiqqud={effectiveNiqqud}
            onSelectChat={mode === 'member' ? onBack : onSwitchToChat}
          />

          {/* Group 3 & 4: Utilities Group + Management & User Avatar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="כלי עזר ונגישות"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-50 border border-slate-200/90 shrink-0"
            >
              <button
                type="button"
                onClick={() => setA11yOpen(true)}
                aria-label="הגדרות נגישות, ניקוד ותצוגה"
                title="נגישות, ניקוד והקראה"
                className={`inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  isFocusMode || a11ySettings.highContrast || a11ySettings.largeText
                    ? 'bg-[#F0F7FC] text-[#173D5C]'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#2571AD]" />
                <span className="hidden lg:inline">
                  {effectiveNiqqud ? 'נְגִישׁוּת' : 'נגישות'}
                </span>
              </button>

              {!isFocusMode && (
                <>
                  <button
                    type="button"
                    onClick={() => setScheduleOpen(true)}
                    aria-label="סדר יום ויזואלי"
                    title="סדר יום (תחילה ← אחר כך)"
                    className="hidden sm:inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg text-slate-700 hover:bg-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarClock className="w-3.5 h-3.5 text-[#2571AD]" />
                    <span className="hidden xl:inline">
                      {effectiveNiqqud ? 'סֵדֶר יוֹם' : 'סדר יום'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openHelp('symbol-board')}
                    aria-label="מדריך שימוש"
                    title={effectiveNiqqud ? 'מַדְרִיךְ' : 'מדריך שימוש'}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg text-slate-700 hover:bg-white hover:text-blue-700 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    <span className="hidden xl:inline">
                      {effectiveNiqqud ? 'מַדְרִיךְ' : 'מדריך'}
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
                className={`inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  speechEnabled
                    ? 'bg-[#EFF8F3] text-[#18442D] hover:bg-[#dff2e7]'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                {speechEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {speechEnabled
                    ? effectiveNiqqud
                      ? 'הַקְרָאָה'
                      : 'הקראה'
                    : effectiveNiqqud
                      ? 'כָּבוּי'
                      : 'כבוי'}
                </span>
              </button>
            </div>

            <ManagementMenuButton
              role={activeUserRole}
              useNiqqud={effectiveNiqqud}
              onOpenRepository={!isFocusMode ? () => setRepoOpen(true) : undefined}
              onOpenAbout={!isFocusMode ? () => setAboutOpen(true) : undefined}
            />

            <UserAvatarDetailsButton
              displayName={activeDisplayName}
              role={activeUserRole}
              userEmail={userEmail}
              orgAddress={activeOrgAddress}
              stationLabel={userProfile?.stationLabel}
              uid={userProfile?.uid}
              assignedDomains={assignedDomains}
              connectionSummary={
                mode === 'member'
                  ? 'אימון אישי בחשבון ארגוני'
                  : 'אימון מקומי ללא ענן'
              }
              useNiqqud={effectiveNiqqud}
              onSignOut={onSignOut}
              onSignIn={mode === 'guest' ? onSignIn : undefined}
            />
          </div>
        </div>
      </header>

      <div className="max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 pt-3 sm:pt-4">
        <RegulationBreakBar
          useNiqqud={effectiveNiqqud}
          onTriggerUrgent={(spokenText, displayWord, emoji) => {
            speak(spokenText, true);
            setComposerTokens((prev) =>
              prev.length >= LIMITS.TOKEN_COUNT_MAX ? prev : [...prev, { word: displayWord, emoji }],
            );
            showToast(spokenText);
          }}
          onOpenSchedule={() => setScheduleOpen(true)}
        />
      </div>

      {/* Main Practice Grid — Full-Height Alignment & Collapsible Right Goals/History Panel (CHG-001/006/019) */}
      <main className="flex-1 max-w-[1680px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-3 sm:py-4 flex flex-col lg:flex-row gap-3 sm:gap-4 items-stretch lg:min-h-[calc(100vh-148px)]">
        {/* Right Collapsible Panel (0-25% width in RTL) */}
        {sidePanelOpen ? (
          <aside
            className="w-full lg:w-[25%] lg:max-w-[360px] lg:min-w-[270px] bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col overflow-hidden shrink-0"
            aria-label="יעדי תרגול ויומן משפטים"
          >
            <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm font-bold text-slate-900 truncate leading-normal">
                    {effectiveNiqqud ? 'יַעֲדֵי תִּרְגּוּל וְיוֹמָן' : 'יעדים ויומן משפטים'}
                  </h1>
                  <p className="text-[11px] text-slate-500 truncate">
                    {effectiveNiqqud ? 'שָׁמוּר בַּמַּכְשִׁיר בִּלְבַד' : 'מקומי במכשיר בלבד'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSidePanelOpen(false)}
                aria-label="קפל פאנל ללוח סמלים מלא"
                title="הרחב לוח סמלים ל-100%"
                className="inline-flex items-center gap-1 min-h-[34px] px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PanelRightClose className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">לוח מלא</span>
              </button>
            </div>

            {/* Goals strip */}
            <div className="px-3.5 py-2.5 bg-[#F5FBF7] border-b border-[#E0EFE6] text-xs text-[#18442D] flex items-center justify-between gap-2 shrink-0">
              <span className="font-semibold">
                {effectiveNiqqud
                  ? 'יַעַד הַתִּרְגּוּל: הַרְכִּיבוּ מִשְׁפָּט מִ-2 סְמָלִים'
                  : 'יעד תרגול: משפטים בני 2+ מילים'}
              </span>
              <span className="font-mono text-[11px] tabular-nums bg-white px-1.5 py-0.5 rounded-md border border-[#C5E4D3]">
                {entries.length}
              </span>
            </div>

            {/* Practice Sentence History Stream (overflow-y-auto, no redundant scrollbar when empty) */}
            <div className="flex-1 p-3 space-y-2.5 bg-[#FAFBFD] min-h-[140px] overflow-y-auto workspace-scroll">
              {entries.length === 0 ? (
                <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center gap-2 px-3 text-slate-500">
                  <span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#2B8255]">
                    <PenLine className="w-5 h-5" />
                  </span>
                  <p className="text-xs font-semibold text-slate-700">
                    {effectiveNiqqud
                      ? 'מוּכָנִים לְהִתְאַמֵּן!'
                      : 'אפשר להתחיל להרכיב משפטים'}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {effectiveNiqqud
                      ? 'בַּחֲרוּ סְמָלִים וְלַחֲצוּ ״הַקְרֵא״ אוֹ ״שְׁמֹר״.'
                      : 'משפטים שתשמרו יופיעו כאן להקראה חוזרת או עריכה.'}
                  </p>
                </div>
              ) : (
                entries.map((entry) => (
                  <article
                    key={entry.id}
                    className="bg-white border border-slate-200/90 rounded-2xl p-2.5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {entry.tokens.length > 0 ? (
                        entry.tokens.map((tok, idx) => {
                          const style = resolveChipStyle(tok.word);
                          return (
                            <span
                              key={`${entry.id}-${tok.word}-${idx}`}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-xs font-semibold ${style.chipClass}`}
                            >
                              <span className={style.iconTintClass} aria-hidden="true">
                                <AacPictogram
                                  iconId={resolveIconId(tok.word)}
                                  className="w-3.5 h-3.5"
                                />
                              </span>
                              <span>{getDisplayWord(tok.word, effectiveNiqqud, niqqudLookup)}</span>
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-xs font-semibold text-slate-900 leading-relaxed">
                          {getDisplaySentence(entry.text, effectiveNiqqud, niqqudLookup)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-400">
                      <span className="tabular-nums">{entry.createdAt}</span>
                      <div className="flex items-center gap-1">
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
                          <span>{effectiveNiqqud ? 'עֲרֹךְ' : 'טען'}</span>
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

            {entries.length > 0 && (
              <div className="p-2.5 border-t border-slate-100 bg-white flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{effectiveNiqqud ? 'נַקֵּה יוֹמָן' : 'נקה יומן'}</span>
                </button>
              </div>
            )}
          </aside>
        ) : (
          <div className="lg:w-auto flex lg:flex-col justify-start shrink-0">
            <button
              type="button"
              onClick={() => setSidePanelOpen(true)}
              aria-label="הצג יעדי תרגול ויומן משפטים"
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 shadow-xs text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <PanelRightOpen className="w-4 h-4 text-[#2B8255]" />
              <span>{effectiveNiqqud ? 'יַעֲדִים וְיוֹמָן' : `יעדים ויומן (${entries.length})`}</span>
            </button>
          </div>
        )}

        {/* Left Main Stage (75-100% width): Unified Hybrid Composer ABOVE Symbol Board (CHG-001/002/006) */}
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {/* Unified Hybrid Sentence Composer */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-3 sm:p-4 space-y-2.5 shrink-0"
          >
            <ComposerSentenceTray
              tokens={composerTokens}
              useNiqqud={effectiveNiqqud}
              niqqudLookup={niqqudLookup}
              emptyPlaceholder={
                effectiveNiqqud
                  ? 'בָּחֲרוּ סְמָלִים מֵהַלּוּחַ אוֹ הַקְלִידוּ מִלָּה...'
                  : 'בחרו סמלים מהלוח או הקלידו כאן באותה שורה...'
              }
              onReorder={(from, to) =>
                setComposerTokens((prev) => reorderComposerTokens(prev, from, to))
              }
              onRemove={(idx) =>
                setComposerTokens((prev) => prev.filter((_, i) => i !== idx))
              }
              onSpeakToken={(word) => speak(word, true)}
              inlineInput={{
                id: 'practice-manual-input',
                inputRef: manualInputRef,
                value: syncedTextInputValue,
                maxLength: LIMITS.MESSAGE_TEXT_MAX,
                placeholder: effectiveNiqqud
                  ? 'אוֹ הַקְלִידוּ כָּאן...'
                  : 'הקלידו מילה חופשית...',
                ariaLabel: 'שורת המשפט והקלדה חופשית',
                onChange: handleSyncedInputChange,
                onKeyDown: handleManualKeyDown,
              }}
            />

            <SentenceSuggestionBar
              suggestions={sentenceSuggestions}
              useNiqqud={effectiveNiqqud}
              isPrefixMode={isPrefixTyping}
              canResetHabits={canResetHabits}
              speakOnFocus={a11ySettings.speakSuggestionOnFocus}
              onPreviewSpeak={(word) => speak(word, true)}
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

            {/* Motor-Safe Action Row: Clear All far right with Undo · Delete · Speak (primary) · Save/Next (CHG-004/005) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (composerTokens.length === 0 && !manualText) return;
                    setClearedBackup({ tokens: composerTokens, manualText });
                    setComposerTokens([]);
                    setManualText('');
                  }}
                  disabled={composerTokens.length === 0 && !manualText}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-40 text-slate-600 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{effectiveNiqqud ? 'נַקֵּה הַכֹּל' : 'נקה הכל'}</span>
                </button>

                {clearedBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposerTokens(clearedBackup.tokens);
                      setManualText(clearedBackup.manualText);
                      setClearedBackup(null);
                    }}
                    className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>{effectiveNiqqud ? 'בַּטֵּל מְחִיקָה' : 'בטל'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleUndoLast}
                  disabled={composerTokens.length === 0 && !manualText.trim()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Delete className="w-4 h-4 -scale-x-100 shrink-0 text-slate-600" />
                  <span>{effectiveNiqqud ? 'מְחַק אַחֲרוֹן' : 'מחק אחרון'}</span>
                </button>

                <button
                  type="submit"
                  disabled={composerTokens.length === 0 && !manualText.trim()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] disabled:opacity-40 text-[#18442D] font-bold text-xs sm:text-sm border border-[#C5E4D3] cursor-pointer transition-colors whitespace-nowrap"
                >
                  <PenLine className="w-4 h-4 shrink-0" />
                  <span>{effectiveNiqqud ? 'שְׁמֹר / הַבָּא' : 'שמור / הבא'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSpeakDraft}
                  disabled={composerTokens.length === 0 && !manualText.trim()}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-sm cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>{effectiveNiqqud ? 'הַקְרֵא מִשְׁפָּט' : 'הקרא משפט'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Full-Height Symbol Board with Fixed Right Vertical Categories (CHG-007/009/017/020) */}
          <div className="flex-1 min-h-0 flex flex-col">
            <SymbolBoard
              boardMode="training"
              onSelectSymbol={handleSelectSymbol}
              onPreviewSpeak={(word) => speak(word, true)}
              onSelectFamily={(label) => speak(label)}
              onOpenHelp={openHelp}
              onOpenTemplates={() => setTemplatesOpen(true)}
              customSymbols={mergedCustomSymbols}
              useNiqqud={effectiveNiqqud}
            />
          </div>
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
        extraPhrases={repoExtraTemplatePhrases}
        onClose={() => setTemplatesOpen(false)}
        onSelectPhrase={(phrase) => handleSelectTemplatePhrase(phrase)}
        onSpeakPhrase={(phrase) => speak(phrase, true)}
      />

      <VisualScheduleModal
        open={scheduleOpen}
        useNiqqud={effectiveNiqqud}
        onClose={() => setScheduleOpen(false)}
        onSpeakText={(txt) => speak(txt, true)}
      />

      <RepositoryPortalModal
        open={repoOpen}
        mode="local"
        currentRole={localRepo.state.activeSimulatedRole}
        assignedDomains={localRepo.state.activeSimulatedDomains}
        contributions={localRepo.state.contributions}
        roles={localRepo.state.assignedRoles}
        joinRequests={localRepo.state.joinRequests}
        onClose={() => setRepoOpen(false)}
        onNotify={showToast}
        onSubmitContribution={(input) => {
          localRepo.addContribution(input);
        }}
        onReviewContribution={(id, status) => {
          localRepo.reviewContribution(id, status);
        }}
        onDeleteContribution={(id) => {
          localRepo.deleteContribution(id);
        }}
        onSaveRole={(input) => {
          localRepo.saveAssignedRole(input);
        }}
        onRemoveRole={(id) => {
          localRepo.removeAssignedRole(id);
        }}
        onApproveRequest={(id) => {
          localRepo.reviewJoinRequest(id, 'approved');
        }}
        onRejectRequest={(id) => {
          localRepo.reviewJoinRequest(id, 'rejected');
        }}
        onSubmitLocalJoinRequest={(input) => {
          localRepo.submitJoinRequest(input);
        }}
        onChangeLocalSimulatedRole={(nextRole, domains) => {
          localRepo.setSimulatedRole(nextRole, domains);
        }}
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
