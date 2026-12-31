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
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Delete,
  FolderKanban,
  Hand,
  HeartHandshake,
  Info,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  MoreVertical,
  PauseCircle,
  Pencil,
  PenLine,
  PlayCircle,
  Plus,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  User,
  UserPlus,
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
  textToTokens,
  WORD_TO_EMOJI,
} from '../data/symbols';
import { getDisplaySentence, getDisplayWord } from '../data/symbolNiqqud';
import { resolveUseNiqqud, useAccessibilitySettings } from '../hooks/useAccessibilitySettings';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import { stopSpeech, useHebrewSpeech } from '../hooks/useHebrewSpeech';
import { P2P_ENABLED, useLanPeer } from '../hooks/useLanPeer';
import { useRoomEncryption } from '../hooks/useRoomEncryption';
import {
  buildNiqqudLookup,
  formatSyncedTextInputValue,
  reconcileSyncedTextEdit,
  removeLastSyncedUnit,
  reorderComposerTokens,
} from '../lib/composerSync';
import { joinSentenceWithPrepositions } from '../lib/hebrewSentenceJoiner';
import { decryptRoomPayload, sha256Email } from '../lib/crypto';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildSafeExcerpt,
  DEFAULT_BLOCKED_WORDS,
  findBlockedMatches,
} from '../lib/moderation';
import {
  applyUserSuspension,
  checkUserActionAllowed,
  clearLocalUserSuspension,
  detectTextSpam,
  formatCountdown,
  getUserCooldownStatus,
  registerEnterPress,
  saveLocalGatewayBlock,
  shouldWriteIncidentToDb,
  syncRemoteRateLimitState,
} from '../lib/antiFlood';
import {
  applyRemoteUserSuspension,
  approveRoleRequest,
  approveRoom,
  clearGatewayBlock,
  closeAndWipeRoom,
  createModerationAlert,
  deleteCustomSymbol,
  deleteRepositoryContribution,
  deleteRoomMessage,
  getMyRepositoryRoleDoc,
  isStaffRole,
  logFloodIncident,
  markMemberRead,
  markMyPresenceOffline,
  rejectTeacherRequest,
  removeRepositoryRole,
  renameRoom,
  reviewRepositoryContribution,
  saveRepositoryRole,
  sendRoomMessage,
  setMemberHandRaised,
  setRoomChatPaused,
  submitRepositoryContribution,
  triggerGatewayBlock,
  updateUserStationLabel,
  upsertMyPresence,
} from '../lib/workspaceService';
import {
  ANTI_FLOOD_LIMITS,
  formatOrgAddress,
  getTenantDomain,
  LIMITS,
  sanitizeStationCode,
} from '../lib/validation';
import type {
  CustomSymbolDoc,
  DecryptedMessage,
  EncryptedPayload,
  FeedbackSource,
  FloodIncidentAction,
  FloodIncidentDoc,
  FloodIncidentSeverity,
  FloodIncidentType,
  GatewayProtectionDoc,
  MessageDoc,
  ModerationAlertDoc,
  ModerationConfigDoc,
  P2PDirectPacket,
  RepositoryContributionDoc,
  RepositoryRoleDoc,
  RoomDoc,
  RoomMemberDoc,
  SymbolToken,
  TeacherRequestDoc,
  UserPresenceDoc,
  UserProfile,
  UserRateLimitDoc,
} from '../types';
import {
  clearLearnedHabits,
  getSentenceSuggestions,
  hasLearnedHabits,
  isManualTextPrefix,
  learnFromSentWords,
  type SentenceSuggestion,
} from '../lib/sentenceCompleter';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { AccessibilityModal } from './AccessibilityModal';
import {
  AdminPanelModal,
  isPresenceOnlineNow,
  type AdminTab,
} from './AdminPanelModal';
import { ComposerSentenceTray } from './ComposerSentenceTray';
import { CustomSymbolModal } from './CustomSymbolModal';
import { FloodAlertModal } from './FloodAlertModal';
import { HelpGuideModal } from './HelpGuideModal';
import { InfoHelpButton } from './InfoHelpButton';
import { LessonTemplatesModal, type ExtraTemplatePhrase } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { MeetingControlBar, type RoomDrawerTab } from './MeetingControlBar';
import { NewConversationModal } from './NewConversationModal';
import { PWAInstallButton } from './PWAInstallButton';
import { PracticeWorkspace } from './PracticeWorkspace';
import { RegulationBreakBar } from './RegulationBreakBar';
import { RepositoryPortalModal } from './RepositoryPortalModal';
import { RoomInfoDrawer } from './RoomInfoDrawer';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';
import { TeacherAccessRequestModal } from './TeacherAccessRequestModal';
import { TeacherFeedbackModal } from './TeacherFeedbackModal';
import { TermsOfUseModal } from './TermsOfUseModal';
import { VisualScheduleModal } from './VisualScheduleModal';
import {
  getFullRoleTitle,
  getManagementStatusLabel,
  ModeToggleSwitch,
  UserRoleBadge,
} from './WorkspaceHeaderMenus';
import { QuickChatRepliesBar } from './QuickChatRepliesBar';
import { SafeExitButton } from './SafeExitButton';

interface WorkspaceShellProps {
  me: UserProfile;
  userEmail: string;
  conversationEnabled: boolean;
  initialOpenTeacherRequest?: boolean;
  onTeacherRequestOpened?: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignOut: () => void;
}

type RoomFilter = 'all' | 'lan_pair' | 'direct';

function formatTime(ts?: { toDate: () => Date } | null): string {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('he-IL', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '';
  }
}

function formatDuration(startedAtMs: number, nowMs: number): string {
  if (!startedAtMs || nowMs <= startedAtMs) return '00:00';
  const totalSec = Math.floor((nowMs - startedAtMs) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function WorkspaceShell({
  me,
  userEmail,
  conversationEnabled,
  initialOpenTeacherRequest = false,
  onTeacherRequestOpened,
  onProfileUpdated,
  onSignOut,
}: WorkspaceShellProps) {
  const isStaff = isStaffRole(me.role);
  const isStudent = !isStaff;
  const displayNickname = me.displayName?.trim() || me.orgHandle;
  const tenantDomain = useMemo(() => getTenantDomain(me.domain), [me.domain]);
  const { settings: a11ySettings } = useAccessibilitySettings();
  const { isEssential, isDesktop } = useDeviceProfile();
  const [mobilePane, setMobilePane] = useState<'board' | 'chat'>('board');
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, isStudent);
  const isFocusMode = a11ySettings.focusMode;
  const connectButtonLabel = isStaff
    ? effectiveNiqqud
      ? 'חִבּוּר לְחֶדֶר'
      : 'חיבור לחדר'
    : effectiveNiqqud
      ? 'הִצְטָרְפוּת'
      : 'הצטרפות לחדר';
  const meRef = useRef(me);
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  useEffect(() => {
    meRef.current = me;
    onProfileUpdatedRef.current = onProfileUpdated;
  }, [me, onProfileUpdated]);

  const [rooms, setRooms] = useState<RoomDoc[]>([]);
  const [staffRooms, setStaffRooms] = useState<RoomDoc[]>([]);
  const [customSymbols, setCustomSymbols] = useState<CustomSymbolDoc[]>([]);
  const [alerts, setAlerts] = useState<ModerationAlertDoc[]>([]);
  const [moderationWords, setModerationWords] = useState<string[]>(DEFAULT_BLOCKED_WORDS);
  const [blockSending, setBlockSending] = useState(true);
  const [hasCustomModConfig, setHasCustomModConfig] = useState(false);

  const [roomsLoading, setRoomsLoading] = useState(true);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<RoomFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [members, setMembers] = useState<RoomMemberDoc[]>([]);
  const [rawMessages, setRawMessages] = useState<MessageDoc[]>([]);
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const decryptedCacheRef = useRef<Map<string, EncryptedPayload>>(new Map());

  const [composerTokens, setComposerTokens] = useState<SymbolToken[]>([]);
  const [manualText, setManualText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<'email' | 'code'>('code');
  const [modalInitialCode, setModalInitialCode] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('online');
  const [presenceUsers, setPresenceUsers] = useState<UserPresenceDoc[]>([]);
  const [presenceTick, setPresenceTick] = useState(() => Date.now());
  const [roomsDrawerOpen, setRoomsDrawerOpen] = useState(false);
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const [infoDrawerTab, setInfoDrawerTab] = useState<RoomDrawerTab>('participants');
  const [meetingTick, setMeetingTick] = useState(() => Date.now());
  const prevPeerHandRef = useRef<boolean>(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [customSymOpen, setCustomSymOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [repoOpen, setRepoOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(true);
  const [termsOpen, setTermsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackSource, setFeedbackSource] = useState<FeedbackSource>('about');
  const [teacherReqOpen, setTeacherReqOpen] = useState(false);
  const [pendingTeacherRequestsCount, setPendingTeacherRequestsCount] = useState(0);
  const [newFeedbackCount, setNewFeedbackCount] = useState(0);
  const [habitVersion, setHabitVersion] = useState(0);

  const [myAssignedDomains, setMyAssignedDomains] = useState<string[]>([]);
  const [repoContributions, setRepoContributions] = useState<RepositoryContributionDoc[]>([]);
  const [repoRoles, setRepoRoles] = useState<RepositoryRoleDoc[]>([]);
  const [repoJoinRequests, setRepoJoinRequests] = useState<TeacherRequestDoc[]>([]);

  // Anti-flood protection state (1 req / 10s, 1-min suspension, gateway shield & incident log)
  const [remoteRateLimit, setRemoteRateLimit] = useState<{
    lastActionAtMs: number;
    suspendedUntilMs: number;
  }>({ lastActionAtMs: 0, suspendedUntilMs: 0 });
  const [gatewayState, setGatewayState] = useState<GatewayProtectionDoc | null>(null);
  const [floodIncidents, setFloodIncidents] = useState<FloodIncidentDoc[]>([]);
  const [staffIncidentPopup, setStaffIncidentPopup] = useState<FloodIncidentDoc | null>(null);
  const [floodModal, setFloodModal] = useState<{
    open: boolean;
    kind: 'suspension' | 'gateway' | 'rate_limit';
    reason: string;
  }>({ open: false, kind: 'rate_limit', reason: '' });
  const [floodTick, setFloodTick] = useState(() => Date.now());
  const initialIncidentsLoadedRef = useRef(false);
  const seenIncidentIdsRef = useRef<Set<string>>(new Set());
  const autoGatewayTriggeredRef = useRef(0);

  const openHelp = useCallback((topicId?: HelpTopicId) => {
    setHelpTopic(topicId ?? null);
    setHelpOpen(true);
  }, []);

  useEffect(() => {
    if (initialOpenTeacherRequest && !isStaff) {
      setTeacherReqOpen(true);
      onTeacherRequestOpened?.();
    }
  }, [initialOpenTeacherRequest, isStaff, onTeacherRequestOpened]);

  const [editingStation, setEditingStation] = useState(false);
  const [stationDraft, setStationDraft] = useState(me.stationLabel);
  const [stationSaving, setStationSaving] = useState(false);
  const [copiedWaitCode, setCopiedWaitCode] = useState(false);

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
  const toastTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const initialAlertsLoadedRef = useRef(false);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());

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

  const { speechEnabled, toggleSpeech, speak, speakTokens, isActive: isSpeechActive } = useHebrewSpeech();

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    if (!conversationEnabled && !practiceOpen) {
      stopSpeech();
      setModalOpen(false);
      setRoomsDrawerOpen(false);
      setInfoDrawerOpen(false);
      setPracticeOpen(true);
    }
  }, [conversationEnabled, practiceOpen]);

  useEffect(() => {
    if (!conversationEnabled) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const code = sanitizeStationCode(params.get('code') || '');
      if (code.length === LIMITS.STATION_CODE_LENGTH) {
        setPracticeOpen(false);
        setModalInitialTab('code');
        setModalInitialCode(code);
        setModalOpen(true);
      }
    } catch {
      // Ignore URL parse error in restricted contexts
    }
  }, [conversationEnabled]);

  const allManagedRooms = useMemo(() => {
    const map = new Map<string, RoomDoc>();
    for (const r of rooms) map.set(r.roomId, r);
    if (isStaff) {
      for (const r of staffRooms) map.set(r.roomId, r);
    }
    const merged = Array.from(map.values());
    merged.sort((a, b) => {
      const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
      const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return merged;
  }, [isStaff, rooms, staffRooms]);

  const activeRoom = useMemo(
    () =>
      rooms.find((r) => r.roomId === activeRoomId) ||
      (isStaff ? staffRooms.find((r) => r.roomId === activeRoomId) : undefined) ||
      null,
    [isStaff, rooms, staffRooms, activeRoomId],
  );

  const pendingRoomsCount = useMemo(
    () => (isStaff ? allManagedRooms.filter((r) => r.status === 'pending_approval').length : 0),
    [isStaff, allManagedRooms],
  );

  const newAlertsCount = useMemo(
    () => (isStaff ? alerts.filter((a) => a.status === 'new').length : 0),
    [isStaff, alerts],
  );

  const newFloodIncidentsCount = useMemo(
    () => (isStaff ? floodIncidents.filter((i) => i.status === 'new').length : 0),
    [isStaff, floodIncidents],
  );

  const staffBadgeCount =
    pendingRoomsCount +
    newAlertsCount +
    newFloodIncidentsCount +
    pendingTeacherRequestsCount +
    newFeedbackCount;

  const onlineUsersCount = useMemo(
    () => (isStaff ? presenceUsers.filter((u) => isPresenceOnlineNow(u, presenceTick)).length : 0),
    [isStaff, presenceUsers, presenceTick],
  );

  const remoteGatewayBlockedUntilMs = gatewayState?.blocked
    ? (gatewayState.blockedUntil?.toMillis?.() ?? 0)
    : 0;
  const cooldownStatus = getUserCooldownStatus(
    me.uid,
    remoteRateLimit.suspendedUntilMs,
    remoteRateLimit.lastActionAtMs,
    remoteGatewayBlockedUntilMs,
    floodTick,
  );
  const isUserSuspended = cooldownStatus.suspendedRemainingMs > 0;
  const isCooldownActive = cooldownStatus.cooldownRemainingMs > 0;
  const isGatewayBlocked = cooldownStatus.gatewayRemainingMs > 0;
  const isGatewayBlockedForMe = !isStaff && isGatewayBlocked;

  const repoApprovedSymbols = useMemo<CustomSymbolDoc[]>(
    () =>
      repoContributions
        .filter((c) => c.status === 'approved' && c.kind === 'symbol')
        .map((c) => ({
          id: `repo_${c.id}`,
          word: c.title,
          niqqudWord: c.niqqudText,
          emoji: c.emoji,
          familyId: c.familyId || 'custom',
          domain: tenantDomain,
          createdBy: c.authorUid,
        })),
    [repoContributions, tenantDomain],
  );

  const combinedCustomSymbols = useMemo(
    () => [...customSymbols, ...repoApprovedSymbols],
    [customSymbols, repoApprovedSymbols],
  );

  const niqqudLookup = useMemo(
    () => buildNiqqudLookup(combinedCustomSymbols),
    [combinedCustomSymbols],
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

  const repoExtraTemplatePhrases = useMemo<ExtraTemplatePhrase[]>(
    () =>
      repoContributions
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
    [repoContributions],
  );

  const hasDraftContent = composerTokens.length > 0 || manualText.trim().length > 0;
  const isPrefixTyping = isManualTextPrefix(manualText);
  const composerWords = useMemo(
    () => composerTokens.map((t) => t.word),
    [composerTokens],
  );
  const extraDictWords = useMemo(
    () => combinedCustomSymbols.map((s) => s.word),
    [combinedCustomSymbols],
  );
  const sentenceSuggestions = useMemo(
    () =>
      getSentenceSuggestions({
        uid: me.uid,
        composerWords,
        manualText,
        blockedWords: moderationWords,
        extraWords: extraDictWords,
        phoneticPrediction: a11ySettings.phoneticPrediction,
        maxResults: 6,
      }),
    // habitVersion forces recompute after local learning/reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me.uid, composerWords, manualText, moderationWords, extraDictWords, habitVersion, a11ySettings.phoneticPrediction],
  );
  const canResetHabits = useMemo(
    () => hasLearnedHabits(me.uid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me.uid, habitVersion],
  );

  const isRoomClosed =
    activeRoom?.status === 'closed' || activeRoom?.status === 'archived';
  const isRoomPending = activeRoom?.status === 'pending_approval';
  const isCreator = Boolean(activeRoom && activeRoom.createdBy === me.uid);
  const canManageHost = Boolean(activeRoom && (isCreator || isStaff) && !isRoomClosed);
  const isChatPaused = Boolean(activeRoom?.chatPaused);
  const isChatPausedForMe = isChatPaused && !isStaff;
  const canSendInRoom = Boolean(
    activeRoom && activeRoom.status === 'active' && !isChatPausedForMe,
  );

  const myMember = useMemo(
    () => members.find((m) => m.uid === me.uid) || null,
    [members, me.uid],
  );

  const peerMember = useMemo(
    () => members.find((m) => m.uid !== me.uid) || null,
    [members, me.uid],
  );

  const myHandRaised = Boolean(myMember?.handRaised);
  const raisedMembers = useMemo(
    () => members.filter((m) => Boolean(m.handRaised)),
    [members],
  );

  const activeRoomStartedMs =
    activeRoom?.createdAt?.toMillis?.() ?? activeRoom?.updatedAt?.toMillis?.() ?? 0;
  const meetingDurationLabel =
    activeRoom?.status === 'active' && activeRoomStartedMs > 0
      ? formatDuration(activeRoomStartedMs, meetingTick)
      : '';

  const peerUid = useMemo(() => {
    if (!activeRoom) return null;
    return activeRoom.participantIds.find((id) => id !== me.uid) || null;
  }, [activeRoom, me.uid]);

  const {
    aesKey,
    status: e2eeStatus,
    fingerprint: e2eeFingerprint,
  } = useRoomEncryption({
    roomId: activeRoom?.roomId ?? null,
    roomStatus: activeRoom?.status ?? null,
    me,
    members,
  });

  const e2eeReady = e2eeStatus === 'ready' && Boolean(aesKey);

  const handleDirectPacket = useCallback((packet: P2PDirectPacket) => {
    if (packet.type === 'typing') {
      setPeerTyping(true);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => setPeerTyping(false), 2600);
    }
  }, []);

  const {
    status: p2pStatus,
    iceState,
    latencyMs,
    connect: connectLan,
    disconnect: disconnectLan,
    sendPing,
    sendPacket,
  } = useLanPeer({
    roomId: activeRoom?.status === 'active' ? activeRoom.roomId : null,
    myUid: me.uid,
    peerUid,
    authReady: true,
    onDirectPacket: handleDirectPacket,
  });

  useEffect(() => {
    setRoomsLoading(true);
    const roomsQuery = query(
      collection(db, 'rooms'),
      where('participantIds', 'array-contains', me.uid),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      roomsQuery,
      (snapshot) => {
        const list: RoomDoc[] = snapshot.docs.map((d) => d.data() as RoomDoc);
        list.sort((a, b) => {
          const ta = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
          const tb = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setRooms(list);
        setRoomsLoading(false);
        setActiveRoomId((prev) => {
          if (prev && list.some((r) => r.roomId === prev)) return prev;
          return list[0]?.roomId ?? null;
        });
      },
      (error) => {
        setRoomsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'rooms');
      },
    );
    return unsubscribe;
  }, [me.uid]);

  // Subscribe to moderation word list configuration (all org users read it)
  useEffect(() => {
    const configRef = doc(db, 'moderationConfig', 'words');
    const unsubscribe = onSnapshot(
      configRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as ModerationConfigDoc;
          setModerationWords(Array.isArray(data.words) ? data.words : []);
          setBlockSending(data.blockSending !== false);
          setHasCustomModConfig(true);
        } else {
          setModerationWords(DEFAULT_BLOCKED_WORDS);
          setBlockSending(true);
          setHasCustomModConfig(false);
        }
      },
      () => {
        // Keep safe defaults if config cannot be read transiently
      },
    );
    return unsubscribe;
  }, []);

  // Staff-only live subscription for rooms (Super Admin = all domains; Teacher = own domain only)
  useEffect(() => {
    if (!isStaff) {
      setStaffRooms([]);
      return;
    }
    const q =
      me.role === 'super_admin'
        ? query(collection(db, 'rooms'), limit(100))
        : query(collection(db, 'rooms'), where('domain', '==', tenantDomain), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setStaffRooms(snapshot.docs.map((d) => d.data() as RoomDoc));
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [isStaff, me.role, tenantDomain]);

  // Live self presence heartbeat (both Practice & Chat modes)
  const currentPresenceMode = practiceOpen || !conversationEnabled ? 'practice' : 'chat';
  useEffect(() => {
    void upsertMyPresence(me, currentPresenceMode, true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void upsertMyPresence(me, currentPresenceMode, true);
      }
    }, 55_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void upsertMyPresence(me, currentPresenceMode, true);
      }
    };

    const handlePageHide = () => {
      void markMyPresenceOffline(me.uid);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [
    me,
    me.uid,
    me.displayName,
    me.stationLabel,
    me.role,
    me.domain,
    me.orgHandle,
    currentPresenceMode,
  ]);

  // Staff-only live subscription to connected organizational users
  useEffect(() => {
    if (!isStaff) {
      setPresenceUsers([]);
      return;
    }
    const q =
      me.role === 'super_admin'
        ? query(collection(db, 'presence'), limit(150))
        : query(collection(db, 'presence'), where('tenantDomain', '==', tenantDomain), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setPresenceUsers(snapshot.docs.map((d) => d.data() as UserPresenceDoc));
        setPresenceTick(Date.now());
      },
      (error) => {
        console.warn('Could not subscribe to presence list:', error);
      },
    );
    const tickId = window.setInterval(() => setPresenceTick(Date.now()), 30_000);
    return () => {
      unsubscribe();
      window.clearInterval(tickId);
    };
  }, [isStaff, me.role, tenantDomain]);

  // Same-domain live subscription for teacher-created custom symbols
  useEffect(() => {
    const q = query(
      collection(db, 'customSymbols'),
      where('domain', '==', tenantDomain),
      limit(100),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as CustomSymbolDoc);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setCustomSymbols(list);
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [tenantDomain]);

  // Fetch assigned domains for domain_editor / recommender users
  useEffect(() => {
    if (me.role !== 'domain_editor' && me.role !== 'recommender') {
      setMyAssignedDomains([]);
      return;
    }
    void getMyRepositoryRoleDoc(userEmail).then((docSnap) => {
      setMyAssignedDomains(docSnap?.domains ?? []);
    });
  }, [me.role, userEmail]);

  // Live teacher authorization detection: upgrade role immediately if admin adds teachers/{emailHash}
  useEffect(() => {
    if (isStaff || !userEmail) return undefined;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void sha256Email(userEmail)
      .then((hash) => {
        if (!active) return;
        unsubscribe = onSnapshot(
          doc(db, 'teachers', hash),
          (snap) => {
            if (!active || !snap.exists()) return;
            const current = meRef.current;
            if (!isStaffRole(current.role)) {
              onProfileUpdatedRef.current({ ...current, role: 'teacher' });
              showToast('זוהתה הרשאת מורה — כעת ניתן לפתוח חדרים');
            }
          },
          () => {
            // Non-fatal fallback
          },
        );
      })
      .catch(() => {
        // Ignore hashing errors
      });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [isStaff, userEmail, showToast]);

  // Same-domain live subscription for Repository Portal contributions
  useEffect(() => {
    const q = query(
      collection(db, 'repositoryContributions'),
      where('tenantDomain', '==', tenantDomain),
      limit(100),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as RepositoryContributionDoc);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setRepoContributions(list);
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [tenantDomain]);

  // Super Admin live subscriptions for repository roles and join requests
  useEffect(() => {
    if (me.role !== 'super_admin') {
      setRepoRoles([]);
      setRepoJoinRequests([]);
      return;
    }
    const unsubRoles = onSnapshot(
      query(collection(db, 'repositoryRoles'), limit(100)),
      (snapshot) => {
        setRepoRoles(snapshot.docs.map((d) => d.data() as RepositoryRoleDoc));
      },
      () => {},
    );
    const unsubReqs = onSnapshot(
      query(collection(db, 'teacherRequests'), limit(100)),
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as TeacherRequestDoc);
        list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setRepoJoinRequests(list);
      },
      () => {},
    );
    return () => {
      unsubRoles();
      unsubReqs();
    };
  }, [me.role]);

  // Staff-only live subscription for offensive/violent language alerts
  useEffect(() => {
    if (!isStaff) {
      setAlerts([]);
      initialAlertsLoadedRef.current = false;
      seenAlertIdsRef.current.clear();
      return;
    }
    const q = query(collection(db, 'moderationAlerts'), limit(80));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as ModerationAlertDoc);
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });

        if (initialAlertsLoadedRef.current) {
          for (const item of list) {
            if (item.status === 'new' && !seenAlertIdsRef.current.has(item.id)) {
              showToast(`התראת מילה פוגענית מ-${item.senderName} (${item.roomTitle})`);
              break;
            }
          }
        }
        seenAlertIdsRef.current = new Set(list.map((a) => a.id));
        initialAlertsLoadedRef.current = true;
        setAlerts(list);
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [isStaff, showToast]);

  // Live per-user rate limit & suspension sync (lets teacher lift suspension instantly)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'rateLimits', me.uid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<UserRateLimitDoc>;
        const lastMs = data.lastActionAt?.toMillis?.() ?? 0;
        const suspMs = data.suspendedUntil?.toMillis?.() ?? 0;
        setRemoteRateLimit({ lastActionAtMs: lastMs, suspendedUntilMs: suspMs });
        syncRemoteRateLimitState(me.uid, lastMs, suspMs);
        if (suspMs <= Date.now()) {
          clearLocalUserSuspension(me.uid);
        }
        setFloodTick(Date.now());
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [me.uid]);

  // Live gateway flood protection state
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'systemProtection', 'gateway'),
      (snap) => {
        if (!snap.exists()) {
          setGatewayState(null);
          saveLocalGatewayBlock(0, '', '');
          return;
        }
        const data = snap.data() as GatewayProtectionDoc;
        setGatewayState(data);
        const untilMs = data.blocked ? (data.blockedUntil?.toMillis?.() ?? 0) : 0;
        saveLocalGatewayBlock(untilMs, data.reason || '', data.sourceGroup || '');
        setFloodTick(Date.now());
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, []);

  // Staff-only live subscription for flood incidents + popup alerts + auto gateway shield
  useEffect(() => {
    if (!isStaff) {
      setFloodIncidents([]);
      setStaffIncidentPopup(null);
      initialIncidentsLoadedRef.current = false;
      seenIncidentIdsRef.current.clear();
      return;
    }
    const q = query(collection(db, 'floodIncidents'), limit(80));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as FloodIncidentDoc);
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });

        const now = Date.now();
        if (initialIncidentsLoadedRef.current) {
          for (const item of list) {
            if (item.status === 'new' && !seenIncidentIdsRef.current.has(item.id)) {
              setStaffIncidentPopup(item);
              showToast(
                item.type === 'gateway_flood_block'
                  ? 'התראת חירום: הופעלה חסימת מבוא זמנית!'
                  : `התראת הצפה מ-${item.userName}`,
              );
              break;
            }
          }
        }

        // Auto-escalate to temporary gateway block if 4+ flood incidents arrive within 60 seconds
        const recentCount = list.filter((inc) => {
          const t = inc.createdAt?.toMillis?.() ?? 0;
          return inc.type !== 'gateway_flood_block' && t > 0 && now - t <= ANTI_FLOOD_LIMITS.GATEWAY_INCIDENT_WINDOW_MS;
        }).length;

        if (
          recentCount >= ANTI_FLOOD_LIMITS.GATEWAY_INCIDENT_THRESHOLD &&
          !isGatewayBlocked &&
          now - autoGatewayTriggeredRef.current > ANTI_FLOOD_LIMITS.GATEWAY_BLOCK_MS
        ) {
          autoGatewayTriggeredRef.current = now;
          const reason = `זוהו ${recentCount} אירועי הצפה בתוך דקה (קיבולת כיתה: עד ${ANTI_FLOOD_LIMITS.CLASS_MAX_STUDENTS} תלמידים) — הופעלה חסימת מבוא זמנית ל-2 דקות`;
          void triggerGatewayBlock(me, reason, recentCount, ANTI_FLOOD_LIMITS.GATEWAY_BLOCK_MS).then(
            (blockedUntilMs) => {
              void logFloodIncident(me, {
                type: 'gateway_flood_block',
                severity: 'critical',
                action: 'gateway',
                requestsInWindow: recentCount,
                windowSeconds: Math.round(ANTI_FLOOD_LIMITS.GATEWAY_INCIDENT_WINDOW_MS / 1000),
                blockedUntilMs,
                reason,
              });
            },
          );
        }

        seenIncidentIdsRef.current = new Set(list.map((i) => i.id));
        initialIncidentsLoadedRef.current = true;
        setFloodIncidents(list);
      },
      () => {
        // Non-fatal fallback
      },
    );
    return unsubscribe;
  }, [isStaff, isGatewayBlocked, me, showToast]);

  // Countdown ticker runs ONLY while cooldown, suspension, or gateway block is active
  useEffect(() => {
    if (!isCooldownActive && !isUserSuspended && !isGatewayBlocked) return;
    const timer = window.setInterval(() => setFloodTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isCooldownActive, isUserSuspended, isGatewayBlocked]);

  const reportAndShowFloodEvent = useCallback(
    (params: {
      type: FloodIncidentType;
      severity: FloodIncidentSeverity;
      action: FloodIncidentAction;
      reason: string;
      requestsInWindow: number;
      windowSeconds: number;
      suspendUser?: boolean;
      suspendedUntilMs?: number;
      modalKind: 'suspension' | 'gateway' | 'rate_limit';
    }) => {
      const now = Date.now();
      let finalSuspMs = params.suspendedUntilMs ?? 0;
      if (params.suspendUser && finalSuspMs <= now) {
        finalSuspMs = applyUserSuspension(me.uid, now);
      }

      setFloodTick(now);
      setFloodModal({
        open: true,
        kind: params.modalKind,
        reason: params.reason,
      });

      if (params.suspendUser && finalSuspMs > now) {
        void applyRemoteUserSuspension(me, finalSuspMs);
      }

      if (shouldWriteIncidentToDb(me.uid, params.type, now)) {
        void logFloodIncident(me, {
          type: params.type,
          severity: params.severity,
          roomId: activeRoom?.roomId || '',
          action: params.action,
          requestsInWindow: params.requestsInWindow,
          windowSeconds: params.windowSeconds,
          suspendedUntilMs: finalSuspMs,
          blockedUntilMs: params.modalKind === 'gateway' ? remoteGatewayBlockedUntilMs : 0,
          reason: params.reason,
        });
      }
    },
    [activeRoom?.roomId, me, remoteGatewayBlockedUntilMs],
  );

  useEffect(() => {
    if (me.role !== 'super_admin') {
      setPendingTeacherRequestsCount(0);
      return;
    }
    const q = query(
      collection(db, 'teacherRequests'),
      where('status', '==', 'pending'),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setPendingTeacherRequestsCount(snapshot.size);
      },
      () => {
        // Non-fatal badge sync
      },
    );
    return unsubscribe;
  }, [me.role]);

  useEffect(() => {
    if (me.role !== 'super_admin') {
      setNewFeedbackCount(0);
      return;
    }
    const q = query(
      collection(db, 'teacherFeedback'),
      where('status', '==', 'new'),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setNewFeedbackCount(snapshot.size);
      },
      () => {
        // Non-fatal badge sync
      },
    );
    return unsubscribe;
  }, [me.role]);

  useEffect(() => {
    setMembers([]);
    if (!activeRoomId) return;
    const membersQuery = query(
      collection(db, 'rooms', activeRoomId, 'members'),
      limit(4),
    );
    const unsubscribe = onSnapshot(
      membersQuery,
      (snapshot) => {
        setMembers(snapshot.docs.map((d) => d.data() as RoomMemberDoc));
      },
      () => {
        // Ignore transient permission errors while switching rooms
      },
    );
    return unsubscribe;
  }, [activeRoomId]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'active') return;
    setMeetingTick(Date.now());
    const timer = window.setInterval(() => setMeetingTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeRoom?.roomId, activeRoom?.status]);

  useEffect(() => {
    const peerHandNow = Boolean(peerMember?.handRaised);
    if (peerHandNow && !prevPeerHandRef.current && peerMember) {
      showToast(
        isStudent
          ? `${peerMember.displayName} הֵרִים יָד`
          : `${peerMember.displayName} הרים יד`,
      );
    }
    prevPeerHandRef.current = peerHandNow;
  }, [peerMember?.uid, peerMember?.handRaised, peerMember?.displayName, isStudent, showToast]);

  useEffect(() => {
    setPeerTyping(false);
    setSendError(null);
    decryptedCacheRef.current.clear();
    if (
      !activeRoomId ||
      !activeRoom ||
      activeRoom.status === 'closed' ||
      activeRoom.status === 'archived' ||
      activeRoom.status === 'pending_approval'
    ) {
      setRawMessages([]);
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    setMessagesLoading(true);
    const messagesQuery = query(
      collection(db, 'rooms', activeRoomId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(120),
    );
    const unsubscribe = onSnapshot(
      messagesQuery,
      (snapshot) => {
        setRawMessages(snapshot.docs.map((d) => d.data() as MessageDoc));
        setMessagesLoading(false);
      },
      () => {
        // Room likely just closed and content was wiped; clear local messages cleanly.
        setRawMessages([]);
        setMessages([]);
        setMessagesLoading(false);
      },
    );
    return unsubscribe;
  }, [activeRoomId, activeRoom?.status]);

  // Decrypt incoming encrypted messages strictly inside browser memory
  useEffect(() => {
    if (rawMessages.length === 0) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    void (async () => {
      const next: DecryptedMessage[] = await Promise.all(
        rawMessages.map(async (msg) => {
          const cacheKey = `${msg.id}:${msg.ciphertext}`;
          const cached = decryptedCacheRef.current.get(cacheKey);
          if (cached) {
            return { ...msg, text: cached.text, tokens: cached.tokens };
          }
          if (!aesKey) {
            return { ...msg, text: '', tokens: [], decryptFailed: true };
          }
          try {
            const payload = await decryptRoomPayload(aesKey, msg.ciphertext, msg.iv);
            decryptedCacheRef.current.set(cacheKey, payload);
            return { ...msg, text: payload.text, tokens: payload.tokens };
          } catch {
            return { ...msg, text: '', tokens: [], decryptFailed: true };
          }
        }),
      );
      if (!cancelled) {
        setMessages(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [rawMessages, aesKey]);

  useEffect(() => {
    if (isRoomClosed && p2pStatus !== 'idle') {
      void disconnectLan(false);
    }
  }, [isRoomClosed, p2pStatus, disconnectLan]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeRoomId]);

  useEffect(() => {
    if (!activeRoomId || !me.uid) return;
    const mine = members.find((m) => m.uid === me.uid);
    if (mine) {
      void markMemberRead(activeRoomId, {
        ...mine,
        displayName: me.displayName,
        orgHandle: me.orgHandle,
        domain: me.domain,
        stationLabel: me.stationLabel,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Warn teacher before closing interface while active conversations are open,
  // and attempt best-effort close & wipe on pagehide.
  const openRoomsForTeacherRef = useRef<RoomDoc[]>([]);
  useEffect(() => {
    if (!isStaff) {
      openRoomsForTeacherRef.current = [];
      return;
    }
    openRoomsForTeacherRef.current = allManagedRooms.filter(
      (r) =>
        (r.status === 'active' || r.status === 'waiting') &&
        r.participantIds.includes(me.uid),
    );
  }, [isStaff, allManagedRooms, me.uid]);

  useEffect(() => {
    if (!isStaff) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (openRoomsForTeacherRef.current.length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handlePageHide = () => {
      for (const room of openRoomsForTeacherRef.current) {
        void closeAndWipeRoom(room, me.uid);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isStaff, me.uid]);

  const handleSignOutClick = useCallback(() => {
    stopSpeech();
    const cleanupPromises: Promise<unknown>[] = [markMyPresenceOffline(me.uid)];
    if (isStaff && openRoomsForTeacherRef.current.length > 0) {
      for (const room of openRoomsForTeacherRef.current) {
        cleanupPromises.push(closeAndWipeRoom(room, me.uid));
      }
    }
    void Promise.allSettled(cleanupPromises).finally(() => {
      onSignOut();
    });
  }, [isStaff, me.uid, onSignOut]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      if (roomFilter !== 'all' && room.type !== roomFilter) return false;
      if (!q) return true;
      return (
        room.title.toLowerCase().includes(q) ||
        room.lastMessageText.toLowerCase().includes(q) ||
        room.stationCode.toLowerCase().includes(q)
      );
    });
  }, [rooms, roomFilter, searchQuery]);

  const handleOpenModal = (tab: 'email' | 'code', code = '') => {
    setModalInitialTab(tab);
    setModalInitialCode(code);
    setModalOpen(true);
  };

  const handleSelectSymbol = useCallback(
    (token: SymbolToken) => {
      if (!activeRoom) {
        handleOpenModal('code');
        showToast('בחרו או פתחו חדר כדי להתחיל לשלוח סמלים');
        return;
      }
      if (activeRoom.status === 'pending_approval') {
        showToast('השיחה ממתינה לאישור מורה לפני פתיחה');
        return;
      }
      if (activeRoom.status === 'closed' || activeRoom.status === 'archived') {
        showToast('השיחה נסגרה ואינה פעילה');
        return;
      }
      if (activeRoom.status !== 'active') {
        showToast('ממתין להצטרפות המחשב השני');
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
      if (p2pStatus === 'connected') {
        const now = Date.now();
        if (now - lastTypingSentRef.current > 1200) {
          lastTypingSentRef.current = now;
          sendPacket({ type: 'typing', ts: now });
        }
      }
    },
    [activeRoom, p2pStatus, sendPacket, showToast, speak],
  );

  const handleUndoToken = () => {
    const next = removeLastSyncedUnit(composerTokens, manualText);
    setComposerTokens(next.tokens);
    setManualText(next.manualText);
  };

  const handleClearComposer = () => {
    if (composerTokens.length === 0 && !manualText) return;
    setClearedBackup({ tokens: composerTokens, manualText });
    setComposerTokens([]);
    setManualText('');
    setSendError(null);
  };

  const handleSpeakComposer = () => {
    const trimmed = manualText.trim();
    const extraTokens = trimmed
      ? trimmed.split(/\s+/).filter(Boolean).map((word) => ({ word }))
      : [];
    const tokensForSpeech = [...composerTokens, ...extraTokens];
    if (tokensForSpeech.length === 0) {
      showToast('אין משפט להקראה');
      return;
    }
    speakTokens(tokensForSpeech, true);
  };

  const submitMessage = async () => {
    if (!activeRoom || sending || activeRoom.status !== 'active') {
      if (activeRoom?.status === 'pending_approval') {
        showToast('לא ניתן לשלוח הודעות לפני אישור מורה');
      }
      return;
    }
    if (!aesKey || !e2eeReady) {
      showToast('ממתין שהמשתתף השני יפתח את החדר להשלמת הצפנה מקצה לקצה');
      return;
    }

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

    const combinedTokens = [...composerTokens, ...extraTokens].slice(0, LIMITS.TOKEN_COUNT_MAX);
    const fullText = joinSentenceWithPrepositions(combinedTokens, false).trim();

    if (!fullText) {
      showToast('בחרו סמל או הקלידו מילה לפני השליחה');
      return;
    }

    // Anti-flood protection: gateway block, 1-min suspension, spam sequence & hard 1 req / 10s cap
    const floodCheck = checkUserActionAllowed({
      uid: me.uid,
      isStaff,
      action: 'message',
      remoteSuspendedUntilMs: remoteRateLimit.suspendedUntilMs,
      remoteLastActionAtMs: remoteRateLimit.lastActionAtMs,
      remoteGatewayBlockedUntilMs,
      textToCheck: fullText,
    });
    if (!floodCheck.allowed) {
      const modalKind =
        floodCheck.code === 'gateway_blocked'
          ? 'gateway'
          : floodCheck.code === 'suspended' || floodCheck.code === 'spam'
            ? 'suspension'
            : 'rate_limit';
      const severity: FloodIncidentSeverity =
        modalKind === 'gateway' ? 'critical' : modalKind === 'suspension' ? 'high' : 'warning';
      setSendError(floodCheck.reason);
      reportAndShowFloodEvent({
        type: floodCheck.incidentType || 'rate_limit',
        severity,
        action: 'message',
        reason: floodCheck.reason,
        requestsInWindow: floodCheck.requestsInWindow,
        windowSeconds: floodCheck.windowSeconds,
        suspendUser: floodCheck.shouldSuspend,
        suspendedUntilMs: floodCheck.suspendedUntilMs,
        modalKind,
      });
      return;
    }

    // Check offensive / violent language filter before encryption & sending
    const matchedWords = findBlockedMatches(fullText, moderationWords);
    if (matchedWords.length > 0) {
      const excerpt = buildSafeExcerpt(fullText);
      void createModerationAlert(me, activeRoom, matchedWords, excerpt, blockSending);
      if (blockSending) {
        setSendError(
          'ההודעה לא נשלחה מכיוון שזוהתה בה מילה שאינה מתאימה לשיח בטוח. נשלחה התראה למורה.',
        );
        showToast('ההודעה נחסמה ונשלחה התראה למורה');
        return;
      }
    }

    const prevTokens = composerTokens;
    const prevManual = manualText;
    setSending(true);
    setSendError(null);
    setComposerTokens([]);
    setManualText('');
    speak(fullText);

    try {
      const mode = p2pStatus === 'connected' ? 'lan_p2p' : 'cloud';
      const id = await sendRoomMessage(activeRoom.roomId, me, aesKey, fullText, mode, combinedTokens);
      setFloodTick(Date.now());
      if (mode === 'lan_p2p') {
        sendPacket({ type: 'message_hint', ts: Date.now(), messageId: id });
      }
      // Update local privacy-first bigram habits ONLY for clean sent messages
      if (matchedWords.length === 0) {
        learnFromSentWords(me.uid, fullText.split(/\s+/), moderationWords);
        setHabitVersion((v) => v + 1);
      }
    } catch (err) {
      setComposerTokens(prevTokens);
      setManualText(prevManual);
      setSendError(err instanceof Error ? err.message : 'שליחת ההודעה נכשלה.');
    } finally {
      setSending(false);
    }
  };

  const handleComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const applyCompleteSuggestion = (sug: SentenceSuggestion) => {
    setSendError(null);
    setManualText((prev) => {
      const trimmedEnd = prev.trimEnd();
      const lastSpace = trimmedEnd.lastIndexOf(' ');
      const prefix = lastSpace >= 0 ? `${trimmedEnd.slice(0, lastSpace + 1)}` : '';
      return `${prefix}${sug.word} `;
    });
    speak(sug.word);
    window.requestAnimationFrame(() => manualInputRef.current?.focus());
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
    if (e.key === 'Enter') {
      e.preventDefault();
      const enterCheck = registerEnterPress(me.uid);
      if (enterCheck.flooded) {
        const reason = `זוהתה הצפת מקש Enter (${enterCheck.count} לחיצות ב-3 שניות) — המשתמש הושהה לדקה`;
        setSendError(reason);
        reportAndShowFloodEvent({
          type: 'enter_flood',
          severity: 'high',
          action: 'enter_key',
          reason,
          requestsInWindow: enterCheck.count,
          windowSeconds: Math.round(ANTI_FLOOD_LIMITS.ENTER_FLOOD_WINDOW_MS / 1000),
          suspendUser: true,
          suspendedUntilMs: enterCheck.suspendedUntilMs,
          modalKind: 'suspension',
        });
        return;
      }
      void submitMessage();
    }
  };

  const handleManualChange = (val: string) => {
    const reconciled = reconcileSyncedTextEdit(
      val,
      composerTokens,
      effectiveNiqqud,
      niqqudLookup,
    );
    const slicedManual = reconciled.manualText.slice(0, LIMITS.MESSAGE_TEXT_MAX);
    // Catch extreme live repeated-character bursts immediately (8+ identical chars in a row)
    if (!isUserSuspended && slicedManual.length > manualText.length) {
      const liveSpam = detectTextSpam(slicedManual, 'live');
      if (liveSpam.isSpam) {
        setComposerTokens(reconciled.tokens);
        setManualText('');
        const reason = `${liveSpam.reason} — המשתמש הושהה לדקה`;
        setSendError(reason);
        reportAndShowFloodEvent({
          type: 'char_spam',
          severity: 'high',
          action: 'text_input',
          reason,
          requestsInWindow: 1,
          windowSeconds: Math.round(ANTI_FLOOD_LIMITS.USER_SUSPENSION_MS / 1000),
          suspendUser: true,
          modalKind: 'suspension',
        });
        return;
      }
    }
    setComposerTokens(reconciled.tokens);
    setManualText(slicedManual);
    if (p2pStatus === 'connected') {
      const now = Date.now();
      if (now - lastTypingSentRef.current > 1200) {
        lastTypingSentRef.current = now;
        sendPacket({ type: 'typing', ts: now });
      }
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.search = '';
      if (activeRoom?.stationCode) {
        url.searchParams.set('code', activeRoom.stationCode);
      }
      await navigator.clipboard.writeText(url.toString());
      showToast(
        activeRoom?.stationCode
          ? `קישור החדר הועתק (${activeRoom.stationCode})`
          : 'קישור האפליקציה הועתק',
      );
    } catch {
      showToast(activeRoom?.stationCode ? `קוד החדר: ${activeRoom.stationCode}` : 'העתקה נחסמה');
    }
  };

  const handleCopyWaitCode = async () => {
    if (!activeRoom?.stationCode) return;
    try {
      await navigator.clipboard.writeText(activeRoom.stationCode);
      setCopiedWaitCode(true);
      showToast('קוד החדר הועתק');
      setTimeout(() => setCopiedWaitCode(false), 1800);
    } catch {
      showToast(`קוד החדר: ${activeRoom.stationCode}`);
    }
  };

  const handleSaveStationLabel = async () => {
    setStationSaving(true);
    try {
      const updated = await updateUserStationLabel(me, userEmail, stationDraft);
      onProfileUpdated(updated);
      setEditingStation(false);
      showToast('שם העמדה עודכן');
    } catch {
      setStationDraft(me.stationLabel);
      setEditingStation(false);
    } finally {
      setStationSaving(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!activeRoomId) return;
    await deleteRoomMessage(activeRoomId, msgId);
  };

  const handleApproveActiveRoom = async () => {
    if (!activeRoom) return;
    try {
      const next = await approveRoom(activeRoom);
      showToast(next === 'active' ? 'השיחה אושרה ופתוחה כעת' : 'החדר אושר וממתין לחבר');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'לא ניתן היה לאשר את השיחה');
    }
  };

  const handleCloseAndWipeActiveRoom = async () => {
    if (!activeRoom) return;
    await disconnectLan(true);
    decryptedCacheRef.current.clear();
    setRawMessages([]);
    setMessages([]);
    setComposerTokens([]);
    setManualText('');
    await closeAndWipeRoom(activeRoom, me.uid);
    setInfoDrawerOpen(false);
    showToast('השיחה נסגרה וכל התוכן נמחק לצמיתות');
  };

  const handleOpenDrawerTab = (tab: RoomDrawerTab) => {
    setInfoDrawerTab(tab);
    setInfoDrawerOpen(true);
  };

  const handleLeaveRoomView = async () => {
    await disconnectLan(true);
    setInfoDrawerOpen(false);
    setComposerTokens([]);
    setManualText('');
    setActiveRoomId(null);
    showToast(isStudent ? 'יָצָאתָ מֵהַשִּׂיחָה' : 'יצאת מהתצוגה — החדר נשאר פתוח');
  };

  const handleRenameActiveRoom = async (title: string) => {
    if (!activeRoom) return;
    const updated = await renameRoom(activeRoom, title);
    showToast(`שם השיחה עודכן ל-"${updated}"`);
  };

  const handleToggleChatPaused = async (paused?: boolean) => {
    if (!activeRoom) return;
    const next = typeof paused === 'boolean' ? paused : !isChatPaused;
    try {
      await setRoomChatPaused(activeRoom, next);
      showToast(next ? 'כתיבת התלמיד הוקפאה זמנית' : 'כתיבת התלמיד חודשה');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'לא ניתן היה לעדכן את מצב הכתיבה');
    }
  };

  const handleToggleMyHand = async () => {
    if (!activeRoom || !myMember) return;
    const next = !myHandRaised;
    try {
      await setMemberHandRaised(activeRoom.roomId, myMember, next, true);
      showToast(
        next
          ? isStudent
            ? 'הֵרַמְתָּ יָד'
            : 'היד הורמה'
          : isStudent
            ? 'הַיָּד הוּרְדָה'
            : 'היד הורדה',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'לא ניתן היה לעדכן הרמת יד');
    }
  };

  const handleLowerMemberHand = async (target: RoomMemberDoc) => {
    if (!activeRoom) return;
    try {
      await setMemberHandRaised(activeRoom.roomId, target, false, target.uid === me.uid);
      showToast(target.uid === me.uid ? 'היד הורדה' : `היד של ${target.displayName} הורדה`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'לא ניתן היה להוריד יד');
    }
  };

  const participantsCount = activeRoom ? activeRoom.participantIds.length : 1;

  const connectionSummaryLabel =
    p2pStatus === 'connected'
      ? effectiveNiqqud
        ? 'חִבּוּר יָשִׁיר פָּעִיל'
        : `רשת מקומית פעילה${latencyMs ? ` (${latencyMs}ms)` : ''}`
      : isRoomPending
        ? effectiveNiqqud
          ? 'מַמְתִּין לְאִשּׁוּר מוֹרָה'
          : 'ממתין לאישור מורה'
        : activeRoom?.status === 'waiting'
          ? effectiveNiqqud
            ? 'מַמְתִּין לְחָבֵר'
            : 'ממתין לחבר'
          : isRoomClosed
            ? effectiveNiqqud
              ? 'שִׂיחָה סְגוּרָה'
              : 'שיחה סגורה'
            : activeRoom
              ? effectiveNiqqud
                ? 'חִבּוּר פָּעִיל'
                : 'סנכרון חי פעיל'
              : effectiveNiqqud
                ? 'מוּכָן לְחִבּוּר'
                : 'מוכן לחיבור';

  return (
    <>
      {practiceOpen || !conversationEnabled ? (
        <PracticeWorkspace
          mode="member"
          defaultNiqqud={isStudent}
          customSymbols={combinedCustomSymbols}
          userProfile={me}
          userEmail={userEmail}
          assignedDomains={myAssignedDomains}
          conversationEnabled={conversationEnabled}
          onlineUsersCount={isStaff ? onlineUsersCount : undefined}
          onBack={() => {
            if (conversationEnabled) setPracticeOpen(false);
          }}
          onSwitchToChat={conversationEnabled ? () => setPracticeOpen(false) : undefined}
          onOpenAdminPanel={
            isStaff
              ? () => {
                  setAdminInitialTab('online');
                  setAdminOpen(true);
                }
              : undefined
          }
          onSignOut={handleSignOutClick}
        />
      ) : (
        <div
          dir="rtl"
          className={`${
            isEssential ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
          } bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]`}
        >
      {/* Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 pt-[env(safe-area-inset-top)] shrink-0">
        <div
          className={`max-w-[1680px] mx-auto flex items-center justify-between ${
            isEssential ? 'px-2 h-12 gap-1.5' : 'px-3 sm:px-5 lg:px-6 h-14 gap-2 sm:gap-3'
          }`}
        >
          {/* Start (Right in RTL): Rooms Drawer + Compact Brand */}
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setRoomsDrawerOpen(true)}
              aria-label="רשימת חדרים ושיחות"
              className="w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-8 h-8 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0 hidden md:block"
            />
            <span className={`brand-wordmark font-bold text-slate-900 truncate whitespace-nowrap leading-none ${isEssential ? 'hidden sm:inline text-base' : 'hidden min-[440px]:inline text-base sm:text-lg'}`}>
              חברימ<span className="text-[#2571AD]">.</span>ות
            </span>
          </div>

          {/* Center: Prominent Practice <-> Chat Switcher */}
          <ModeToggleSwitch
            activeMode="chat"
            useNiqqud={effectiveNiqqud}
            onSelectPractice={() => setPracticeOpen(true)}
          />

          {/* End (Left in RTL): Connect + Speech + Regulation Popover + Tools Popover + Safe Exit */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenModal('code')}
              aria-label={connectButtonLabel}
              title={connectButtonLabel}
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 lg:w-auto lg:h-auto lg:min-h-[38px] lg:px-3.5 lg:py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">{connectButtonLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setToolsMenuOpen((prev) => !prev)}
              aria-label={`${displayNickname} · ${getFullRoleTitle(me.role, effectiveNiqqud)}`}
              title={`${displayNickname} · ${getFullRoleTitle(me.role, effectiveNiqqud)}`}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-xs transition-colors cursor-pointer shrink-0 max-w-[165px] md:max-w-[215px] lg:max-w-[245px]"
            >
              <span className="font-bold text-slate-800 truncate max-w-[82px] md:max-w-[120px] lg:max-w-[150px]">
                {displayNickname}
              </span>
              <UserRoleBadge role={me.role} useNiqqud={effectiveNiqqud} />
            </button>

            <button
              type="button"
              aria-pressed={speechEnabled}
              aria-label={speechEnabled ? 'הקראה פעילה — לחץ לכיבוי' : 'כבוי — לחץ להפעלת הקראה'}
              title={speechEnabled ? 'הקראה פעילה (לחץ לכיבוי)' : 'כבוי (לחץ להפעלה)'}
              onClick={() => {
                const next = toggleSpeech();
                showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית כבויה');
              }}
              className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 lg:w-auto lg:h-auto lg:min-h-[38px] lg:px-3 lg:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
              <span className="hidden lg:inline">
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
                if (
                  activeRoom &&
                  canSendInRoom &&
                  e2eeReady &&
                  aesKey &&
                  !isGatewayBlockedForMe &&
                  !isUserSuspended &&
                  !isCooldownActive
                ) {
                  const mode = p2pStatus === 'connected' ? 'lan_p2p' : 'cloud';
                  void sendRoomMessage(activeRoom.roomId, me, aesKey, spokenText, mode, [
                    { word: displayWord, emoji },
                  ])
                    .then(() => showToast(`נשלח: ${spokenText}`))
                    .catch(() => {
                      setComposerTokens((prev) =>
                        prev.length >= LIMITS.TOKEN_COUNT_MAX
                          ? prev
                          : [...prev, { word: displayWord, emoji }],
                      );
                      showToast(spokenText);
                    });
                } else {
                  setComposerTokens((prev) =>
                    prev.length >= LIMITS.TOKEN_COUNT_MAX
                      ? prev
                      : [...prev, { word: displayWord, emoji }],
                  );
                  showToast(spokenText);
                }
              }}
              onOpenSchedule={() => setScheduleOpen(true)}
            />

            {/* Consolidated Tools, Management & User Popover */}
            <div ref={toolsMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={toolsMenuOpen}
                aria-label="כלים, נגישות, ניהול ופרטי משתמש"
                onClick={() => setToolsMenuOpen((prev) => !prev)}
                className={`relative inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolsMenuOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">{effectiveNiqqud ? 'כֵּלִים' : 'כלים'}</span>
                {staffBadgeCount > 0 && (
                  <span className="lg:static absolute -top-1 -left-1 px-1 lg:px-1.5 py-0.5 text-[9px] lg:text-[10px] font-bold bg-rose-500 text-white rounded-md tabular-nums leading-none">
                    {staffBadgeCount}
                  </span>
                )}
                <ChevronDown
                  className={`hidden lg:inline-block w-3.5 h-3.5 shrink-0 transition-transform ${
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
                    aria-label="תפריט כלים, ניהול ופרטי משתמש"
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

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            openHelp('getting-started');
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer text-right"
                        >
                          <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>{effectiveNiqqud ? 'מַדְרִיךְ' : 'מדריך שימוש'}</span>
                        </button>

                        <div className="px-2 py-0.5">
                          <PWAInstallButton compact />
                        </div>
                      </>
                    )}

                    <div className="my-1 border-t border-slate-100" />
                    <div className="px-3 pt-1 pb-0.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Shield className="w-3.5 h-3.5 text-slate-500" />
                        <span>
                          ניהול · {getManagementStatusLabel(me.role, effectiveNiqqud)}
                        </span>
                      </span>
                      <span className="font-semibold text-slate-700">
                        {getFullRoleTitle(me.role, effectiveNiqqud)}
                      </span>
                    </div>

                    {isStaff && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setAdminInitialTab(
                            newFloodIncidentsCount > 0
                              ? 'security'
                              : newAlertsCount > 0
                                ? 'alerts'
                                : pendingTeacherRequestsCount > 0 && me.role === 'super_admin'
                                  ? 'teachers'
                                  : newFeedbackCount > 0 && me.role === 'super_admin'
                                    ? 'feedback'
                                    : !conversationEnabled
                                      ? 'online'
                                      : 'approvals',
                          );
                          setAdminOpen(true);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Shield className="w-4 h-4 text-slate-700 shrink-0" />
                          <span>{me.role === 'super_admin' ? 'ניהול על ובקרה' : 'לוח ניהול ובקרה'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {onlineUsersCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-md tabular-nums">
                              {onlineUsersCount} מחוברים
                            </span>
                          )}
                          {staffBadgeCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-md tabular-nums">
                              {staffBadgeCount}
                            </span>
                          )}
                        </span>
                      </button>
                    )}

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

                    {isStaff && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setFeedbackSource('workspace');
                          setFeedbackOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#F5F1FC] hover:text-[#3B266B] transition-colors cursor-pointer text-right"
                      >
                        <MessageSquarePlus className="w-4 h-4 text-[#6847B0] shrink-0" />
                        <span>משוב למפתח</span>
                      </button>
                    )}

                    {isStudent && !isFocusMode && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          setTeacherReqOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#18442D] hover:bg-[#EFF8F3] transition-colors cursor-pointer text-right"
                      >
                        <UserPlus className="w-4 h-4 text-[#2B8255] shrink-0" />
                        <span>בקשת הצטרפות לצוות ומאגר</span>
                      </button>
                    )}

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
                      <div className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-[#F0F7FC] border border-[#C5DFEF] text-[#2571AD] flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {displayNickname}
                            </span>
                            <UserRoleBadge role={me.role} useNiqqud={effectiveNiqqud} fullLabel />
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {connectionSummaryLabel}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono truncate" dir="ltr">
                            {userEmail || formatOrgAddress(me.orgHandle, me.domain)}
                          </div>
                          {me.stationLabel && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-600">
                              <span className="truncate">עמדה: {me.stationLabel}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setToolsMenuOpen(false);
                                  setRoomsDrawerOpen(true);
                                  setEditingStation(true);
                                }}
                                aria-label="ערוך שם עמדה"
                                className="text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          {myAssignedDomains.length > 0 && (
                            <div className="text-[10px] text-slate-400 truncate">
                              {myAssignedDomains.join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          handleSignOutClick();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>התנתק מהמערכת</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {activeRoom && (
              <SafeExitButton
                isStudent={isStudent}
                canEndAndWipe={canManageHost && !isRoomClosed}
                useNiqqud={effectiveNiqqud}
                onLeave={() => void handleLeaveRoomView()}
                onEndAndWipe={() => void handleCloseAndWipeActiveRoom()}
              />
            )}
          </div>
        </div>
        {/* Slim mobile identity bar: username/nickname + role badge without crowding header row */}
        <div className="flex sm:hidden items-center justify-between gap-2 px-2.5 py-1 border-t border-slate-100 bg-slate-50/90">
          <button
            type="button"
            onClick={() => handleOpenModal('code')}
            className="inline-flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-slate-800 cursor-pointer"
          >
            <Link2 className="w-3 h-3 text-blue-600 shrink-0" />
            <span className="truncate">{displayNickname}</span>
          </button>
          <UserRoleBadge role={me.role} useNiqqud={effectiveNiqqud} fullLabel />
        </div>
      </header>

      {/* Gateway Flood Block Banner (visible to all while active; instant unlock for staff) */}
      {isGatewayBlocked && (
        <div
          role="alert"
          className="bg-[#FDF2F4] border-b border-[#EBC0CA] px-3 sm:px-6 py-2.5"
        >
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#5C1F2F] font-semibold">
              <AlertTriangle className="w-4 h-4 text-[#B3435E] shrink-0" />
              <span>
                {isStudent
                  ? `הַשִּׂיחָה נֶעֶצְרָה לִזְמַן קָצָר עֵקֶב הַרְבֵּה הוֹדָעוֹת (${formatCountdown(cooldownStatus.gatewayRemainingMs)}).`
                  : `חסימת מבוא זמנית פעילה (${formatCountdown(cooldownStatus.gatewayRemainingMs)}) · ${gatewayState?.reason || 'זוהתה הצפת בקשות'}`}
              </span>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => void clearGatewayBlock(me)}
                className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                שחרר חסימת מבוא
              </button>
            )}
          </div>
        </div>
      )}

      {/* Teacher & Super Admin live Flood Incident Popup Banner */}
      {isStaff && staffIncidentPopup && (
        <div
          role="alertdialog"
          aria-label="התראת הצפה חדשה"
          className="fixed top-16 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-[60] bg-white border-2 border-rose-300 rounded-2xl shadow-2xl p-4 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#5C1F2F]">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {staffIncidentPopup.type === 'gateway_flood_block'
                  ? 'התראת חירום: חסימת מבוא הופעלה'
                  : `התראת הצפה: ${staffIncidentPopup.userName}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStaffIncidentPopup(null)}
              aria-label="סגור התראת הצפה"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">{staffIncidentPopup.reason}</p>
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500">
            <span className="font-mono" dir="ltr">
              {staffIncidentPopup.sourceGroup}
            </span>
            <button
              type="button"
              onClick={() => {
                setStaffIncidentPopup(null);
                setAdminInitialTab('security');
                setAdminOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              צפה ביומן האירועים
            </button>
          </div>
        </div>
      )}

      {/* Main Balanced Workspace Grid — Full-Height 30-35% Right Chat / 65-70% Left Composer + Symbol Board; Tabbed on compact/tablet prioritizing Board above fold */}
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
              <MessageSquare className="w-3.5 h-3.5 text-[#2B8255]" />
              <span>{effectiveNiqqud ? 'שִׂיחָה' : 'שיחה'}</span>
              {messages.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold tabular-nums leading-none">
                  {messages.length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Right Narrow Chat Panel (30-35% in RTL) */}
        <section
          className={`${
            !isDesktop && mobilePane !== 'chat' ? 'hidden' : 'flex'
          } w-full lg:w-[32%] lg:min-w-[300px] lg:max-w-[420px] ${
            !isDesktop ? 'flex-1 min-h-0' : 'shrink-0'
          } bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex-col overflow-hidden`}
          aria-label="חלון שיחה"
        >
          {/* Calm Conversation Header with compact lock + participants meta (CHG-011/014) */}
          <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center shrink-0">
                {activeRoom?.type === 'lan_pair' ? (
                  <Monitor className="w-4 h-4" strokeWidth={2} />
                ) : (
                  <MessageSquare className="w-4 h-4" strokeWidth={2} />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-slate-900 truncate leading-normal">
                  {activeRoom
                    ? (peerMember?.displayName || activeRoom.title || '').replace(
                        /^עמדת\s+עמדת(\s|$)/,
                        'עמדת$1',
                      )
                    : isStudent
                      ? 'חֶדֶר שִׂיחָה'
                      : 'חדר שיחה'}
                </h1>
                <div className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1.5">
                  {activeRoom ? (
                    <>
                      <span>
                        {participantsCount > 1
                          ? isStudent
                            ? `${participantsCount} מִשְׁתַּתְּפִים`
                            : `${participantsCount} משתתפים`
                          : isStudent
                            ? 'מִשְׁתַּתֵּף 1'
                            : 'משתתף 1'}
                      </span>
                      {meetingDurationLabel && activeRoom.status === 'active' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700 tabular-nums" dir="ltr">
                            {meetingDurationLabel}
                          </span>
                        </>
                      )}
                      {activeRoom.status === 'active' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              e2eeReady ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            {e2eeReady
                              ? isStudent
                                ? 'מוּגָן'
                                : 'מוצפן'
                              : isStudent
                                ? 'מַכִין הֲגָנָה'
                                : 'מחליף מפתחות'}
                          </span>
                          <InfoHelpButton
                            topicId="encryption"
                            onOpenHelp={openHelp}
                            label="הסבר על הצפנה ואבטחה"
                          />
                        </>
                      )}
                      {isChatPaused && activeRoom.status === 'active' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-semibold">
                            {isStudent ? 'מוּקְפָּא' : 'כתיבה מוקפאת'}
                          </span>
                        </>
                      )}
                      {activeRoom.stationCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-700" dir="ltr">
                            {activeRoom.stationCode}
                          </span>
                        </>
                      )}
                      {peerTyping && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-600 font-medium">
                            {isStudent ? 'כּוֹתֵב...' : 'מקליד...'}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <span>
                      {isStudent
                        ? 'פִּתְחוּ חֶדֶר אוֹ הִתְחַבְּרוּ בְּקוֹד'
                        : 'פתחו חדר או התחברו בקוד'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {P2P_ENABLED && activeRoom && activeRoom.status === 'active' && peerUid && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      p2pStatus === 'connected' ? void disconnectLan(true) : void connectLan()
                    }
                    disabled={p2pStatus === 'connecting'}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                      p2pStatus === 'connected'
                        ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p2pStatus === 'connected'
                      ? 'נתק LAN'
                      : p2pStatus === 'connecting'
                        ? 'מתחבר...'
                        : 'חבר LAN'}
                  </button>
                </>
              )}
              {activeRoom ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenDrawerTab('participants')}
                    aria-label="פתח חלונית משתתפים"
                    title="משתתפים"
                    className="h-8 px-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span className="tabular-nums">{participantsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDrawerTab('details')}
                    aria-label="פרטי חיבור ואבטחה"
                    title="פרטי חיבור ואבטחה"
                    className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <InfoHelpButton
                  topicId="connect-room"
                  onOpenHelp={openHelp}
                  label="איך מתחברים לחדר?"
                  size="sm"
                />
              )}
            </div>
          </div>

          {/* Live Raised-Hand Notification Bar */}
          {activeRoom && activeRoom.status === 'active' && raisedMembers.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-950"
            >
              <div className="flex items-center gap-2 min-w-0 font-semibold">
                <Hand className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="truncate">
                  {raisedMembers.length === 1
                    ? raisedMembers[0].uid === me.uid
                      ? isStudent
                        ? 'הַיָּד שֶׁלְּךָ מוּרֶמֶת'
                        : 'היד שלך מורמת'
                      : isStudent
                        ? `${raisedMembers[0].displayName} הֵרִים יָד`
                        : `${raisedMembers[0].displayName} הרים יד`
                    : `${raisedMembers.length} ידיים מורמות בשיחה`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(canManageHost || raisedMembers.some((m) => m.uid === me.uid)) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = canManageHost
                        ? raisedMembers.find((m) => m.uid !== me.uid) || raisedMembers[0]
                        : myMember;
                      if (target) void handleLowerMemberHand(target);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    הורד יד
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Messages Stream — flex-1, no unnecessary scrollbar when empty (CHG-012) */}
          <div
            className="flex-1 workspace-scroll p-3.5 space-y-3 min-h-[200px] overflow-y-auto bg-[#FAFBFD]"
            aria-live="polite"
          >
            {!activeRoom ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" strokeWidth={1.8} />
                </div>
                <div className="space-y-1 max-w-xs">
                  <div className="text-base font-bold text-slate-900">
                    {isStudent ? 'מוּכָנִים לְדַבֵּר בִּסְמָלִים!' : 'מוכנים לשוחח בסמלים'}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    {isStaff
                      ? 'פתחו חדר חדש, הזינו קוד מהמחשב השני או חפשו תלמיד לפי כתובת Gmail ארגונית.'
                      : 'הַכְנִיסוּ קוֹד חֶדֶר מֵהַמּוֹרָה כְּדֵי לְהִצְטָרֵף לַשִּׂיחָה.'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenModal('code')}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    {isStaff ? 'פתיחת חדר / קוד' : 'הִצְטָרְפוּת עִם קוֹד חֶדֶר'}
                  </button>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => handleOpenModal('email')}
                      className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                    >
                      חיפוש לפי Gmail
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPracticeOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] border border-[#C5E4D3] text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    <PenLine className="w-3.5 h-3.5 text-[#2B8255]" />
                    <span>{isStudent ? 'מָסַךְ אִמּוּן חָפְשִׁי' : 'מסך אימון חופשי'}</span>
                  </button>
                </div>
              </div>
            ) : isRoomPending ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <div className="text-base font-bold text-slate-900">
                    {isStudent ? 'חֶדֶר הַמְתָּנָה · מַמְתִּין לְאִשּׁוּר' : 'חדר המתנה · ממתין לאישור מורה'}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {isStudent
                      ? 'הַמּוֹרָה תְּאַשֵּׁר אֶת הַכְּנִיסָה מִיָּד, וְאָז נוּכַל לְדַבֵּר בְּיַחַד.'
                      : 'בדומה לחדר המתנה ב-Zoom / Meet, השיחה תיפתח לשליחה ולהצטרפות מיד לאחר אישור המורה.'}
                  </p>
                </div>
                {activeRoom.stationCode && (
                  <div
                    dir="ltr"
                    className="text-lg font-mono font-bold tracking-[0.22em] text-slate-700 bg-white border border-slate-200 rounded-xl px-4 py-1.5 tabular-nums"
                  >
                    {activeRoom.stationCode}
                  </div>
                )}
                {isStaff && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleApproveActiveRoom()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      אשר כניסה לשיחה
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCloseAndWipeActiveRoom()}
                      className="px-4 py-2 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                    >
                      דחה ומחק
                    </button>
                  </div>
                )}
              </div>
            ) : isRoomClosed ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <div className="text-base font-bold text-slate-900">
                    {isStudent ? 'הַשִּׂיחָה נִסְגְּרָה וְהַתֹּכֶן נִמְחַק' : 'השיחה נסגרה והתוכן נמחק'}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    {isStudent
                      ? 'כְּדֵי לִשְׁמֹר עַל הַפְּרָטִיּוּת, כָּל הַהוֹדָעוֹת נִמְחֲקוּ.'
                      : 'לשמירה על הפרטיות, כל הודעות השיחה נמחקו לצמיתות ואינן נשמרות במערכת.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenModal('code')}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  {isStaff ? 'פתח חדר שיחה חדש' : 'הצטרף לחדר עם קוד'}
                </button>
              </div>
            ) : messagesLoading ? (
              <div className="space-y-3">
                <div className="h-16 rounded-2xl bg-slate-100 w-3/4" />
                <div className="h-16 rounded-2xl bg-slate-100 w-2/3 mr-auto" />
              </div>
            ) : activeRoom.status === 'waiting' && messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-5 gap-3">
                <div className="text-xs font-semibold text-slate-600">
                  הפגישה מוכנה — שתפו את הקוד או הקישור להצטרפות
                </div>
                <div
                  dir="ltr"
                  className="text-3xl sm:text-4xl font-mono font-bold tracking-[0.26em] text-slate-900 bg-white border border-slate-200 rounded-2xl px-6 py-3 tabular-nums"
                >
                  {activeRoom.stationCode}
                </div>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  העתיקו את הקוד או שלחו קישור ישיר לחבר השני כדי להתחיל את השיחה.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyWaitCode()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    {copiedWaitCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedWaitCode ? 'הועתק' : 'העתק קוד'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    העתק קישור הזמנה
                  </button>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 text-slate-500">
                <p className="text-sm font-medium text-slate-700 leading-relaxed">
                  {isStudent
                    ? 'לַחֲצוּ עַל סְמָלִים מֵהַלּוּחַ כְּדֵי לִבְנוֹת מִשְׁפָּט וְלִשְׁלֹחַ!'
                    : 'לחצו על סמלים מהלוח כדי לבנות משפט ולשלוח הודעה ראשונה.'}
                </p>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isSelf = msg.senderId === me.uid;
                const isLatestPeerMsg =
                  !isSelf &&
                  msgIdx ===
                    (() => {
                      for (let k = messages.length - 1; k >= 0; k--) {
                        if (messages[k].senderId !== me.uid) return k;
                      }
                      return -1;
                    })();
                const tokens =
                  Array.isArray(msg.tokens) && msg.tokens.length > 0
                    ? msg.tokens
                    : textToTokens(msg.text || '');

                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col ${isSelf ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`max-w-[94%] rounded-2xl px-3.5 py-3 border ${
                        isSelf
                          ? 'bg-white border-blue-200/90 text-slate-900 shadow-[0_1px_2px_rgba(37,99,235,0.06)]'
                          : isLatestPeerMsg
                            ? 'bg-[#ECF8F1] border-[#6FC096] ring-1 ring-[#6FC096]/40 text-slate-900 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 mb-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {msg.senderName || 'משתתף'}
                        </span>
                        <span className="font-mono tabular-nums inline-flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5 text-emerald-600" />
                          {formatTime(msg.createdAt) || 'שולח...'} ·{' '}
                          {msg.deliveryMode === 'lan_p2p' ? 'ישיר LAN' : 'ענן'}
                        </span>
                      </div>

                      {msg.decryptFailed ? (
                        <div className="text-xs text-slate-500 italic py-1">
                          הודעה מוצפנת מפגישה קודמת — המפתח אינו זמין בחיבור זה.
                        </div>
                      ) : (
                        <>
                          {/* Modern Fitzgerald-tinted vector pictogram tokens */}
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {tokens.map((tok, i) => {
                              const style = resolveChipStyle(tok.word);
                              const isPunct = isPunctuationWord(tok.word);
                              const punctLabel = isPunct
                                ? getPunctuationDisplayLabel(tok.word, effectiveNiqqud) ?? tok.word
                                : undefined;
                              return (
                                <span
                                  key={`${msg.id}-tok-${i}`}
                                  title={punctLabel}
                                  aria-label={punctLabel}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs sm:text-sm font-semibold ${style.chipClass}`}
                                >
                                  <span className={style.iconTintClass} aria-hidden="true">
                                    <AacPictogram
                                      iconId={resolveIconId(tok.word)}
                                      className="w-4 h-4"
                                    />
                                  </span>
                                  {!isPunct && (
                                    <span>{getDisplayWord(tok.word, effectiveNiqqud, niqqudLookup)}</span>
                                  )}
                                </span>
                              );
                            })}
                          </div>

                          {/* Clean sentence line + subtle actions */}
                          <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                            <span className="text-sm font-medium text-slate-800 leading-relaxed">
                              {getDisplaySentence(msg.text, effectiveNiqqud, niqqudLookup)}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => speak(msg.text, true)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                <Volume2 className="w-3 h-3" />
                                {isStudent ? 'הַקְרֵא' : 'הקרא'}
                              </button>
                              {isSelf && activeRoom.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                  aria-label="מחק הודעה"
                                  className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 w-7 h-7 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* One-tap Quick Chat Replies Bar (CHG-016) */}
          <QuickChatRepliesBar
            useNiqqud={effectiveNiqqud}
            disabled={!canSendInRoom || !e2eeReady || isGatewayBlockedForMe || isUserSuspended}
            onSelectReply={(phrase, emoji) => {
              if (
                activeRoom &&
                canSendInRoom &&
                e2eeReady &&
                aesKey &&
                !isGatewayBlockedForMe &&
                !isUserSuspended &&
                !isCooldownActive
              ) {
                const mode = p2pStatus === 'connected' ? 'lan_p2p' : 'cloud';
                void sendRoomMessage(activeRoom.roomId, me, aesKey, phrase, mode, [
                  { word: phrase, emoji },
                ]).catch((err) =>
                  showToast(err instanceof Error ? err.message : 'שגיאה בשליחת תגובה מהירה'),
                );
              } else {
                speak(phrase, true);
              }
            }}
          />

          {/* Zoom / Google Meet-style Conversation Control Bar (exit moved to top header corner CHG-003) */}
          {activeRoom && (
            <MeetingControlBar
              room={activeRoom}
              isStudent={isStudent}
              canManageHost={canManageHost}
              canRaiseHand={activeRoom.status === 'active' && Boolean(myMember)}
              hideExitButton
              hideSpeechToggle
              speechEnabled={speechEnabled}
              myHandRaised={myHandRaised}
              raisedHandsCount={raisedMembers.length}
              participantsCount={participantsCount}
              chatPaused={isChatPaused}
              onToggleSpeech={() => {
                const next = toggleSpeech();
                showToast(next ? 'הקראה בעברית הופעלה' : 'הקראה בעברית הושתקה');
              }}
              onToggleHand={() => void handleToggleMyHand()}
              onOpenDrawerTab={handleOpenDrawerTab}
              onCopyCode={() => void handleCopyWaitCode()}
              onCopyInviteLink={() => void handleCopyInviteLink()}
              onToggleChatPaused={() => void handleToggleChatPaused()}
              onLeaveRoom={() => void handleLeaveRoomView()}
              onEndAndWipeRoom={() => void handleCloseAndWipeActiveRoom()}
            />
          )}
        </section>

        {/* Left Main Stage (65-70% in RTL): Unified Hybrid Composer ABOVE Symbol Board (CHG-001/002/006) */}
        <div
          className={`${
            !isDesktop && mobilePane !== 'board' ? 'hidden' : 'flex'
          } flex-1 min-w-0 min-h-0 flex-col ${isEssential ? 'gap-1.5' : 'gap-3'}`}
        >
          {/* Unified Single-Row Sentence Composer + Conditional Suggestions */}
          <form
            onSubmit={(e) => {
              if (!canSendInRoom) {
                e.preventDefault();
                handleSpeakComposer();
                return;
              }
              void handleComposerSubmit(e);
            }}
            className={`bg-white border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] shrink-0 ${
              isEssential ? 'rounded-xl p-1.5 space-y-1.5' : 'rounded-2xl p-2.5 sm:p-3 space-y-2'
            }`}
          >
            {activeRoom && activeRoom.status === 'active' && isChatPaused && (
              <div
                role="status"
                className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-950"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <PauseCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  {isStaff
                    ? 'כתיבת התלמיד מוקפאת זמנית — מורים יכולים להמשיך לשלוח הנחיות'
                    : isStudent
                      ? 'הַמּוֹרָה הִקְפִּיאָה זְמַנִּית אֶת הַכְּתִיבָה'
                      : 'המורה הקפיא זמנית את הכתיבה בשיחה'}
                </span>
                {canManageHost && (
                  <button
                    type="button"
                    onClick={() => void handleToggleChatPaused(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    חדש
                  </button>
                )}
              </div>
            )}

            <div className={`flex flex-col md:flex-row md:items-center ${isEssential ? 'gap-1.5 md:gap-2' : 'gap-2'}`}>
              <div className="w-full md:flex-1 md:min-w-0">
                <ComposerSentenceTray
                  compact
                  tokens={composerTokens}
                  useNiqqud={effectiveNiqqud}
                  niqqudLookup={niqqudLookup}
                  disabled={isChatPausedForMe}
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
                    inputRef: manualInputRef,
                    value: syncedTextInputValue,
                    disabled: isChatPausedForMe,
                    maxLength: LIMITS.MESSAGE_TEXT_MAX,
                    placeholder: isRoomPending
                      ? effectiveNiqqud
                        ? 'מַמְתִּין לְאִשּׁוּר מוֹרָה (אֶפְשָׁר לְהַקְרִיא)...'
                        : 'ממתין לאישור מורה (אפשר להרכיב ולהקריא)...'
                      : isChatPausedForMe
                        ? effectiveNiqqud
                          ? 'הַכְּתִיבָה מוּקְפֵּאת כָּרֶגַע...'
                          : 'הכתיבה מוקפאת זמנית על ידי המארח...'
                        : effectiveNiqqud
                          ? 'הַקְלִידוּ מִלָּה חָפְשִׁית...'
                          : 'הקלידו מילה חופשית...',
                    ariaLabel: 'שורת המשפט והקלדה חופשית',
                    onChange: handleManualChange,
                    onKeyDown: handleManualKeyDown,
                  }}
                />
              </div>

              <div className="w-full md:w-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
                {!hasDraftContent && !clearedBackup && !isChatPausedForMe && (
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

                {canSendInRoom ? (
                  <>
                    <button
                      type="submit"
                      disabled={
                        !e2eeReady ||
                        sending ||
                        isGatewayBlockedForMe ||
                        isUserSuspended ||
                        !hasDraftContent
                      }
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-3 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                    >
                      {isUserSuspended
                        ? isStudent
                          ? `מֻשְׁהֶה (${formatCountdown(cooldownStatus.suspendedRemainingMs)})`
                          : `מושהה (${formatCountdown(cooldownStatus.suspendedRemainingMs)})`
                        : isCooldownActive
                          ? isStudent
                            ? `הַמְתֵּן ${formatCountdown(cooldownStatus.cooldownRemainingMs)}`
                            : `המתן ${formatCountdown(cooldownStatus.cooldownRemainingMs)}`
                          : isStudent
                            ? 'שְׁלַח'
                            : 'שלח'}
                      <Send className="w-4 h-4 -scale-x-100 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={handleSpeakComposer}
                      disabled={!hasDraftContent}
                      aria-label="הקרא משפט"
                      title={effectiveNiqqud ? 'הַקְרֵא מִשְׁפָּט' : 'הקרא משפט'}
                      className="w-10 h-10 sm:w-[44px] sm:h-[44px] rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] disabled:opacity-40 text-[#18442D] border border-[#C5E4D3] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleSpeakComposer}
                    disabled={!hasDraftContent}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-3 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-xs sm:text-sm cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                  >
                    <Volume2 className="w-4 h-4 shrink-0" />
                    <span>{isStudent ? 'הַקְרֵא מִשְׁפָּט' : 'הקרא משפט'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleUndoToken}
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
                            handleClearComposer();
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 cursor-pointer transition-colors text-right"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>{isStudent ? 'נַקֵּה הַכֹּל' : 'נקה הכל'}</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {!isChatPausedForMe && (hasDraftContent || showEmptySuggestions) && (
              <SentenceSuggestionBar
                suggestions={sentenceSuggestions}
                useNiqqud={effectiveNiqqud}
                disabled={isChatPausedForMe}
                isPrefixMode={isPrefixTyping}
                canResetHabits={canResetHabits}
                speakOnFocus={a11ySettings.speakSuggestionOnFocus}
                onPreviewSpeak={(word) => speak(word, true)}
                onOpenHelp={openHelp}
                onSelect={(sug: SentenceSuggestion) => {
                  if (sug.mode === 'complete') {
                    applyCompleteSuggestion(sug);
                  } else {
                    setSendError(null);
                    setComposerTokens((prev) => {
                      if (prev.length >= LIMITS.TOKEN_COUNT_MAX) return prev;
                      return [...prev, { word: sug.word, emoji: sug.emoji }];
                    });
                    speak(sug.word);
                  }
                }}
                onResetHabits={() => {
                  clearLearnedHabits(me.uid);
                  setHabitVersion((v) => v + 1);
                  showToast(
                    isStudent ? 'הַלְּמִידָה אֻפְּסָה' : 'למידת ההרגלים המקומית אופסה',
                  );
                }}
              />
            )}

            {sendError && (
              <div
                role="alert"
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 leading-relaxed"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{sendError}</span>
              </div>
            )}
          </form>

          {/* Modern Symbol Library with Fixed Right Vertical Categories & PIN Menu (CHG-007/009/017/020) */}
          <div className="flex-1 min-h-0 flex flex-col">
            <SymbolBoard
              boardMode="messenger"
              onSelectSymbol={handleSelectSymbol}
              onPreviewSpeak={(word) => speak(word, true)}
              onSelectFamily={(label) => speak(label)}
              onOpenHelp={openHelp}
              onOpenTemplates={() => setTemplatesOpen(true)}
              onOpenAddCustom={isStaff ? () => setCustomSymOpen(true) : undefined}
              onDeleteCustom={
                isStaff
                  ? (symbolId) => {
                      if (symbolId.startsWith('repo_')) {
                        showToast('סמלים מהמאגר מנוהלים מתוך איזור המאגר');
                        return;
                      }
                      void deleteCustomSymbol(symbolId)
                        .then(() => showToast('הסמל האישי הוסר'))
                        .catch((err) =>
                          showToast(err instanceof Error ? err.message : 'שגיאה במחיקת הסמל'),
                        );
                    }
                  : undefined
              }
              customSymbols={combinedCustomSymbols}
              isStaff={isStaff}
              useNiqqud={effectiveNiqqud}
              disabled={isChatPausedForMe}
            />
          </div>
        </div>
      </main>

      {/* Subtle Copyright & Help Footer (hidden on essential/compact screens to preserve zero-scroll board space) */}
      {!isEssential && (
        <footer className="border-t border-slate-200/80 bg-white/80 mt-auto shrink-0">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <LicenseBadges compact isStudent={isStudent} />
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {isStudent && (
                <>
                  <button
                    type="button"
                    onClick={() => setTeacherReqOpen(true)}
                    className="hover:text-[#18442D] font-semibold text-[#2B8255] cursor-pointer"
                  >
                    בקשת הצטרפות לצוות ומאגר
                  </button>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <button
                type="button"
                onClick={() => openHelp('getting-started')}
                className="hover:text-blue-700 font-medium cursor-pointer"
              >
                {isStudent ? 'מַדְרִיךְ' : 'מדריך שימוש'}
              </button>
              <span aria-hidden="true">·</span>
              {isStaff && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackSource('workspace');
                      setFeedbackOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[#6847B0] hover:text-[#3B266B] font-semibold cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>משוב למפתח</span>
                  </button>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <button
                type="button"
                onClick={() => setAboutOpen(true)}
                className="hover:text-blue-700 font-medium cursor-pointer"
              >
                {isStudent ? 'אוֹדוֹת' : 'אודות ופרטי מפתח'}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setTermsOpen(true)}
                className="hover:text-blue-700 font-medium cursor-pointer"
              >
                {isStudent ? 'תְּנָאֵי שִׁמּוּשׁ' : 'תנאי שימוש'}
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Rooms Drawer */}
      {roomsDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] flex"
          onClick={() => setRoomsDrawerOpen(false)}
        >
          <aside
            className="w-[310px] max-w-[90vw] bg-white h-full shadow-xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">שיחות וחדרים</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRoomsDrawerOpen(false);
                    handleOpenModal('code');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {isStaff ? (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      חדש
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" />
                      הצטרף
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRoomsDrawerOpen(false)}
                  aria-label="סגור"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3 space-y-2 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="חיפוש חדר או קוד..."
                  className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    ['all', 'הכל'],
                    ['lan_pair', 'מקומי'],
                    ['direct', 'אישי'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRoomFilter(val)}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      roomFilter === val
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto workspace-scroll">
              {roomsLoading ? (
                <div className="p-4 space-y-2">
                  <div className="h-12 bg-slate-100 rounded-xl" />
                  <div className="h-12 bg-slate-100 rounded-xl" />
                </div>
              ) : filteredRooms.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-3">
                  <p>אין עדיין חדרים פעילים.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomsDrawerOpen(false);
                      handleOpenModal('code');
                    }}
                    className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    {isStaff ? 'צור חדר ראשון' : 'הצטרף עם קוד חדר'}
                  </button>
                </div>
              ) : (
                <ul className="p-2 space-y-0.5">
                  {filteredRooms.map((room) => {
                    const selected = room.roomId === activeRoomId;
                    return (
                      <li key={room.roomId}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRoomId(room.roomId);
                            setRoomsDrawerOpen(false);
                          }}
                          className={`w-full p-2.5 rounded-xl flex items-start gap-2.5 text-right transition-colors cursor-pointer ${
                            selected ? 'bg-[#F0F7FC] text-[#173D5C]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 font-semibold text-xs ${
                              selected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {room.type === 'lan_pair' ? (
                              <Monitor className="w-4 h-4" />
                            ) : (
                              room.title.slice(0, 1)
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {room.title}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                                {formatTime(room.lastMessageAt)}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {room.status === 'pending_approval'
                                ? 'ממתין לאישור מורה'
                                : room.status === 'closed' || room.status === 'archived'
                                  ? 'סגורה · התוכן נמחק'
                                  : room.lastMessageText ||
                                    (room.status === 'waiting'
                                      ? `ממתין לחבר · ${room.stationCode}`
                                      : 'שיחה פעילה')}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-1.5">
              <div className="text-xs font-semibold text-slate-900">{me.displayName}</div>
              <div className="text-[11px] font-mono text-slate-500 truncate" dir="ltr">
                {formatOrgAddress(me.orgHandle, me.domain)}
              </div>
              {editingStation ? (
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    value={stationDraft}
                    maxLength={LIMITS.STATION_LABEL_MAX}
                    onChange={(e) => setStationDraft(e.target.value)}
                    placeholder="למשל: מחשב 04 · כיתה א׳"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveStationLabel();
                      if (e.key === 'Escape') {
                        setStationDraft(me.stationLabel);
                        setEditingStation(false);
                      }
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveStationLabel()}
                    disabled={stationSaving}
                    aria-label="שמור שם עמדה"
                    className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setStationDraft(me.stationLabel);
                    setEditingStation(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline cursor-pointer pt-0.5"
                >
                  <Pencil className="w-3 h-3" />
                  {me.stationLabel || 'הגדר שם עמדה'}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Room Participants, Host Controls & Details Modal */}
      {activeRoom && infoDrawerOpen && (
        <RoomInfoDrawer
          open={infoDrawerOpen}
          initialTab={infoDrawerTab}
          room={activeRoom}
          members={members}
          myUid={me.uid}
          isStaff={isStaff}
          durationLabel={meetingDurationLabel}
          e2eeStatus={e2eeStatus}
          e2eeFingerprint={e2eeFingerprint}
          p2pStatus={p2pStatus}
          iceState={iceState}
          latencyMs={latencyMs}
          onClose={() => setInfoDrawerOpen(false)}
          onCopyInviteLink={() => void handleCopyInviteLink()}
          onRenameRoom={handleRenameActiveRoom}
          onToggleChatPaused={(paused) => handleToggleChatPaused(paused)}
          onLowerHand={handleLowerMemberHand}
          onConnectLan={() => void connectLan()}
          onDisconnectLan={() => void disconnectLan(true)}
          onPingLan={sendPing}
          onApproveRoom={() => void handleApproveActiveRoom()}
          onCloseAndWipeRoom={() => void handleCloseAndWipeActiveRoom()}
        />
      )}
        </div>
      )}

      <div dir="rtl" className="contents">
      {/* Connect Modal */}
      <NewConversationModal
        open={modalOpen}
        initialTab={modalInitialTab}
        initialCode={modalInitialCode}
        me={me}
        onClose={() => {
          stopSpeech();
          setModalOpen(false);
        }}
        onRoomOpened={(roomId) => {
          setActiveRoomId(roomId);
          setRoomsDrawerOpen(false);
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('code')) {
              url.searchParams.delete('code');
              window.history.replaceState({}, '', url.toString());
            }
          } catch {
            // Ignore in sandboxed iframes
          }
        }}
      />

      {/* Staff Admin Console (Super Admin & Authorized Teachers) */}
      {isStaff && (
        <AdminPanelModal
          open={adminOpen}
          initialTab={adminInitialTab}
          me={me}
          allRooms={allManagedRooms}
          alerts={alerts}
          floodIncidents={floodIncidents}
          gatewayState={gatewayState}
          presenceUsers={presenceUsers}
          configuredWords={moderationWords}
          hasCustomConfig={hasCustomModConfig}
          blockSending={blockSending}
          conversationEnabled={conversationEnabled}
          onClose={() => {
            stopSpeech();
            setAdminOpen(false);
          }}
          onOpenRoom={(roomId) => setActiveRoomId(roomId)}
          onOpenRepository={() => {
            setAdminOpen(false);
            setRepoOpen(true);
          }}
          onNotify={showToast}
        />
      )}

      {/* Searchable Indexed Help Guide (Student Niqqud + Teacher Pedagogical Guide) */}
      <HelpGuideModal
        open={helpOpen}
        defaultAudience={isStudent ? 'student' : 'teacher'}
        initialTopicId={helpTopic}
        conversationEnabled={conversationEnabled}
        onClose={() => {
          stopSpeech();
          setHelpOpen(false);
        }}
        onOpenAbout={() => setAboutOpen(true)}
        onOpenFeedback={
          isStaff
            ? () => {
                setFeedbackSource('guide');
                setFeedbackOpen(true);
              }
            : undefined
        }
      />

      {/* About & Developer Info + Copyright Symbols */}
      <AboutModal
        open={aboutOpen}
        isStudent={isStudent}
        onClose={() => {
          stopSpeech();
          setAboutOpen(false);
        }}
        onOpenGuide={() => openHelp('getting-started')}
        onOpenFeedback={
          isStaff
            ? () => {
                setFeedbackSource('about');
                setFeedbackOpen(true);
              }
            : undefined
        }
      />

      {/* Teacher Feedback Modal (routed to Super Admin console) */}
      <TeacherFeedbackModal
        open={feedbackOpen}
        me={me}
        source={feedbackSource}
        onClose={() => {
          stopSpeech();
          setFeedbackOpen(false);
        }}
        onSubmitted={() => showToast('תודה! המשוב נשלח למסוף הניהול')}
      />

      {/* Teacher Access Request Form (for unapproved educators) */}
      <TeacherAccessRequestModal
        open={teacherReqOpen}
        me={me}
        userEmail={userEmail}
        onClose={() => {
          stopSpeech();
          setTeacherReqOpen(false);
        }}
        onSubmitted={() => showToast('בקשת הגישה נשלחה לאישור מנהל העל')}
      />

      {/* Viewable Terms of Use */}
      <TermsOfUseModal
        open={termsOpen}
        mode="view"
        isStaff={isStaff}
        displayName={me.displayName}
        onClose={() => {
          stopSpeech();
          setTermsOpen(false);
        }}
      />

      {/* User-facing Flood / Rate-Limit / 1-Minute Suspension Alert Modal */}
      <FloodAlertModal
        open={floodModal.open}
        kind={floodModal.kind}
        isStudent={isStudent}
        reason={floodModal.reason}
        remainingMs={
          floodModal.kind === 'gateway'
            ? cooldownStatus.gatewayRemainingMs
            : floodModal.kind === 'suspension'
              ? cooldownStatus.suspendedRemainingMs
              : cooldownStatus.cooldownRemainingMs
        }
        onClose={() => setFloodModal((prev) => ({ ...prev, open: false }))}
      />

      {/* Accessibility, Niqqud, Display & Speech Modal */}
      <AccessibilityModal
        open={a11yOpen}
        onClose={() => setA11yOpen(false)}
        defaultNiqqudForRole={isStudent}
      />

      {/* Teacher Custom Domain Symbol Creator */}
      <CustomSymbolModal
        open={customSymOpen}
        me={me}
        onClose={() => setCustomSymOpen(false)}
        onCreated={(word) => showToast(`הסמל "${word}" נוסף ללוח של הדומיין שלך`)}
      />

      {/* Ready-made Lesson Phrase Templates, Social Scripts & Context Boards */}
      <LessonTemplatesModal
        open={templatesOpen}
        useNiqqud={effectiveNiqqud}
        extraPhrases={repoExtraTemplatePhrases}
        onClose={() => setTemplatesOpen(false)}
        onSelectPhrase={(phrase, emoji) => {
          setSendError(null);
          if (!canSendInRoom) {
            speak(phrase);
            return;
          }
          setComposerTokens((prev) => {
            if (prev.length >= LIMITS.TOKEN_COUNT_MAX) return prev;
            return [...prev, { word: phrase, emoji }];
          });
          speak(phrase);
        }}
        onSpeakPhrase={(phrase) => speak(phrase, true)}
      />

      {/* Visual Schedule (First-Then + Calm Countdown Timer) */}
      <VisualScheduleModal
        open={scheduleOpen}
        useNiqqud={effectiveNiqqud}
        onClose={() => setScheduleOpen(false)}
        onSpeakText={(txt) => speak(txt, true)}
      />

      {/* Repository & Roles Portal (Cloud Firestore) */}
      <RepositoryPortalModal
        open={repoOpen}
        mode="cloud"
        currentRole={me.role}
        currentUserUid={me.uid}
        assignedDomains={myAssignedDomains}
        contributions={repoContributions.map((c) => ({
          id: c.id,
          kind: c.kind,
          domainId: c.domainId,
          title: c.title,
          niqqudText: c.niqqudText,
          emoji: c.emoji,
          familyId: c.familyId,
          notes: c.notes,
          authorName: c.authorName,
          authorUid: c.authorUid,
          status: c.status,
          reviewerNote: c.reviewerNote,
        }))}
        roles={repoRoles.map((r) => ({
          id: r.emailHash,
          email: r.email,
          displayName: r.displayName,
          role: r.role,
          domains: r.domains,
        }))}
        joinRequests={repoJoinRequests.map((req) => ({
          id: req.emailHash,
          email: req.email,
          fullName: req.fullName,
          schoolName: req.schoolName,
          requestedRole: req.requestedRole || 'teacher',
          requestedDomains: req.requestedDomains || [],
          notes: req.notes,
          status: req.status,
        }))}
        onClose={() => setRepoOpen(false)}
        onNotify={showToast}
        onSubmitContribution={async (input) => {
          await submitRepositoryContribution(me, userEmail, input);
        }}
        onReviewContribution={async (id, status) => {
          await reviewRepositoryContribution(me, id, status);
        }}
        onDeleteContribution={async (id) => {
          await deleteRepositoryContribution(id);
        }}
        onSaveRole={async (input) => {
          await saveRepositoryRole(me, input);
        }}
        onRemoveRole={async (id) => {
          await removeRepositoryRole(id);
        }}
        onApproveRequest={async (id) => {
          const req = repoJoinRequests.find((r) => r.emailHash === id);
          if (req) await approveRoleRequest(me, req);
        }}
        onRejectRequest={async (id) => {
          await rejectTeacherRequest(me, id);
        }}
        onOpenRequestModal={() => {
          setRepoOpen(false);
          setTeacherReqOpen(true);
        }}
      />

      {/* Clean subtle toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-[65] bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold pointer-events-none transition-all ${
            isSpeechActive ? 'bottom-20' : 'bottom-5'
          }`}
        >
          {toast}
        </div>
      )}
      </div>
    </>
  );
}
