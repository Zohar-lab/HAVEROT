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
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  Delete,
  ExternalLink,
  FolderKanban,
  Hand,
  HeartHandshake,
  Link2,
  LogIn,
  MoreVertical,
  PauseCircle,
  PenLine,
  Plus,
  RefreshCw,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  User,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import { getPunctuationDisplayLabel, isPunctuationWord } from '../data/punctuation';
import {
  resolveChipStyle,
  resolveIconId,
  SYMBOL_FAMILIES,
  textToTokens,
  WORD_TO_EMOJI,
} from '../data/symbols';
import { getDisplaySentence, getDisplayWord } from '../data/symbolNiqqud';
import {
  resolveUseNiqqud,
  useAccessibilitySettings,
} from '../hooks/useAccessibilitySettings';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import { stopSpeech, useHebrewSpeech } from '../hooks/useHebrewSpeech';
import { detectTextSpam } from '../lib/antiFlood';
import {
  buildNiqqudLookup,
  formatSyncedTextInputValue,
  reconcileSyncedTextEdit,
  removeLastSyncedUnit,
  reorderComposerTokens,
} from '../lib/composerSync';
import { joinSentenceWithPrepositions } from '../lib/hebrewSentenceJoiner';
import {
  buildDemoRoomUrl,
  clearDemoRoomState,
  DEMO_HABIT_UID,
  DEMO_PRESENCE_TTL_MS,
  DEMO_SIM_BOT_ID,
  formatDemoTime,
  generateDemoRoomCode,
  getDemoChannelName,
  loadDemoCustomSymbols,
  loadDemoRoomState,
  mergeDemoIncidents,
  mergeDemoMessages,
  normalizeDemoRoomCode,
  pickSimulatedPartnerReply,
  saveDemoCustomSymbols,
  saveDemoRoomState,
  type DemoChannelPacket,
  type DemoIncident,
  type DemoMessage,
  type DemoParticipant,
  type DemoRole,
  type DemoRoomState,
} from '../lib/demoRoomEngine';
import { useLocalRepositoryStore } from '../lib/localRepositoryStore';
import {
  buildSafeExcerpt,
  DEFAULT_BLOCKED_WORDS,
  findBlockedMatches,
} from '../lib/moderation';
import {
  clearLearnedHabits,
  getSentenceSuggestions,
  hasLearnedHabits,
  isManualTextPrefix,
  learnFromSentWords,
  type SentenceSuggestion,
} from '../lib/sentenceCompleter';
import { LIMITS } from '../lib/validation';
import type { CustomSymbolDoc, RoomDoc, SymbolToken, UserRole } from '../types';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { AccessibilityModal } from './AccessibilityModal';
import { ComposerSentenceTray } from './ComposerSentenceTray';
import { DemoRoomModal } from './DemoRoomModal';
import { HelpGuideModal } from './HelpGuideModal';
import { LessonTemplatesModal, type ExtraTemplatePhrase } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { MeetingControlBar, type RoomDrawerTab } from './MeetingControlBar';
import { QuickChatRepliesBar } from './QuickChatRepliesBar';
import { RegulationBreakBar } from './RegulationBreakBar';
import { RepositoryPortalModal } from './RepositoryPortalModal';
import { SafeExitButton } from './SafeExitButton';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';
import { VisualScheduleModal } from './VisualScheduleModal';
import {
  getFullRoleTitle,
  getManagementStatusLabel,
  ModeToggleSwitch,
} from './WorkspaceHeaderMenus';

const DEMO_EMOJI_PRESETS = [
  '⭐', '🌟', '🎉', '🎨', '🎵', '⚽', '🎲', '📚',
  '🧪', '🌱', '🐶', '🐱', '🍎', '🍕', '🍦', '🚌',
  '🏠', '🏫', '💻', '🎧', '🧩', '🧸', '❤️', '🙏',
];

const DEMO_RATE_LIMIT_MS = 1_500;

interface DemoWorkspaceProps {
  initialRoomCode?: string;
  initialRole?: DemoRole;
  onBack: () => void;
  onOpenPractice?: () => void;
  onSignIn?: () => void;
}

function makeTabId(): string {
  return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false);
  }
  return Promise.resolve(false);
}

export function DemoWorkspace({
  initialRoomCode,
  initialRole = 'student',
  onBack,
  onOpenPractice,
  onSignIn,
}: DemoWorkspaceProps) {
  const tabIdRef = useRef<string>(makeTabId());
  const [roomCode, setRoomCode] = useState<string>(() => {
    const clean = normalizeDemoRoomCode(initialRoomCode);
    return clean.length >= 3 ? clean : generateDemoRoomCode();
  });
  const [role, setRole] = useState<DemoRole>(initialRole);
  const [roomState, setRoomState] = useState<DemoRoomState>(() =>
    loadDemoRoomState(initialRoomCode || roomCode),
  );
  const [customSymbols, setCustomSymbols] = useState<CustomSymbolDoc[]>(() =>
    loadDemoCustomSymbols(),
  );
  const [remoteParticipants, setRemoteParticipants] = useState<Record<string, DemoParticipant>>({});
  const [myHandRaised, setMyHandRaised] = useState(false);

  const [composerTokens, setComposerTokens] = useState<SymbolToken[]>([]);
  const [manualText, setManualText] = useState('');
  const [habitVersion, setHabitVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [composerMenuOpen, setComposerMenuOpen] = useState(false);
  const [showEmptySuggestions, setShowEmptySuggestions] = useState(false);
  const [clearedBackup, setClearedBackup] = useState<{
    tokens: SymbolToken[];
    manualText: string;
  } | null>(null);
  useEffect(() => {
    if (!clearedBackup) return;
    const id = window.setTimeout(() => setClearedBackup(null), 6500);
    return () => window.clearTimeout(id);
  }, [clearedBackup]);
  const [safetyNotice, setSafetyNotice] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState(roomCode);
  const [editingCode, setEditingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<RoomDrawerTab>('participants');
  const [a11yOpen, setA11yOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [repoOpen, setRepoOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const localRepo = useLocalRepositoryStore();

  // Local custom symbol creation modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customWord, setCustomWord] = useState('');
  const [customNiqqud, setCustomNiqqud] = useState('');
  const [customEmoji, setCustomEmoji] = useState('⭐');
  const [customFamily, setCustomFamily] = useState('custom');
  const [customError, setCustomError] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastSendAtRef = useRef<number>(0);
  const simReplyTimerRef = useRef<number | null>(null);
  const stateRef = useRef<DemoRoomState>(roomState);
  stateRef.current = roomState;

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

  const { settings: a11ySettings } = useAccessibilitySettings();
  const { isEssential, isDesktop } = useDeviceProfile();
  const [mobilePane, setMobilePane] = useState<'board' | 'chat'>('board');
  const isStudent = role === 'student';
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, isStudent);
  const isFocusMode = a11ySettings.focusMode;
  const { speechEnabled, toggleSpeech, speak, speakTokens } = useHebrewSpeech();

  const myDisplayName = isStudent ? 'תלמיד (אני)' : 'מורה (אני)';
  const otherRole: DemoRole = isStudent ? 'teacher' : 'student';
  const otherTabUrl = useMemo(() => buildDemoRoomUrl(roomCode, otherRole), [roomCode, otherRole]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!safetyNotice) return;
    const id = window.setTimeout(() => setSafetyNotice(null), 6500);
    return () => window.clearTimeout(id);
  }, [safetyNotice]);

  // Keep URL query synced gently so refreshing preserves the demo room without requiring login
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('demo', roomCode);
      url.searchParams.set('role', role);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors inside restricted frames
    }
  }, [roomCode, role]);

  // Build active participants list
  const participants = useMemo<DemoParticipant[]>(() => {
    const now = Date.now();
    const list: DemoParticipant[] = [
      {
        id: tabIdRef.current,
        displayName: myDisplayName,
        role,
        handRaised: myHandRaised,
        lastSeenAtMs: now,
      },
    ];
    const remoteList = Object.values(remoteParticipants).filter(
      (p) => p.id !== tabIdRef.current && now - p.lastSeenAtMs <= DEMO_PRESENCE_TTL_MS,
    );
    list.push(...remoteList);

    // Show simulated partner when enabled and no real second tab is present
    if (roomState.simPartnerEnabled && remoteList.length === 0) {
      list.push({
        id: DEMO_SIM_BOT_ID,
        displayName: isStudent ? 'מורה מדומה' : 'תלמיד מדומה',
        role: otherRole,
        handRaised: false,
        lastSeenAtMs: now,
        isSimulated: true,
      });
    }
    return list;
  }, [myDisplayName, role, myHandRaised, remoteParticipants, roomState.simPartnerEnabled, isStudent, otherRole]);

  const raisedHandsCount = useMemo(
    () => participants.filter((p) => p.handRaised).length,
    [participants],
  );

  const hasLiveRemotePeer = useMemo(() => {
    const now = Date.now();
    return Object.values(remoteParticipants).some(
      (p) => p.id !== tabIdRef.current && now - p.lastSeenAtMs <= DEMO_PRESENCE_TTL_MS,
    );
  }, [remoteParticipants]);

  const postPacket = useCallback((packet: DemoChannelPacket) => {
    try {
      channelRef.current?.postMessage(packet);
    } catch {
      // Ignore closed channel
    }
  }, []);

  const broadcastPresence = useCallback(
    (handRaisedOverride?: boolean) => {
      postPacket({
        type: 'presence',
        fromTabId: tabIdRef.current,
        participant: {
          id: tabIdRef.current,
          displayName: role === 'teacher' ? 'מורה (לשונית אחרת)' : 'תלמיד (לשונית אחרת)',
          role,
          handRaised: typeof handRaisedOverride === 'boolean' ? handRaisedOverride : myHandRaised,
          lastSeenAtMs: Date.now(),
        },
      });
    },
    [postPacket, role, myHandRaised],
  );

  const commitRoomState = useCallback(
    (updater: (prev: DemoRoomState) => DemoRoomState, shouldBroadcast = true) => {
      setRoomState((prev) => {
        const next = updater(prev);
        saveDemoRoomState(next);
        if (shouldBroadcast) {
          postPacket({ type: 'sync_state', state: next, fromTabId: tabIdRef.current });
        }
        return next;
      });
    },
    [postPacket],
  );

  // Open & manage BroadcastChannel for current demo roomCode
  useEffect(() => {
    const loaded = loadDemoRoomState(roomCode);
    setRoomState(loaded);
    setCodeInput(roomCode);
    setRemoteParticipants({});
    setMyHandRaised(false);

    if (typeof BroadcastChannel === 'undefined') {
      return undefined;
    }

    const ch = new BroadcastChannel(getDemoChannelName(roomCode));
    channelRef.current = ch;

    ch.onmessage = (event: MessageEvent<DemoChannelPacket>) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || data.fromTabId === tabIdRef.current) return;

      if (data.type === 'sync_state' && data.state?.roomCode === roomCode) {
        setRoomState((prev) => {
          const merged: DemoRoomState = {
            roomCode,
            chatPaused:
              data.state.updatedAtMs >= prev.updatedAtMs ? data.state.chatPaused : prev.chatPaused,
            simPartnerEnabled:
              data.state.updatedAtMs >= prev.updatedAtMs
                ? data.state.simPartnerEnabled
                : prev.simPartnerEnabled,
            updatedAtMs: Math.max(prev.updatedAtMs, data.state.updatedAtMs),
            messages: mergeDemoMessages(prev.messages, data.state.messages),
            incidents: mergeDemoIncidents(prev.incidents, data.state.incidents),
          };
          saveDemoRoomState(merged);
          return merged;
        });
      } else if (data.type === 'presence' && data.participant) {
        setRemoteParticipants((prev) => ({
          ...prev,
          [data.participant.id]: { ...data.participant, lastSeenAtMs: Date.now() },
        }));
      } else if (data.type === 'ping_presence') {
        ch.postMessage({
          type: 'presence',
          fromTabId: tabIdRef.current,
          participant: {
            id: tabIdRef.current,
            displayName: role === 'teacher' ? 'מורה (לשונית אחרת)' : 'תלמיד (לשונית אחרת)',
            role,
            handRaised: myHandRaised,
            lastSeenAtMs: Date.now(),
          },
        } satisfies DemoChannelPacket);
        ch.postMessage({
          type: 'sync_state',
          state: stateRef.current,
          fromTabId: tabIdRef.current,
        } satisfies DemoChannelPacket);
      } else if (data.type === 'leave') {
        setRemoteParticipants((prev) => {
          const copy = { ...prev };
          delete copy[data.participantId];
          return copy;
        });
      } else if (data.type === 'custom_symbols_updated' && Array.isArray(data.symbols)) {
        setCustomSymbols(data.symbols);
        saveDemoCustomSymbols(data.symbols);
      } else if (data.type === 'reset_room') {
        const empty = clearDemoRoomState(roomCode);
        setRoomState(empty);
        setSafetyNotice(null);
      }
    };

    // Announce presence & request sync from any already-open tab in the same room
    ch.postMessage({ type: 'ping_presence', fromTabId: tabIdRef.current } satisfies DemoChannelPacket);
    ch.postMessage({
      type: 'presence',
      fromTabId: tabIdRef.current,
      participant: {
        id: tabIdRef.current,
        displayName: role === 'teacher' ? 'מורה (לשונית אחרת)' : 'תלמיד (לשונית אחרת)',
        role,
        handRaised: false,
        lastSeenAtMs: Date.now(),
      },
    } satisfies DemoChannelPacket);

    const heartbeat = window.setInterval(() => {
      const now = Date.now();
      setRemoteParticipants((prev) => {
        let changed = false;
        const next: Record<string, DemoParticipant> = {};
        for (const [id, p] of Object.entries(prev)) {
          if (now - p.lastSeenAtMs <= DEMO_PRESENCE_TTL_MS) {
            next[id] = p;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      ch.postMessage({
        type: 'presence',
        fromTabId: tabIdRef.current,
        participant: {
          id: tabIdRef.current,
          displayName: role === 'teacher' ? 'מורה (לשונית אחרת)' : 'תלמיד (לשונית אחרת)',
          role,
          handRaised: myHandRaised,
          lastSeenAtMs: now,
        },
      } satisfies DemoChannelPacket);
    }, 5_000);

    const onBeforeUnload = () => {
      try {
        ch.postMessage({
          type: 'leave',
          participantId: tabIdRef.current,
          fromTabId: tabIdRef.current,
        } satisfies DemoChannelPacket);
      } catch {
        // Ignore
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.clearInterval(heartbeat);
      if (simReplyTimerRef.current) {
        window.clearTimeout(simReplyTimerRef.current);
        simReplyTimerRef.current = null;
      }
      onBeforeUnload();
      ch.close();
      channelRef.current = null;
    };
    // Intentionally reconnect channel on roomCode change only; role/hand updates broadcast separately
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode]);

  // Re-broadcast presence whenever role or raised hand changes
  useEffect(() => {
    broadcastPresence();
  }, [role, myHandRaised, broadcastPresence]);

  // Keep storage listener active for cross-tab fallback when BroadcastChannel isn't available
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === `kesher_demo_room_v1_${roomCode}` && e.newValue) {
        const refreshed = loadDemoRoomState(roomCode);
        setRoomState(refreshed);
      } else if (e.key === 'kesher_demo_custom_symbols_v1') {
        setCustomSymbols(loadDemoCustomSymbols());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [roomCode]);

  // Scroll to newest message smoothly
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [roomState.messages.length]);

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

  const demoEffectiveRole: UserRole =
    localRepo.state.activeSimulatedRole !== 'student'
      ? localRepo.state.activeSimulatedRole
      : role;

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

  const composerWords = useMemo(() => composerTokens.map((t) => t.word), [composerTokens]);
  const hasDraftContent = composerTokens.length > 0 || manualText.trim().length > 0;
  const isPrefixTyping = isManualTextPrefix(manualText);
  const extraDictWords = useMemo(() => mergedCustomSymbols.map((s) => s.word), [mergedCustomSymbols]);

  const sentenceSuggestions = useMemo(
    () =>
      getSentenceSuggestions({
        uid: DEMO_HABIT_UID,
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
    () => hasLearnedHabits(DEMO_HABIT_UID),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habitVersion, roomState.messages.length],
  );

  const demoRoomDoc = useMemo<RoomDoc>(
    () => ({
      roomId: `demo-${roomCode}`,
      type: 'lan_pair',
      title: `הדגמה מקומית · ${roomCode}`,
      createdBy: tabIdRef.current,
      participantIds: participants.map((p) => p.id),
      lastMessageText: roomState.messages[roomState.messages.length - 1]?.text ?? '',
      lastMessageSenderId: roomState.messages[roomState.messages.length - 1]?.senderId ?? '',
      status: 'active',
      stationCode: roomCode,
      chatPaused: roomState.chatPaused,
    }),
    [roomCode, participants, roomState.messages, roomState.chatPaused],
  );

  const openHelp = (topic?: HelpTopicId) => {
    setHelpTopic(topic ?? null);
    setHelpOpen(true);
  };

  const handleSelectSymbol = useCallback(
    (token: SymbolToken) => {
      if (isStudent && roomState.chatPaused) {
        showToast('המורה הקפיא את הכתיבה לרגע');
        return;
      }
      setComposerTokens((prev) => {
        if (prev.length >= LIMITS.TOKEN_COUNT_MAX) {
          showToast('ניתן לשלב עד 20 סמלים במשפט אחד');
          return prev;
        }
        return [...prev, token];
      });
      speak(token.word);
    },
    [isStudent, roomState.chatPaused, showToast, speak],
  );

  const recordLocalIncident = useCallback(
    (incident: Omit<DemoIncident, 'id' | 'createdAtMs' | 'timeLabel'>) => {
      const now = Date.now();
      const full: DemoIncident = {
        ...incident,
        id: `inc_${now}_${Math.random().toString(36).slice(2, 6)}`,
        createdAtMs: now,
        timeLabel: formatDemoTime(now),
      };
      commitRoomState((prev) => ({
        ...prev,
        updatedAtMs: now,
        incidents: [full, ...prev.incidents].slice(0, 40),
      }));
    },
    [commitRoomState],
  );

  const scheduleSimulatedReply = useCallback(
    (sourceText: string) => {
      if (!stateRef.current.simPartnerEnabled || hasLiveRemotePeer) return;
      if (simReplyTimerRef.current) {
        window.clearTimeout(simReplyTimerRef.current);
      }
      simReplyTimerRef.current = window.setTimeout(() => {
        if (!stateRef.current.simPartnerEnabled) return;
        const reply = pickSimulatedPartnerReply(sourceText, role);
        const now = Date.now();
        const botMsg: DemoMessage = {
          id: `msg_sim_${now}_${Math.random().toString(36).slice(2, 6)}`,
          roomCode,
          senderId: DEMO_SIM_BOT_ID,
          senderName: role === 'student' ? 'מורה מדומה' : 'תלמיד מדומה',
          senderRole: role === 'student' ? 'teacher' : 'student',
          text: reply.text,
          tokens: reply.tokens,
          createdAtMs: now,
          timeLabel: formatDemoTime(now),
          isSimulated: true,
        };
        commitRoomState((prev) => ({
          ...prev,
          updatedAtMs: now,
          messages: mergeDemoMessages(prev.messages, [botMsg]),
        }));
        speak(reply.text);
      }, 850);
    },
    [hasLiveRemotePeer, role, roomCode, commitRoomState, speak],
  );

  const sendMessage = useCallback(
    (overrideText?: string, overrideTokens?: SymbolToken[]) => {
      if (isStudent && roomState.chatPaused) {
        showToast('המורה הקפיא את הכתיבה כרגע. אפשר להרים יד!');
        return;
      }

      const trimmedManual = (overrideText ?? manualText).trim();
      const baseTokens = overrideTokens ?? (overrideText ? textToTokens(overrideText) : composerTokens);
      const extraTokens: SymbolToken[] =
        !overrideText && trimmedManual
          ? trimmedManual
              .split(/\s+/)
              .filter(Boolean)
              .map((w) => ({
                word: w.slice(0, LIMITS.TOKEN_WORD_MAX),
                emoji: WORD_TO_EMOJI.get(w) || '💬',
              }))
          : [];

      const combinedTokens = (overrideText ? baseTokens : [...baseTokens, ...extraTokens]).slice(
        0,
        LIMITS.TOKEN_COUNT_MAX,
      );
      const fullText = (
        overrideText
          ? overrideText
          : joinSentenceWithPrepositions(combinedTokens, false)
      ).trim();

      if (!fullText) {
        showToast(effectiveNiqqud ? 'בַּחֲרוּ סֵמֶל אוֹ הַקְלִידוּ מִלָּה' : 'בחרו סמל או הקלידו מילה');
        return;
      }

      const now = Date.now();
      // Local rate-limit check (gentle demo cadence)
      if (now - lastSendAtRef.current < DEMO_RATE_LIMIT_MS) {
        const msg = 'מנגנון בקרת קצב: המתן שנייה בין שליחה לשליחה (הודגמה הגנת הצפה).';
        setSafetyNotice(msg);
        recordLocalIncident({
          kind: 'rate_limit',
          senderName: myDisplayName,
          senderRole: role,
          reason: 'שליחה מהירה מדי ברצף — נבלמה בהדגמה למניעת הצפה',
          excerpt: buildSafeExcerpt(fullText),
          matchedWords: [],
        });
        return;
      }

      // Local spam check reusing shared antiFlood engine
      const spam = detectTextSpam(fullText, 'submit');
      if (spam.isSpam) {
        const msg = `הגנת הצפת תווים: ${spam.reason}. נא לשלוח משפט ברור.`;
        setSafetyNotice(msg);
        recordLocalIncident({
          kind: 'spam',
          senderName: myDisplayName,
          senderRole: role,
          reason: spam.reason,
          excerpt: buildSafeExcerpt(fullText),
          matchedWords: [],
        });
        return;
      }

      // Local content moderation check reusing shared moderation engine
      const matchedWords = findBlockedMatches(fullText, DEFAULT_BLOCKED_WORDS);
      if (matchedWords.length > 0) {
        const msg = `בקרת בטיחות בהדגמה: זוהתה מילה לא מתאימה (${matchedWords.join(', ')}). ההודעה נחסמה מקומית ותועדה ביומן המארח בלבד.`;
        setSafetyNotice(msg);
        recordLocalIncident({
          kind: 'moderation',
          senderName: myDisplayName,
          senderRole: role,
          reason: `זוהתה מילה מסוננת (${matchedWords.join(', ')})`,
          excerpt: buildSafeExcerpt(fullText),
          matchedWords,
        });
        showToast('הודעה נחסמה ע״י בקרת הבטיחות המקומית');
        return;
      }

      lastSendAtRef.current = now;
      setSafetyNotice(null);

      const newMsg: DemoMessage = {
        id: `msg_${now}_${Math.random().toString(36).slice(2, 7)}`,
        roomCode,
        senderId: tabIdRef.current,
        senderName: isStudent ? 'תלמיד' : 'מורה',
        senderRole: role,
        text: fullText,
        tokens: combinedTokens,
        createdAtMs: now,
        timeLabel: formatDemoTime(now),
      };

      commitRoomState((prev) => ({
        ...prev,
        updatedAtMs: now,
        messages: mergeDemoMessages(prev.messages, [newMsg]),
      }));

      if (!overrideText) {
        setComposerTokens([]);
        setManualText('');
      }
      speak(fullText);

      learnFromSentWords(DEMO_HABIT_UID, fullText.split(/\s+/), []);
      setHabitVersion((v) => v + 1);
      scheduleSimulatedReply(fullText);
    },
    [
      isStudent,
      roomState.chatPaused,
      manualText,
      composerTokens,
      effectiveNiqqud,
      showToast,
      recordLocalIncident,
      myDisplayName,
      role,
      roomCode,
      commitRoomState,
      speak,
      scheduleSimulatedReply,
    ],
  );

  const handleQuickGreet = () => {
    sendMessage('שלום!', [{ word: 'שלום', emoji: '👋' }]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage();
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
      sendMessage();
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

  const handleCopyCode = async () => {
    const ok = await copyTextSafely(roomCode);
    if (ok) {
      setCopiedCode(true);
      showToast(`קוד החדר הועתק: ${roomCode}`);
      window.setTimeout(() => setCopiedCode(false), 1600);
    }
  };

  const handleCopyInviteLink = async () => {
    const ok = await copyTextSafely(buildDemoRoomUrl(roomCode, otherRole));
    if (ok) {
      showToast('קישור ההדגמה הועתק ללוח');
    }
  };

  const handleJoinCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeDemoRoomCode(codeInput);
    if (cleaned.length < 3) {
      showToast('הזינו קוד חדר בן 3–8 תווים באנגלית או מספרים');
      return;
    }
    setRoomCode(cleaned);
    setEditingCode(false);
    showToast(`עברתם לחדר ההדגמה ${cleaned}`);
  };

  const handleResetRoom = () => {
    if (simReplyTimerRef.current) {
      window.clearTimeout(simReplyTimerRef.current);
      simReplyTimerRef.current = null;
    }
    const empty = clearDemoRoomState(roomCode);
    setRoomState(empty);
    setSafetyNotice(null);
    clearLearnedHabits(DEMO_HABIT_UID);
    setHabitVersion((v) => v + 1);
    postPacket({ type: 'reset_room', fromTabId: tabIdRef.current, updatedAtMs: Date.now() });
    showToast('חדר ההדגמה אופס');
  };

  const handleToggleChatPaused = () => {
    const nextPaused = !roomState.chatPaused;
    commitRoomState((prev) => ({
      ...prev,
      chatPaused: nextPaused,
      updatedAtMs: Date.now(),
    }));
    showToast(nextPaused ? 'כתיבת תלמיד הוקפאה להדגמה' : 'כתיבת תלמיד חודשה');
  };

  const handleToggleSimPartner = () => {
    const nextVal = !roomState.simPartnerEnabled;
    commitRoomState((prev) => ({
      ...prev,
      simPartnerEnabled: nextVal,
      updatedAtMs: Date.now(),
    }));
    showToast(nextVal ? 'בן־שיח מדומה הופעל' : 'בן־שיח מדומה כבוי');
  };

  const handleAddLocalCustomSymbol = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customWord.trim();
    if (!trimmed) {
      setCustomError('יש להזין מילה או ביטוי קצר לסמל.');
      return;
    }
    const newSym: CustomSymbolDoc = {
      id: `demo_sym_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word: trimmed.slice(0, LIMITS.CUSTOM_SYMBOL_WORD_MAX),
      niqqudWord: customNiqqud.trim().slice(0, LIMITS.CUSTOM_SYMBOL_NIQQUD_MAX),
      emoji: customEmoji || '⭐',
      familyId: customFamily,
      domain: 'local-demo',
      createdBy: tabIdRef.current,
    };
    const next = [newSym, ...customSymbols].slice(0, 60);
    setCustomSymbols(next);
    saveDemoCustomSymbols(next);
    postPacket({
      type: 'custom_symbols_updated',
      symbols: next,
      fromTabId: tabIdRef.current,
    });
    setCustomModalOpen(false);
    setCustomWord('');
    setCustomNiqqud('');
    setCustomEmoji('⭐');
    setCustomFamily('custom');
    setCustomError(null);
    showToast(`הסמל "${newSym.word}" נוסף למילון ההדגמה המקומי`);
  };

  const handleDeleteLocalCustomSymbol = (symbolId: string) => {
    if (symbolId.startsWith('repo_')) {
      showToast('סמלים מהמאגר מנוהלים מתוך איזור המאגר');
      return;
    }
    const next = customSymbols.filter((s) => s.id !== symbolId);
    setCustomSymbols(next);
    saveDemoCustomSymbols(next);
    postPacket({
      type: 'custom_symbols_updated',
      symbols: next,
      fromTabId: tabIdRef.current,
    });
    showToast('הסמל האישי הוסר מההדגמה');
  };

  const handleLeave = () => {
    stopSpeech();
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('demo');
        url.searchParams.delete('role');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore
      }
    }
    onBack();
  };

  const openDrawer = (tab: RoomDrawerTab) => {
    setRoomModalTab(tab);
    setRoomModalOpen(true);
  };

  return (
    <div
      dir="rtl"
      className={`${
        isEssential ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      } bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]`}
    >
      {/* Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 pt-[env(safe-area-inset-top)] shrink-0">
        <div
          className={`max-w-[1680px] mx-auto flex items-center justify-between ${
            isEssential ? 'px-2 h-12 gap-1.5' : 'px-3 sm:px-5 lg:px-6 h-14 gap-2 sm:gap-3'
          }`}
        >
          {/* Start (Right in RTL): Back + Compact Brand */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={handleLeave}
              aria-label="חזרה למסך הכניסה"
              className="inline-flex items-center justify-center gap-1 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{effectiveNiqqud ? 'חֲזָרָה' : 'חזרה'}</span>
            </button>

            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-8 h-8 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0 hidden sm:block"
            />

            <span className={`brand-wordmark font-bold text-slate-900 truncate whitespace-nowrap leading-none ${isEssential ? 'hidden sm:inline text-base' : 'text-base sm:text-lg'}`}>
              חברימ<span className="text-[#2571AD]">.</span>ות
              <span className="hidden md:inline font-sans text-xs font-semibold text-slate-500">
                {' · '}{effectiveNiqqud ? 'הַדְגָּמָה' : 'הדגמה'}
              </span>
            </span>
          </div>

          {/* Center: Prominent Practice <-> Chat Switcher */}
          <ModeToggleSwitch
            activeMode="chat"
            useNiqqud={effectiveNiqqud}
            onSelectPractice={() => {
              stopSpeech();
              onOpenPractice?.();
            }}
          />

          {/* End (Left in RTL): Role Toggle + Speech + Regulation Popover + Tools Popover + Safe Exit */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Role Toggle (Student / Teacher) */}
            <div
              role="group"
              aria-label="החלפת תפקיד בהדגמה"
              className="hidden md:inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
            >
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  role === 'student'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                תלמיד
              </button>
              <button
                type="button"
                onClick={() => setRole('teacher')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  role === 'teacher'
                    ? 'bg-white text-[#173D5C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                מורה
              </button>
            </div>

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
                if (isStudent && roomState.chatPaused) {
                  speak(spokenText, true);
                  showToast(spokenText);
                  return;
                }
                sendMessage(spokenText, [{ word: displayWord, emoji }]);
              }}
              onOpenSchedule={() => setScheduleOpen(true)}
            />

            {/* Consolidated Tools, Management & User Popover */}
            <div ref={toolsMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={toolsMenuOpen}
                aria-label="כלים, נגישות, ניהול ופרטי הדגמה"
                onClick={() => setToolsMenuOpen((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolsMenuOpen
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
                    aria-label="תפריט כלים, ניהול והדגמה"
                    className="absolute left-0 mt-2 w-72 max-w-[92vw] rounded-2xl bg-white border border-slate-200 shadow-2xl p-2 z-50 text-right space-y-1 max-h-[82vh] overflow-y-auto workspace-scroll"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setA11yOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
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
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            setScheduleOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                        >
                          <CalendarClock className="w-4 h-4 text-[#2571AD] shrink-0" />
                          <span>{effectiveNiqqud ? 'סֵדֶר יוֹם' : 'סדר יום'}</span>
                        </button>

                        <a
                          href={otherTabUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setToolsMenuOpen(false)}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#18442D] hover:bg-[#EFF8F3] transition-colors text-right"
                        >
                          <ExternalLink className="w-4 h-4 text-[#2B8255] shrink-0" />
                          <span>פתח חלון שני ({otherRole === 'teacher' ? 'מורה' : 'תלמיד'})</span>
                        </a>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            openHelp('demo-mode');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer text-right"
                        >
                          <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>מדריך הדגמה</span>
                        </button>
                      </>
                    )}

                    <div className="my-1 border-t border-slate-100" />
                    <div className="px-3 pt-1 pb-0.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Shield className="w-3.5 h-3.5 text-slate-500" />
                        <span>
                          ניהול · {getManagementStatusLabel(demoEffectiveRole, effectiveNiqqud)}
                        </span>
                      </span>
                      <span className="font-semibold text-slate-700">
                        {getFullRoleTitle(demoEffectiveRole, effectiveNiqqud)}
                      </span>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        openDrawer('host');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                    >
                      <Shield className="w-4 h-4 text-slate-700 shrink-0" />
                      <span>לוח ניהול ובקרה</span>
                    </button>

                    {!isFocusMode && (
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
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        void handleCopyInviteLink();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                    >
                      <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>{effectiveNiqqud ? 'הַעְתֵּק קִשּׁוּר' : 'העתק קישור'}</span>
                    </button>

                    {!isFocusMode && (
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
                    )}

                    <div className="mt-1 pt-2 border-t border-slate-100 px-2 pb-1 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-[#F0F7FC] border border-[#C5DFEF] text-[#2571AD] flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {myDisplayName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            חדר {roomCode} ·{' '}
                            {hasLiveRemotePeer ? 'מסונכרן עם לשונית שנייה' : 'ללא ענן · הדגמה מקומית'}
                          </div>
                        </div>
                      </div>

                      {onSignIn && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            stopSpeech();
                            onSignIn();
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>כניסה לחשבון ארגוני</span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <SafeExitButton
              isStudent={isStudent}
              canEndAndWipe={!isStudent}
              useNiqqud={effectiveNiqqud}
              onLeave={handleLeave}
              onEndAndWipe={handleResetRoom}
            />
          </div>
        </div>
      </header>

      {/* Main Split Workspace — Full-Height 30-35% Right Chat / 65-70% Left Composer + Symbol Board; Tabbed on compact/tablet prioritizing Board above fold */}
      <main
        className={`flex-1 min-h-0 max-w-[1680px] w-full mx-auto flex flex-col lg:flex-row items-stretch ${
          isEssential
            ? 'px-2 py-1.5 gap-1.5 overflow-hidden'
            : 'px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 gap-3 sm:gap-4 lg:min-h-[calc(100vh-116px)]'
        }`}
      >
        {/* Compact/Tablet Segmented Pane Switcher (default: board & composer immediately above fold) */}
        {!isDesktop && (
          <div
            role="tablist"
            aria-label="מעבר בין לוח סמלים לשיחה"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/75 border border-slate-200 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'board'}
              onClick={() => setMobilePane('board')}
              className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mobilePane === 'board'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2571AD]" />
              <span>{effectiveNiqqud ? 'לוּחַ וְדִבּוּר' : 'לוח ודיבור'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === 'chat'}
              onClick={() => setMobilePane('chat')}
              className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mobilePane === 'chat'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#2B8255]" />
              <span>{effectiveNiqqud ? 'שִׂיחָה' : 'שיחה'}</span>
              {roomState.messages.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold tabular-nums leading-none">
                  {roomState.messages.length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Right Narrow Chat Panel (30-35%) */}
        <section
          className={`${
            !isDesktop && mobilePane !== 'chat' ? 'hidden' : 'flex'
          } w-full lg:w-[32%] lg:min-w-[300px] lg:max-w-[420px] ${
            !isDesktop ? 'flex-1 min-h-0' : 'shrink-0'
          } bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex-col overflow-hidden`}
          aria-label="חדר שיחה בהדגמה מקומית"
        >
          {/* Compact Room Bar */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
            <div className="flex items-center gap-2 min-w-0">
              {editingCode ? (
                <form onSubmit={handleJoinCodeSubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    maxLength={8}
                    dir="ltr"
                    aria-label="קוד חדר הדגמה"
                    className="w-24 px-2 py-1 text-xs font-mono font-bold tracking-wider border border-blue-400 rounded-lg focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    הצטרף
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCode(false);
                      setCodeInput(roomCode);
                    }}
                    aria-label="ביטול"
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">חדר:</span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    title="לחץ להעתקת קוד החדר"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 font-mono text-xs font-bold tracking-widest text-slate-900 cursor-pointer"
                  >
                    <span dir="ltr">{roomCode}</span>
                    {copiedCode ? (
                      <Check className="w-3 h-3 text-[#2B8255]" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput(roomCode);
                      setEditingCode(true);
                    }}
                    title="החלף או הצטרף לקוד חדר אחר"
                    className="p-1 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleSimPartner}
                aria-pressed={roomState.simPartnerEnabled}
                title="מענה אוטומטי ידידותי לבדיקה בלשונית יחידה"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                  roomState.simPartnerEnabled && !hasLiveRemotePeer
                    ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>{hasLiveRemotePeer ? 'סנכרון חי' : roomState.simPartnerEnabled ? 'בן־שיח פעיל' : 'בן־שיח כבוי'}</span>
              </button>

              <button
                type="button"
                onClick={handleQuickGreet}
                disabled={isStudent && roomState.chatPaused}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEFAEB] hover:bg-[#fcf2ce] disabled:opacity-45 border border-[#F0E1AE] text-[#55420E] text-[11px] font-bold cursor-pointer transition-colors"
              >
                <AacPictogram iconId="gesture_wave" className="w-3.5 h-3.5 text-[#A07A12]" />
                <span>{effectiveNiqqud ? 'שָׁלוֹם!' : 'שלום!'}</span>
              </button>
            </div>
          </div>

          {/* Mobile role switch bar */}
          <div className="sm:hidden px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-600 font-medium">תפקיד בהדגמה:</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  role === 'student'
                    ? 'bg-[#FEFAEB] border border-[#E0C778] text-[#55420E]'
                    : 'text-slate-600'
                }`}
              >
                תלמיד
              </button>
              <button
                type="button"
                onClick={() => setRole('teacher')}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  role === 'teacher'
                    ? 'bg-[#F0F7FC] border border-[#99C2E6] text-[#173D5C]'
                    : 'text-slate-600'
                }`}
              >
                מורה
              </button>
            </div>
          </div>

          {/* Paused Chat Banner (dual coded amber icon + text) */}
          {roomState.chatPaused && (
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <PauseCircle className="w-4 h-4 text-amber-700 shrink-0" />
                {isStudent
                  ? effectiveNiqqud
                    ? 'הַמּוֹרֶה הִקְפִּיא אֶת הַכְּתִיבָה לְרֶגַע. אֶפְשָׁר לְהָרִים יָד.'
                    : 'המורה הקפיא את הכתיבה לרגע. אפשר להרים יד.'
                  : 'כתיבת תלמיד מוקפאת כעת'}
              </span>
              {!isStudent && (
                <button
                  type="button"
                  onClick={handleToggleChatPaused}
                  className="px-2.5 py-1 rounded-lg bg-amber-200/80 hover:bg-amber-300 text-amber-950 font-bold text-[11px] cursor-pointer shrink-0"
                >
                  חדש
                </button>
              )}
            </div>
          )}

          {/* Raised Hands Quick Indicator */}
          {raisedHandsCount > 0 && (
            <div className="px-4 py-2 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between gap-2 text-[11px] text-amber-900">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Hand className="w-3.5 h-3.5 text-amber-700" />
                {raisedHandsCount === 1
                  ? 'משתתף אחד הרים יד'
                  : `${raisedHandsCount} משתתפים הרימו יד`}
              </span>
              <button
                type="button"
                onClick={() => openDrawer('participants')}
                className="font-bold underline cursor-pointer"
              >
                הצג
              </button>
            </div>
          )}

          {/* Message Stream (flex-1, no scrollbar when empty CHG-012) */}
          <div className="flex-1 p-3.5 space-y-2.5 bg-[#FAFBFD] min-h-[200px] overflow-y-auto workspace-scroll">
            {roomState.messages.length === 0 ? (
              <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center gap-2.5 px-4 text-slate-500">
                <span className="w-11 h-11 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#2B8255]">
                  <Users className="w-5 h-5" />
                </span>
                <p className="text-sm font-semibold text-slate-800">
                  {effectiveNiqqud
                    ? 'בְּרוּכִים הַבָּאִים לְשִׂיחַ סְמָלִים!'
                    : 'חדר ההדגמה המקומי מוכן'}
                </p>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  {effectiveNiqqud
                    ? 'לַחֲצוּ עַל ״שָׁלוֹם!״ אוֹ בַּחֲרוּ סְמָלִים מֵהַלּוּחַ כְּדֵי לְהַתְחִיל לְדַבֵּר.'
                    : 'לחצו על "שלום!" להתנסות מיידית עם בן־שיח מדומה, או פתחו לשונית שנייה לשיחה חיה.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleQuickGreet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEFAEB] hover:bg-[#fcf2ce] border border-[#F0E1AE] text-[#55420E] text-xs font-bold cursor-pointer"
                  >
                    <AacPictogram iconId="gesture_wave" className="w-4 h-4 text-[#A07A12]" />
                    <span>שלח ברכת שלום</span>
                  </button>
                  <a
                    href={otherTabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#2B8255]" />
                    <span>פתח לשונית שנייה</span>
                  </a>
                </div>
              </div>
            ) : (
              roomState.messages.map((msg, msgIdx) => {
                const isMine = msg.senderId === tabIdRef.current;
                const isLatestPeerMsg =
                  !isMine &&
                  msgIdx ===
                    (() => {
                      for (let k = roomState.messages.length - 1; k >= 0; k--) {
                        if (roomState.messages[k].senderId !== tabIdRef.current) return k;
                      }
                      return -1;
                    })();
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}
                  >
                    <article
                      className={`max-w-[94%] rounded-2xl p-3 border space-y-2 ${
                        isMine
                          ? 'bg-white border-blue-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                          : isLatestPeerMsg
                            ? 'bg-[#ECF8F1] border-[#6FC096] ring-1 ring-[#6FC096]/40 shadow-sm'
                            : msg.isSimulated
                              ? 'bg-[#F5FBF7] border-[#C5E4D3]'
                              : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          {msg.isSimulated ? (
                            <Bot className="w-3.5 h-3.5 text-[#2B8255]" />
                          ) : msg.senderRole === 'teacher' ? (
                            <Shield className="w-3.5 h-3.5 text-[#2571AD]" />
                          ) : null}
                          <span>
                            {isMine ? 'אני' : msg.senderName}
                          </span>
                        </span>
                        <span className="tabular-nums text-[10px]">{msg.timeLabel}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {msg.tokens.length > 0 ? (
                          msg.tokens.map((tok, idx) => {
                            const style = resolveChipStyle(tok.word);
                            const isPunct = isPunctuationWord(tok.word);
                            const punctLabel = isPunct
                              ? getPunctuationDisplayLabel(tok.word, effectiveNiqqud) ?? tok.word
                              : undefined;
                            return (
                              <span
                                key={`${msg.id}-${tok.word}-${idx}`}
                                title={punctLabel}
                                aria-label={punctLabel}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border text-xs sm:text-sm font-semibold ${style.chipClass}`}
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
                          <span className="text-sm font-semibold text-slate-900">
                            {getDisplaySentence(msg.text, effectiveNiqqud, niqqudLookup)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100/80">
                        <button
                          type="button"
                          onClick={() => speak(msg.text, true)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] text-[11px] font-semibold cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>{effectiveNiqqud ? 'הַקְרֵא' : 'הקרא'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setComposerTokens(msg.tokens.slice(0, LIMITS.TOKEN_COUNT_MAX));
                            setManualText('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <PenLine className="w-3 h-3" />
                          <span>{effectiveNiqqud ? 'שַׁכְפֵּל' : 'העתק ללוח'}</span>
                        </button>
                      </div>
                    </article>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Chat Replies Bar (CHG-016) */}
          <QuickChatRepliesBar
            useNiqqud={effectiveNiqqud}
            disabled={isStudent && roomState.chatPaused}
            onSelectReply={(phrase, emoji) => {
              sendMessage(phrase, [{ word: phrase, emoji }]);
            }}
          />

          {/* Integrated Control Bar (exit moved to top header corner CHG-003) */}
          <MeetingControlBar
            room={demoRoomDoc}
            isStudent={isStudent}
            canManageHost={!isStudent}
            canRaiseHand
            hideExitButton
            hideSpeechToggle
            speechEnabled={speechEnabled}
            myHandRaised={myHandRaised}
            raisedHandsCount={raisedHandsCount}
            participantsCount={participants.length}
            chatPaused={roomState.chatPaused}
            onToggleSpeech={() => {
              const next = toggleSpeech();
              showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית כבויה');
            }}
            onToggleHand={() => {
              setMyHandRaised((prev) => {
                const next = !prev;
                broadcastPresence(next);
                showToast(next ? 'הרמת יד!' : 'הורדת יד');
                return next;
              });
            }}
            onOpenDrawerTab={openDrawer}
            onCopyCode={() => void handleCopyCode()}
            onCopyInviteLink={() => void handleCopyInviteLink()}
            onToggleChatPaused={handleToggleChatPaused}
            onLeaveRoom={handleLeave}
            onEndAndWipeRoom={handleResetRoom}
          />
        </section>

        {/* Left Main Stage (65-70%): Unified Hybrid Composer ABOVE Symbol Board (CHG-001/002/006) */}
        <div
          className={`${
            !isDesktop && mobilePane !== 'board' ? 'hidden' : 'flex'
          } flex-1 min-w-0 min-h-0 flex-col ${isEssential ? 'gap-1.5' : 'gap-3'}`}
        >
          {/* Safety / Moderation Inline Feedback */}
          {safetyNotice && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-2 text-xs text-amber-900 shrink-0"
            >
              <span className="inline-flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{safetyNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setSafetyNotice(null)}
                aria-label="סגור התראה"
                className="text-amber-700 hover:text-amber-950 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Sentence Composer (2 rows on narrow screens, 1 row on md+) + Conditional Suggestions */}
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
                  disabled={isStudent && roomState.chatPaused}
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
                    id: 'demo-manual-input',
                    inputRef: manualInputRef,
                    value: syncedTextInputValue,
                    disabled: isStudent && roomState.chatPaused,
                    maxLength: LIMITS.MESSAGE_TEXT_MAX,
                    placeholder:
                      isStudent && roomState.chatPaused
                        ? 'המורה הקפיא את הכתיבה לרגע...'
                        : effectiveNiqqud
                          ? 'הַקְלִידוּ מִלָּה חָפְשִׁית...'
                          : 'הקלידו מילה חופשית...',
                    ariaLabel: 'שורת המשפט והקלדה חופשית',
                    onChange: handleSyncedInputChange,
                    onKeyDown: handleManualKeyDown,
                  }}
                />
              </div>

              <div className="w-full md:w-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
                {!hasDraftContent && !clearedBackup && !(isStudent && roomState.chatPaused) && (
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

                <button
                  type="submit"
                  disabled={(isStudent && roomState.chatPaused) || !hasDraftContent}
                  className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-3 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                >
                  <Send className="w-4 h-4 -scale-x-100 shrink-0" />
                  <span>{effectiveNiqqud ? 'שְׁלַח' : 'שלח'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSpeakDraft}
                  disabled={!hasDraftContent}
                  aria-label="הקרא משפט"
                  title={effectiveNiqqud ? 'הַקְרֵא מִשְׁפָּט' : 'הקרא משפט'}
                  className="w-10 h-10 sm:w-[44px] sm:h-[44px] rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] disabled:opacity-40 text-[#18442D] border border-[#C5E4D3] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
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
                    title="נקה הכל"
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
                        className="absolute left-0 mt-2 w-44 rounded-2xl bg-white border border-slate-200 shadow-2xl p-1.5 z-50 text-right"
                      >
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
                  clearLearnedHabits(DEMO_HABIT_UID);
                  setHabitVersion((v) => v + 1);
                  showToast('למידת ההרגלים המקומית אופסה');
                }}
              />
            )}
          </form>

          {/* Full-Height Symbol Board with Fixed Right Vertical Categories & PIN Menu (CHG-007/009/017/020) */}
          <div className="flex-1 min-h-0 flex flex-col">
            <SymbolBoard
              boardMode="messenger"
              onSelectSymbol={handleSelectSymbol}
              onPreviewSpeak={(word) => speak(word, true)}
              onSelectFamily={(label) => speak(label)}
              onOpenHelp={openHelp}
              onOpenTemplates={() => setTemplatesOpen(true)}
              onOpenAddCustom={() => {
                setCustomError(null);
                setCustomModalOpen(true);
              }}
              onDeleteCustom={handleDeleteLocalCustomSymbol}
              customSymbols={mergedCustomSymbols}
              isStaff={!isStudent}
              useNiqqud={effectiveNiqqud}
              disabled={isStudent && roomState.chatPaused}
            />
          </div>
        </div>
      </main>

      {!isEssential && (
        <footer className="border-t border-slate-200/80 bg-white/80 shrink-0">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <LicenseBadges compact />
            <span className="text-[11px] text-slate-400">
              מצב הדגמה מקומי מלא · סנכרון לשוניות דרך הדפדפן בלבד ללא חיבור לענן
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

      {/* Local Demo Room Management Modal */}
      <DemoRoomModal
        open={roomModalOpen}
        initialTab={roomModalTab}
        roomCode={roomCode}
        myId={tabIdRef.current}
        myRole={role}
        participants={participants}
        incidents={roomState.incidents}
        chatPaused={roomState.chatPaused}
        simPartnerEnabled={roomState.simPartnerEnabled}
        otherTabUrl={otherTabUrl}
        onClose={() => setRoomModalOpen(false)}
        onTabChange={setRoomModalTab}
        onCopyCode={() => void handleCopyCode()}
        onCopyInviteLink={() => void handleCopyInviteLink()}
        onToggleChatPaused={handleToggleChatPaused}
        onToggleSimPartner={handleToggleSimPartner}
        onSwitchRole={(nextRole) => {
          setRole(nextRole);
          showToast(nextRole === 'teacher' ? 'עברת לתפקיד מורה' : 'עברת לתפקיד תלמיד');
        }}
        onLowerHand={(pid) => {
          if (pid === tabIdRef.current) {
            setMyHandRaised(false);
            broadcastPresence(false);
          } else {
            showToast('הורדת היד בוצעה בתצוגת המארח');
          }
        }}
        onLowerAllHands={() => {
          setMyHandRaised(false);
          broadcastPresence(false);
          showToast('כל הידיים הורדו');
        }}
        onClearIncidents={() => {
          commitRoomState((prev) => ({
            ...prev,
            updatedAtMs: Date.now(),
            incidents: [],
          }));
          showToast('יומן ההתראות המקומי נוקה');
        }}
        onResetRoom={() => {
          handleResetRoom();
          setRoomModalOpen(false);
        }}
      />

      {/* Local Custom Symbol Modal (no Firestore writes) */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCustomModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-custom-sym-title"
        >
          <div
            dir="rtl"
            className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 id="demo-custom-sym-title" className="text-base font-bold text-slate-900">
                  הוספת סמל אישי (בהדגמה המקומית)
                </h3>
                <p className="text-xs text-slate-500">
                  ייכנס מיידית ללוח הסמלים ולמילון ההשלמה בדפדפן זה בלבד
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                aria-label="סגור"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddLocalCustomSymbol} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="demo-sym-word" className="text-xs font-semibold text-slate-700 block">
                  מילה או ביטוי קצר *
                </label>
                <input
                  id="demo-sym-word"
                  type="text"
                  maxLength={LIMITS.CUSTOM_SYMBOL_WORD_MAX}
                  value={customWord}
                  onChange={(e) => setCustomWord(e.target.value)}
                  placeholder="למשל: רובוטיקה"
                  autoFocus
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="demo-sym-niqqud" className="text-xs font-semibold text-slate-700 block">
                  גרסה מנוקדת (אופציונלי)
                </label>
                <input
                  id="demo-sym-niqqud"
                  type="text"
                  maxLength={LIMITS.CUSTOM_SYMBOL_NIQQUD_MAX}
                  value={customNiqqud}
                  onChange={(e) => setCustomNiqqud(e.target.value)}
                  placeholder="למשל: רוֹבּוֹטִיקָה"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="demo-sym-family" className="text-xs font-semibold text-slate-700 block">
                  קטגוריה בלוח
                </label>
                <select
                  id="demo-sym-family"
                  value={customFamily}
                  onChange={(e) => setCustomFamily(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                >
                  <option value="custom">סמלים אישיים של הדגמה</option>
                  {SYMBOL_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">בחירת סמלון</span>
                <div className="grid grid-cols-8 gap-1.5">
                  {DEMO_EMOJI_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCustomEmoji(preset)}
                      className={`h-9 rounded-lg border text-lg flex items-center justify-center cursor-pointer transition-colors ${
                        customEmoji === preset
                          ? 'bg-blue-50 border-blue-500 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {customError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
                >
                  {customError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  הוסף להדגמה
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AccessibilityModal
        open={a11yOpen}
        onClose={() => setA11yOpen(false)}
        defaultNiqqudForRole={isStudent}
      />

      <LessonTemplatesModal
        open={templatesOpen}
        useNiqqud={effectiveNiqqud}
        extraPhrases={repoExtraTemplatePhrases}
        onClose={() => setTemplatesOpen(false)}
        onSelectPhrase={(phrase) => {
          setComposerTokens(textToTokens(phrase).slice(0, LIMITS.TOKEN_COUNT_MAX));
          setManualText('');
          speak(phrase);
        }}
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
        defaultAudience={isStudent ? 'student' : 'teacher'}
        initialTopicId={helpTopic}
        onClose={() => setHelpOpen(false)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenGuide={() => openHelp('demo-mode')}
      />
    </div>
  );
}
