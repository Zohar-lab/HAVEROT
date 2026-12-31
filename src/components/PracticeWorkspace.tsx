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
  BookOpen,
  CalendarClock,
  ChevronDown,
  Delete,
  FolderKanban,
  HeartHandshake,
  Keyboard as KeyboardIcon,
  LogIn,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  PanelRightClose,
  PenLine,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  User,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import { getPunctuationDisplayLabel, isPunctuationWord } from '../data/punctuation';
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
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import { useExternalKeyboardBridge } from '../hooks/useExternalKeyboardBridge';
import { useHebrewSpeech } from '../hooks/useHebrewSpeech';
import { useVoiceTyping } from '../hooks/useVoiceTyping';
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
import { ExternalKeyboardOverlay } from './ExternalKeyboardOverlay';
import { HelpGuideModal } from './HelpGuideModal';
import { LessonTemplatesModal, type ExtraTemplatePhrase } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { RegulationBreakBar } from './RegulationBreakBar';
import { RepositoryPortalModal } from './RepositoryPortalModal';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';
import { VisualScheduleModal } from './VisualScheduleModal';
import {
  getFullRoleTitle,
  getManagementStatusLabel,
  UserRoleBadge,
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
  embedKeyboard?: boolean;
  customSymbols?: CustomSymbolDoc[];
  userProfile?: UserProfile;
  userEmail?: string;
  assignedDomains?: string[];
  conversationEnabled?: boolean;
  onlineUsersCount?: number;
  onBack?: () => void;
  onSwitchToChat?: () => void;
  onOpenAdminPanel?: () => void;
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
  embedKeyboard = false,
  customSymbols = [],
  userProfile,
  userEmail,
  assignedDomains = [],
  conversationEnabled = false,
  onlineUsersCount,
  onSwitchToChat,
  onOpenAdminPanel,
  onSignIn,
  onSignOut,
}: PracticeWorkspaceProps) {
  const { settings: a11ySettings } = useAccessibilitySettings();
  const { isEssential } = useDeviceProfile();
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, defaultNiqqud);
  const isFocusMode = a11ySettings.focusMode;

  const { speechEnabled, toggleSpeech, speak, speakTokens } = useHebrewSpeech();
  const keyboardBridge = useExternalKeyboardBridge();

  const [entries, setEntries] = useState<PracticeEntry[]>(() => loadPracticeHistory());
  const [composerTokens, setComposerTokens] = useState<SymbolToken[]>([]);
  const [manualText, setManualText] = useState('');
  const [habitVersion, setHabitVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);
  const [showEmptySuggestions, setShowEmptySuggestions] = useState(false);
  const [clearedBackup, setClearedBackup] = useState<{
    tokens: SymbolToken[];
    manualText: string;
  } | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const manualTextRef = useRef(manualText);
  manualTextRef.current = manualText;
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);

  const handleVoiceTranscript = useCallback((spoken: string) => {
    const clean = spoken.trim();
    if (!clean) return;
    const prevManual = manualTextRef.current.trimEnd();
    const nextManual = prevManual
      ? `${prevManual} ${clean}`.slice(0, LIMITS.MESSAGE_TEXT_MAX)
      : clean.slice(0, LIMITS.MESSAGE_TEXT_MAX);
    manualTextRef.current = nextManual;
    setManualText(nextManual);
  }, []);

  const voiceTyping = useVoiceTyping({ onTranscript: handleVoiceTranscript });

  const [a11yOpen, setA11yOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [repoOpen, setRepoOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const localRepo = useLocalRepositoryStore();

  useEffect(() => {
    if (!toolsMenuOpen && !composerMenuOpen) return undefined;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (toolsMenuOpen && toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsMenuOpen(false);
      }
      if (composerMenuOpen && composerMenuRef.current && !composerMenuRef.current.contains(target)) {
        setComposerMenuOpen(false);
      }
    };
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setComposerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolsMenuOpen, composerMenuOpen]);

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
    userProfile?.displayName?.trim() ||
    userProfile?.orgHandle ||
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
  const hasDraftContent = composerTokens.length > 0 || manualText.trim().length > 0;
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

  const buildDraftPhrase = useCallback(
    (tokens: SymbolToken[], extraManual: string) => {
      const trimmedManual = extraManual.trim();
      const extraTokens: SymbolToken[] = trimmedManual
        ? trimmedManual
            .split(/\s+/)
            .filter(Boolean)
            .map((w) => ({
              word: w.slice(0, LIMITS.TOKEN_WORD_MAX),
              emoji: WORD_TO_EMOJI.get(w) || '💬',
            }))
        : [];
      const combined = [...tokens, ...extraTokens].slice(0, LIMITS.TOKEN_COUNT_MAX);
      return joinSentenceWithPrepositions(combined, false).trim();
    },
    [],
  );

  const handleSelectSymbol = useCallback(
    (token: SymbolToken) => {
      if (composerTokens.length >= LIMITS.TOKEN_COUNT_MAX) {
        showToast('ניתן לשלב עד 20 סמלים במשפט אחד');
        return;
      }
      const nextTokens = [...composerTokens, token];
      setComposerTokens(nextTokens);
      speak(token.word);

      if (
        (keyboardBridge.floatingOpen || embedKeyboard) &&
        keyboardBridge.autoCopyOnSymbolSelect
      ) {
        const phrase = buildDraftPhrase(nextTokens, manualText);
        if (phrase) {
          void keyboardBridge.sendToKeyboard(phrase);
        }
      }
    },
    [
      buildDraftPhrase,
      composerTokens,
      embedKeyboard,
      keyboardBridge,
      manualText,
      showToast,
      speak,
    ],
  );

  const handleSendToExternalKeyboard = useCallback(async () => {
    const phrase = buildDraftPhrase(composerTokens, manualText);
    if (!phrase) {
      showToast('בחרו סמל או הקלידו מילה לפני השליחה למקלדת');
      return;
    }
    const ok = await keyboardBridge.sendToKeyboard(phrase);
    speak(phrase);
    if (ok) {
      showToast(
        keyboardBridge.extensionConnected
          ? 'נשלח ישירות לחלון הטקסט'
          : keyboardBridge.floatingMode === 'in-page' && keyboardBridge.inPageTargetLabel
            ? 'הוכנס לשדה הטקסט בדף והועתק ללוח'
            : 'הועתק ללוח – הדביקו בכל חלון טקסט (Ctrl+V)',
      );
    } else {
      showToast('הדפדפן חסם גישה ללוח — בדקו הרשאות');
    }
  }, [buildDraftPhrase, composerTokens, keyboardBridge, manualText, showToast, speak]);

  const handleCopyExternalKeyboardPhrase = useCallback(async (): Promise<boolean> => {
    const phrase = buildDraftPhrase(composerTokens, manualText);
    if (!phrase) {
      showToast('אין טקסט להעתקה');
      return false;
    }
    const ok = await keyboardBridge.copyTextToClipboard(phrase);
    if (ok) {
      showToast('הטקסט הועתק ללוח');
    } else {
      showToast('הדפדפן חסם גישה ללוח — בדקו הרשאות');
    }
    return ok;
  }, [buildDraftPhrase, composerTokens, keyboardBridge, manualText, showToast]);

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

  if (embedKeyboard) {
    return (
      <div dir="rtl" className="h-[100dvh] w-screen overflow-hidden bg-[#f6f8fb] flex flex-col">
        <ExternalKeyboardOverlay
          embedMode
          bridge={keyboardBridge}
          voiceTyping={voiceTyping}
          composerTokens={composerTokens}
          manualText={manualText}
          syncedTextInputValue={syncedTextInputValue}
          effectiveNiqqud={effectiveNiqqud}
          niqqudLookup={niqqudLookup}
          customSymbols={mergedCustomSymbols}
          speechEnabled={speechEnabled}
          onToggleSpeech={() => {
            const next = toggleSpeech();
            showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית הושתקה');
          }}
          onSelectSymbol={handleSelectSymbol}
          onPreviewSpeak={(word) => speak(word, true)}
          onSelectFamily={(label) => speak(label)}
          onSyncedInputChange={handleSyncedInputChange}
          onUndoLast={handleUndoLast}
          onClearDraft={() => {
            setComposerTokens([]);
            setManualText('');
          }}
          onReorderTokens={setComposerTokens}
          onRemoveToken={(idx) =>
            setComposerTokens((prev) => prev.filter((_, i) => i !== idx))
          }
          onCopyCurrentPhrase={handleCopyExternalKeyboardPhrase}
          onSendCurrentPhrase={() => void handleSendToExternalKeyboard()}
          onOpenAccessibility={() => setA11yOpen(true)}
        />

        {toast && (
          <div
            role="status"
            className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap"
          >
            {toast}
          </div>
        )}

        <AccessibilityModal
          open={a11yOpen}
          onClose={() => setA11yOpen(false)}
          defaultNiqqudForRole={defaultNiqqud}
        />
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`${
        isEssential ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      } bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]`}
    >
      {/* Zone 1: Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 pt-[env(safe-area-inset-top)] shrink-0">
        <div
          className={`max-w-[1680px] mx-auto flex items-center justify-between ${
            isEssential ? 'px-2 h-12 gap-1.5' : 'px-3 sm:px-5 lg:px-6 h-14 gap-2 sm:gap-3'
          }`}
        >
          {/* Start (Right in RTL): Compact Brand + Optional Back */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-8 h-8 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0"
            />

            <span className={`brand-wordmark font-bold text-slate-900 truncate whitespace-nowrap leading-none ${isEssential ? 'hidden sm:inline text-base' : 'text-base sm:text-lg'}`}>
              חברימ<span className="text-[#2571AD]">.</span>ות
              <span className="hidden md:inline font-sans text-xs font-semibold text-slate-500">
                {' · '}{effectiveNiqqud ? 'אִמּוּן חָפְשִׁי' : 'אימון חופשי'}
              </span>
            </span>
          </div>

          {/* Center: Prominent "מעבר לשיחה" button ONLY when enabled remotely by Super Admin */}
          {conversationEnabled && onSwitchToChat ? (
            <button
              type="button"
              onClick={onSwitchToChat}
              aria-label={effectiveNiqqud ? 'מַעֲבָר לְשִׂיחָה' : 'מעבר לשיחה'}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>{effectiveNiqqud ? 'מַעֲבָר לְשִׂיחָה' : 'מעבר לשיחה'}</span>
            </button>
          ) : null}

          {/* End (Left in RTL): Admin/Sign-in + Identity Badge + Keyboard + Speech + Regulation + Tools */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {mode === 'member' && userProfile && (
              <button
                type="button"
                onClick={() => setToolsMenuOpen((prev) => !prev)}
                aria-label={`${activeDisplayName} · ${getFullRoleTitle(userProfile.role, effectiveNiqqud)}`}
                title={`${activeDisplayName} · ${getFullRoleTitle(userProfile.role, effectiveNiqqud)}`}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-xs transition-colors cursor-pointer shrink-0 max-w-[230px]"
              >
                <span className="font-bold text-slate-800 truncate max-w-[96px] lg:max-w-[140px]">
                  {activeDisplayName}
                </span>
                <UserRoleBadge role={userProfile.role} useNiqqud={effectiveNiqqud} />
              </button>
            )}
            {onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                aria-label={activeUserRole === 'super_admin' ? 'ניהול על ובקרה' : 'לוח ניהול ובקרה'}
                title={
                  typeof onlineUsersCount === 'number'
                    ? `${activeUserRole === 'super_admin' ? 'ניהול על ובקרה' : 'לוח ניהול ובקרה'} (${onlineUsersCount} מחוברים כעת)`
                    : activeUserRole === 'super_admin'
                      ? 'ניהול על ובקרה'
                      : 'לוח ניהול ובקרה'
                }
                className="inline-flex items-center justify-center gap-1.5 h-8 min-[360px]:h-9 sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>{activeUserRole === 'super_admin' ? 'ניהול על' : 'ניהול'}</span>
                {typeof onlineUsersCount === 'number' && onlineUsersCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 rounded-md tabular-nums leading-none">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    {onlineUsersCount}
                  </span>
                )}
              </button>
            )}
            {mode === 'guest' && onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                aria-label="כניסה לחשבון ארגוני"
                title="כניסה לחשבון ארגוני"
                className="inline-flex items-center justify-center gap-1.5 h-8 min-[360px]:h-9 sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="hidden sm:inline">כניסה</span>
              </button>
            )}
            <button
              type="button"
              onClick={keyboardBridge.toggleFloatingKeyboard}
              aria-pressed={keyboardBridge.floatingOpen}
              aria-label="מקלדת וירטואלית לכל חלון טקסט"
              title={`מקלדת לכל חלון טקסט (${keyboardBridge.statusLabel})`}
              className={`hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                keyboardBridge.floatingOpen
                  ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                  : 'bg-white hover:bg-blue-50 border-slate-200 hover:border-blue-200 text-slate-800'
              }`}
            >
              <KeyboardIcon className="w-3.5 h-3.5 shrink-0" />
              <span>מקלדת לכל חלון</span>
            </button>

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
              className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                speechEnabled
                  ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D] hover:bg-[#dff2e7]'
                  : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
              }`}
            >
              {speechEnabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {speechEnabled
                  ? effectiveNiqqud
                    ? 'הַקְרָאָה'
                    : 'הקראה'
                  : effectiveNiqqud
                    ? 'כָּבוּי'
                    : 'כבוי'}
              </span>
            </button>

            <RegulationBreakBar
              useNiqqud={effectiveNiqqud}
              onTriggerUrgent={(spokenText, displayWord, emoji) => {
                speak(spokenText, true);
                setComposerTokens((prev) =>
                  prev.length >= LIMITS.TOKEN_COUNT_MAX
                    ? prev
                    : [...prev, { word: displayWord, emoji }],
                );
                showToast(spokenText);
              }}
              onOpenSchedule={() => setScheduleOpen(true)}
            />

            {/* Consolidated Tools Popover */}
            <div ref={toolsMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={toolsMenuOpen}
                aria-label="כלים, נגישות, יומן וניהול"
                onClick={() => setToolsMenuOpen((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolsMenuOpen || sidePanelOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{effectiveNiqqud ? 'כֵּלִים' : 'כלים'}</span>
                <ChevronDown
                  className={`hidden sm:inline-block w-3.5 h-3.5 shrink-0 transition-transform ${
                    toolsMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {toolsMenuOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setToolsMenuOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px]"
                  />
                  <div
                    role="menu"
                    aria-label="תפריט כלים והגדרות"
                    className="absolute left-0 mt-2 w-72 max-w-[92vw] rounded-2xl bg-white border border-slate-200 shadow-2xl p-2 z-50 text-right space-y-1"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setA11yOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-[#2571AD] shrink-0" />
                        <span>{effectiveNiqqud ? 'נְגִישׁוּת וְנִקּוּד' : 'נגישות וניקוד'}</span>
                      </span>
                      {(isFocusMode || a11ySettings.highContrast || a11ySettings.largeText) && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#F0F7FC] text-[#173D5C]">
                          פעיל
                        </span>
                      )}
                    </button>

                    {!isFocusMode && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setScheduleOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                      >
                        <CalendarClock className="w-4 h-4 text-[#2571AD] shrink-0" />
                        <span>{effectiveNiqqud ? 'סֵדֶר יוֹם וִיזוּאָלִי' : 'סדר יום'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        keyboardBridge.toggleFloatingKeyboard();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-blue-50 transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <KeyboardIcon className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="truncate">מקלדת לכל חלון טקסט</span>
                      </span>
                      <span className="text-[10px] font-bold text-blue-700 shrink-0">
                        {keyboardBridge.floatingOpen ? 'פתוח' : 'הפעל'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setSidePanelOpen((prev) => !prev);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-[#EFF8F3] transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#2B8255] shrink-0" />
                        <span>
                          {effectiveNiqqud ? 'יַעֲדִים וְיוֹמָן' : 'יעדים ויומן'}
                        </span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] tabular-nums">
                        {entries.length}
                      </span>
                    </button>

                    {!isFocusMode && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          openHelp('symbol-board');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer text-right"
                      >
                        <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{effectiveNiqqud ? 'מַדְרִיךְ שִׁמּוּשׁ' : 'מדריך'}</span>
                      </button>
                    )}

                    {!isFocusMode && (
                      <>
                        <div className="my-1 border-t border-slate-100" />
                        <div className="px-3 pt-1 pb-0.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Shield className="w-3.5 h-3.5 text-slate-500" />
                            <span>
                              ניהול · {getManagementStatusLabel(activeUserRole, effectiveNiqqud)}
                            </span>
                          </span>
                          <span className="font-semibold text-slate-700">
                            {getFullRoleTitle(activeUserRole, effectiveNiqqud)}
                          </span>
                        </div>

                        {onOpenAdminPanel && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setToolsMenuOpen(false);
                              onOpenAdminPanel();
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer text-right"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Shield className="w-4 h-4 text-slate-800 shrink-0" />
                              <span>
                                {activeUserRole === 'super_admin'
                                  ? 'ניהול על ובקרה (הפעלת שיחה)'
                                  : 'לוח ניהול ובקרה'}
                              </span>
                            </span>
                            {typeof onlineUsersCount === 'number' && onlineUsersCount > 0 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-md tabular-nums">
                                {onlineUsersCount} מחוברים
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            setRepoOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#3B266B] hover:bg-[#F5F1FC] transition-colors cursor-pointer text-right"
                        >
                          <FolderKanban className="w-4 h-4 text-[#6847B0] shrink-0" />
                          <span>איזור המאגר</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            setAboutOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                        >
                          <HeartHandshake className="w-4 h-4 text-[#2B8255] shrink-0" />
                          <span>{effectiveNiqqud ? 'אוֹדוֹת' : 'אודות ופרטי מפתח'}</span>
                        </button>
                      </>
                    )}

                    <div className="mt-1 pt-2 border-t border-slate-100 px-2 pb-1 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-[#F0F7FC] border border-[#C5DFEF] text-[#2571AD] flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {activeDisplayName}
                            </span>
                            {mode === 'member' && userProfile && (
                              <UserRoleBadge
                                role={userProfile.role}
                                useNiqqud={effectiveNiqqud}
                                fullLabel
                              />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {userEmail ||
                              activeOrgAddress ||
                              (mode === 'member'
                                ? 'אימון אישי בחשבון ארגוני'
                                : 'אימון מקומי ללא ענן')}
                          </div>
                          {assignedDomains.length > 0 && (
                            <div className="text-[10px] text-slate-400 truncate">
                              {assignedDomains.join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>

                      {onSignOut ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            onSignOut();
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>התנתק מהמערכת</span>
                        </button>
                      ) : mode === 'guest' && onSignIn ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            onSignIn();
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>כניסה לחשבון ארגוני</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        {mode === 'member' && userProfile && (
          <div className="flex sm:hidden items-center justify-between gap-2 px-2.5 py-1 border-t border-slate-100 bg-slate-50/90">
            <span className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-slate-800">
              <User className="w-3 h-3 text-[#2571AD] shrink-0" />
              <span className="truncate">{activeDisplayName}</span>
            </span>
            <UserRoleBadge role={userProfile.role} useNiqqud={effectiveNiqqud} fullLabel />
          </div>
        )}
      </header>

      {/* Main Practice Grid — Full-Height Alignment & Optional Right Goals/History Panel */}
      <main
        className={`flex-1 min-h-0 max-w-[1680px] w-full mx-auto flex flex-col lg:flex-row items-stretch ${
          isEssential
            ? 'px-2 py-1.5 gap-1.5 overflow-hidden'
            : 'px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 gap-3 sm:gap-4 lg:min-h-[calc(100vh-116px)]'
        }`}
      >
        {/* Right Collapsible Panel (opened from Tools -> יעדים ויומן) */}
        {sidePanelOpen && (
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
                          const isPunct = isPunctuationWord(tok.word);
                          const punctLabel = isPunct
                            ? getPunctuationDisplayLabel(tok.word, effectiveNiqqud) ?? tok.word
                            : undefined;
                          return (
                            <span
                              key={`${entry.id}-${tok.word}-${idx}`}
                              title={punctLabel}
                              aria-label={punctLabel}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-xs font-semibold ${style.chipClass}`}
                            >
                              <span className={style.iconTintClass} aria-hidden="true">
                                <AacPictogram
                                  iconId={resolveIconId(tok.word)}
                                  className={isPunct ? 'w-4 h-4' : 'w-3.5 h-3.5'}
                                />
                              </span>
                              {!isPunct && (
                                <span>{getDisplayWord(tok.word, effectiveNiqqud, niqqudLookup)}</span>
                              )}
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
        )}

        {/* Zone 2 & Zone 3: Sentence Composer (2 rows on narrow screens, 1 row on md+) + Symbol Board */}
        <div className={`flex-1 min-w-0 min-h-0 flex flex-col ${isEssential ? 'gap-1.5' : 'gap-2.5 sm:gap-3'}`}>
          {/* Zone 2: Hybrid Sentence Composer + Conditional Suggestions */}
          <form
            onSubmit={handleSubmit}
            className={`bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] shrink-0 ${
              isEssential ? 'rounded-xl p-1.5 space-y-1.5' : 'rounded-2xl p-2.5 sm:p-3 space-y-2'
            }`}
          >
            <div className={`flex flex-col md:flex-row md:items-center ${isEssential ? 'gap-1.5 md:gap-2' : 'gap-2'}`}>
              <div className="w-full md:flex-1 md:min-w-0">
                <ComposerSentenceTray
                  compact
                  tokens={composerTokens}
                  useNiqqud={effectiveNiqqud}
                  niqqudLookup={niqqudLookup}
                  emptyPlaceholder={
                    effectiveNiqqud
                      ? 'בָּחֲרוּ סְמָלִים אוֹ הַקְלִידוּ מִלָּה...'
                      : 'בחרו סמלים או הקלידו מילה חופשית...'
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
                      ? 'הַקְלִידוּ מִלָּה חָפְשִׁית...'
                      : 'הקלידו מילה חופשית...',
                    ariaLabel: 'שורת המשפט והקלדה חופשית',
                    onChange: handleSyncedInputChange,
                    onKeyDown: handleManualKeyDown,
                  }}
                />
              </div>

              <div className="w-full md:w-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
                {!hasDraftContent && !clearedBackup && (
                  <button
                    type="button"
                    aria-pressed={showEmptySuggestions}
                    onClick={() => setShowEmptySuggestions((prev) => !prev)}
                    className={`inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      showEmptySuggestions
                        ? 'bg-[#F0F7FC] border-[#A8CBE2] text-[#173D5C]'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{effectiveNiqqud ? 'הַצָּעוֹת' : 'הצעות'}</span>
                  </button>
                )}

                {clearedBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposerTokens(clearedBackup.tokens);
                      setManualText(clearedBackup.manualText);
                      setClearedBackup(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{effectiveNiqqud ? 'בַּטֵּל' : 'בטל'}</span>
                  </button>
                )}

                {voiceTyping.supported && (
                  <button
                    type="button"
                    onClick={voiceTyping.toggleListening}
                    aria-pressed={voiceTyping.listening}
                    aria-label={voiceTyping.listening ? 'עצור הקלדה קולית' : 'התחל הקלדה קולית'}
                    title={voiceTyping.listening ? 'עצור הקלדה קולית' : 'הקלדה קולית במיקרופון'}
                    className={`w-10 h-10 sm:w-[44px] sm:h-[44px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                      voiceTyping.listening
                        ? 'bg-rose-600 border-rose-600 text-white animate-pulse shadow-xs'
                        : 'bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200'
                    }`}
                  >
                    {voiceTyping.listening ? (
                      <MicOff className="w-4 h-4 shrink-0" />
                    ) : (
                      <Mic className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSpeakDraft}
                  disabled={!hasDraftContent}
                  className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold cursor-pointer transition-colors whitespace-nowrap shadow-xs ${
                    isEssential
                      ? 'min-h-[40px] sm:min-h-[42px] px-3 text-xs sm:text-sm'
                      : 'min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 text-xs sm:text-sm'
                  }`}
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>
                    {effectiveNiqqud
                      ? 'הַקְרֵא מִשְׁפָּט'
                      : 'הקרא משפט'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleUndoLast}
                  disabled={!hasDraftContent}
                  aria-label="מחק אחרון"
                  title={effectiveNiqqud ? 'מְחַק אַחֲרוֹן' : 'מחק אחרון'}
                  className="w-10 h-10 sm:w-[44px] sm:h-[44px] rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 border border-slate-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <Delete className="w-4 h-4 -scale-x-100" />
                </button>

                <div ref={composerMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={composerMenuOpen}
                    aria-label="פעולות נוספות למשפט"
                    title="שמור / נקה הכל"
                    onClick={() => setComposerMenuOpen((prev) => !prev)}
                    className={`w-10 h-10 sm:w-[44px] sm:h-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      composerMenuOpen
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {composerMenuOpen && (
                    <>
                      <div
                        aria-hidden="true"
                        onClick={() => setComposerMenuOpen(false)}
                        className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px]"
                      />
                      <div
                        role="menu"
                        aria-label="פעולות משפט נוספות"
                        className="absolute left-0 mt-2 w-48 rounded-2xl bg-white border border-slate-200 shadow-2xl p-1.5 z-50 text-right space-y-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={!hasDraftContent}
                          onClick={() => {
                            setComposerMenuOpen(false);
                            commitPracticeSentence();
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[#18442D] hover:bg-[#EFF8F3] disabled:opacity-40 cursor-pointer transition-colors text-right"
                        >
                          <PenLine className="w-4 h-4 shrink-0" />
                          <span>{effectiveNiqqud ? 'שְׁמֹר / הַבָּא' : 'שמור / הבא'}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          disabled={composerTokens.length === 0 && !manualText}
                          onClick={() => {
                            setComposerMenuOpen(false);
                            if (composerTokens.length === 0 && !manualText) return;
                            setClearedBackup({ tokens: composerTokens, manualText });
                            setComposerTokens([]);
                            setManualText('');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 cursor-pointer transition-colors text-right"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>{effectiveNiqqud ? 'נַקֵּה הַכֹּל' : 'נקה הכל'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {(voiceTyping.listening || voiceTyping.voiceError) && !keyboardBridge.floatingOpen && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold bg-rose-50 border-rose-200 text-rose-900">
                <span>
                  {voiceTyping.voiceError
                    ? voiceTyping.voiceError
                    : voiceTyping.interimText
                      ? `מזהה דיבור: ${voiceTyping.interimText}`
                      : 'מאזין בעברית... דברו כעת'}
                </span>
                <button
                  type="button"
                  onClick={
                    voiceTyping.voiceError
                      ? voiceTyping.clearVoiceError
                      : voiceTyping.toggleListening
                  }
                  className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer shrink-0"
                >
                  {voiceTyping.voiceError ? 'סגור' : 'עצור'}
                </button>
              </div>
            )}

            {(hasDraftContent || showEmptySuggestions) && (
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
            )}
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

      {!isEssential && (
        <footer className="border-t border-slate-200/80 bg-white/80 shrink-0">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <LicenseBadges compact />
            <span className="text-[11px] text-slate-400">
              {conversationEnabled
                ? mode === 'guest'
                  ? 'מצב שיחה מאופשר מרחוק — ניתן לעבור לשיחה לאחר התחברות'
                  : 'מצב תרגול אישי · ניתן לעבור לשיחה מהסרגל העליון'
                : mode === 'guest'
                  ? 'מצב אימון והקראה אישי'
                  : 'מצב אימון ותרגול אישי'}
            </span>
          </div>
        </footer>
      )}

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
        conversationEnabled={conversationEnabled}
        onClose={() => setHelpOpen(false)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenGuide={() => openHelp('symbol-board')}
      />

      <ExternalKeyboardOverlay
        bridge={keyboardBridge}
        voiceTyping={voiceTyping}
        composerTokens={composerTokens}
        manualText={manualText}
        syncedTextInputValue={syncedTextInputValue}
        effectiveNiqqud={effectiveNiqqud}
        niqqudLookup={niqqudLookup}
        customSymbols={mergedCustomSymbols}
        speechEnabled={speechEnabled}
        onToggleSpeech={() => {
          const next = toggleSpeech();
          showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית הושתקה');
        }}
        onSelectSymbol={handleSelectSymbol}
        onPreviewSpeak={(word) => speak(word, true)}
        onSelectFamily={(label) => speak(label)}
        onSyncedInputChange={handleSyncedInputChange}
        onUndoLast={handleUndoLast}
        onClearDraft={() => {
          setComposerTokens([]);
          setManualText('');
        }}
        onReorderTokens={setComposerTokens}
        onRemoveToken={(idx) =>
          setComposerTokens((prev) => prev.filter((_, i) => i !== idx))
        }
        onCopyCurrentPhrase={handleCopyExternalKeyboardPhrase}
        onSendCurrentPhrase={() => void handleSendToExternalKeyboard()}
        onOpenAccessibility={() => setA11yOpen(true)}
      />
    </div>
  );
}
