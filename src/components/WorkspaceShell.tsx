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
  Check,
  CheckCircle2,
  Copy,
  Delete,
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
  PauseCircle,
  Pencil,
  PenLine,
  PlayCircle,
  Plus,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import {
  resolveChipStyle,
  resolveIconId,
  textToTokens,
  WORD_TO_EMOJI,
} from '../data/symbols';
import { getDisplaySentence, getDisplayWord } from '../data/symbolNiqqud';
import { resolveUseNiqqud, useAccessibilitySettings } from '../hooks/useAccessibilitySettings';
import { stopSpeech, useHebrewSpeech } from '../hooks/useHebrewSpeech';
import { P2P_ENABLED, useLanPeer } from '../hooks/useLanPeer';
import { useRoomEncryption } from '../hooks/useRoomEncryption';
import { decryptRoomPayload } from '../lib/crypto';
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
  approveRoom,
  clearGatewayBlock,
  closeAndWipeRoom,
  createModerationAlert,
  deleteCustomSymbol,
  deleteRoomMessage,
  isStaffRole,
  logFloodIncident,
  markMemberRead,
  renameRoom,
  sendRoomMessage,
  setMemberHandRaised,
  setRoomChatPaused,
  triggerGatewayBlock,
  updateUserStationLabel,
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
  RoomDoc,
  RoomMemberDoc,
  SymbolToken,
  UserProfile,
  UserRateLimitDoc,
} from '../types';
import {
  clearLearnedHabits,
  getSentenceSuggestions,
  hasLearnedHabits,
  learnFromSentWords,
  type SentenceSuggestion,
} from '../lib/sentenceCompleter';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { AccessibilityModal } from './AccessibilityModal';
import { AdminPanelModal } from './AdminPanelModal';
import { CustomSymbolModal } from './CustomSymbolModal';
import { FloodAlertModal } from './FloodAlertModal';
import { HelpGuideModal } from './HelpGuideModal';
import { InfoHelpButton } from './InfoHelpButton';
import { LessonTemplatesModal } from './LessonTemplatesModal';
import { LicenseBadges } from './LicenseBadges';
import { MeetingControlBar, type RoomDrawerTab } from './MeetingControlBar';
import { NewConversationModal } from './NewConversationModal';
import { PWAInstallButton } from './PWAInstallButton';
import { PracticeWorkspace } from './PracticeWorkspace';
import { RoomInfoDrawer } from './RoomInfoDrawer';
import { SentenceSuggestionBar } from './SentenceSuggestionBar';
import { SymbolBoard } from './SymbolBoard';
import { TeacherAccessRequestModal } from './TeacherAccessRequestModal';
import { TeacherFeedbackModal } from './TeacherFeedbackModal';
import { TermsOfUseModal } from './TermsOfUseModal';

interface WorkspaceShellProps {
  me: UserProfile;
  userEmail: string;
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
  initialOpenTeacherRequest = false,
  onTeacherRequestOpened,
  onProfileUpdated,
  onSignOut,
}: WorkspaceShellProps) {
  const isStaff = isStaffRole(me.role);
  const isStudent = !isStaff;
  const tenantDomain = useMemo(() => getTenantDomain(me.domain), [me.domain]);
  const { settings: a11ySettings } = useAccessibilitySettings();
  const effectiveNiqqud = resolveUseNiqqud(a11ySettings.niqqudMode, isStudent);
  const isFocusMode = a11ySettings.focusMode;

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
  const [adminInitialTab, setAdminInitialTab] = useState<
    'approvals' | 'alerts' | 'security' | 'words' | 'teachers' | 'feedback'
  >('approvals');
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
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackSource, setFeedbackSource] = useState<FeedbackSource>('about');
  const [teacherReqOpen, setTeacherReqOpen] = useState(false);
  const [pendingTeacherRequestsCount, setPendingTeacherRequestsCount] = useState(0);
  const [newFeedbackCount, setNewFeedbackCount] = useState(0);
  const [habitVersion, setHabitVersion] = useState(0);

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
  const toastTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const initialAlertsLoadedRef = useRef(false);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());

  const { speechEnabled, toggleSpeech, speak, isActive: isSpeechActive } = useHebrewSpeech();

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
    try {
      const params = new URLSearchParams(window.location.search);
      const code = sanitizeStationCode(params.get('code') || '');
      if (code.length === LIMITS.STATION_CODE_LENGTH) {
        setModalInitialTab('code');
        setModalInitialCode(code);
        setModalOpen(true);
      }
    } catch {
      // Ignore URL parse error in restricted contexts
    }
  }, []);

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

  const isPrefixTyping = !/\s$/.test(manualText) && manualText.trim().length > 0;
  const composerWords = useMemo(
    () => composerTokens.map((t) => t.word),
    [composerTokens],
  );
  const sentenceSuggestions = useMemo(
    () =>
      getSentenceSuggestions({
        uid: me.uid,
        composerWords,
        manualText,
        blockedWords: moderationWords,
        maxResults: 5,
      }),
    // habitVersion forces recompute after local learning/reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me.uid, composerWords, manualText, moderationWords, habitVersion],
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
    if (isStaff && openRoomsForTeacherRef.current.length > 0) {
      const roomsToClose = [...openRoomsForTeacherRef.current];
      void Promise.allSettled(roomsToClose.map((r) => closeAndWipeRoom(r, me.uid))).finally(() => {
        onSignOut();
      });
      return;
    }
    onSignOut();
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
    setComposerTokens((prev) => prev.slice(0, -1));
  };

  const handleClearComposer = () => {
    setComposerTokens([]);
    setManualText('');
    setSendError(null);
  };

  const handleSpeakComposer = () => {
    const trimmed = manualText.trim();
    const phrase = composerTokens
      .map((t) => t.word)
      .concat(trimmed ? [trimmed] : [])
      .join(' ');
    if (!phrase) {
      showToast('אין משפט להקראה');
      return;
    }
    speak(phrase, true);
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
    const fullText = composerTokens
      .map((t) => t.word)
      .concat(trimmedManual ? [trimmedManual] : [])
      .join(' ')
      .trim();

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

  const handleManualKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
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
    const sliced = val.slice(0, LIMITS.MESSAGE_TEXT_MAX);
    // Catch extreme live repeated-character bursts immediately (8+ identical chars in a row)
    if (!isUserSuspended && sliced.length > manualText.length) {
      const liveSpam = detectTextSpam(sliced, 'live');
      if (liveSpam.isSpam) {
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
    setManualText(sliced);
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

  if (practiceOpen) {
    return (
      <PracticeWorkspace
        mode="member"
        defaultNiqqud={isStudent}
        customSymbols={customSymbols}
        onBack={() => setPracticeOpen(false)}
      />
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]">
      {/* Sleek Modern Single-Row Header */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Start Zone: Menu + Brand */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setRoomsDrawerOpen(true)}
                aria-label="רשימת חדרים ושיחות"
                className="w-9 h-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <InfoHelpButton
                topicId="rooms-drawer"
                onOpenHelp={openHelp}
                label="הסבר על רשימת החדרים"
                className="hidden sm:inline-flex"
              />
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <img
                src="./logo.png"
                alt="מאמן תקשורת סמלים"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0"
              />
              <span className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 truncate whitespace-nowrap font-[var(--font-display)] leading-normal">
                {isStudent ? 'מְאַמֵּן תִּקְשׁוֹרֶת סְמָלִים' : 'מאמן תקשורת סמלים'}
              </span>
            </div>
          </div>

          {/* Center subtle connection context (desktop) */}
          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
            {isStaff && (
              <>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                  {me.role === 'super_admin' ? 'מנהל על' : 'מורה'}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono" dir="ltr">
              {formatOrgAddress(me.orgHandle, me.domain)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <Wifi
                className={`w-3.5 h-3.5 ${
                  p2pStatus === 'connected' ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              {p2pStatus === 'connected'
                ? isStudent
                  ? 'חִבּוּר יָשִׁיר פָּעִיל'
                  : `רשת מקומית פעילה${latencyMs ? ` (${latencyMs}ms)` : ''}`
                : isRoomPending
                  ? isStudent
                    ? 'מַמְתִּין לְאִשּׁוּר מוֹרָה'
                    : 'ממתין לאישור מורה'
                  : activeRoom?.status === 'waiting'
                    ? isStudent
                      ? 'מַמְתִּין לְחָבֵר'
                      : 'ממתין לחבר'
                    : isRoomClosed
                      ? isStudent
                        ? 'שִׂיחָה סְגוּרָה'
                        : 'שיחה סגורה'
                      : activeRoom
                        ? isStudent
                          ? 'חִבּוּר פָּעִיל'
                          : 'סנכרון חי פעיל'
                        : isStudent
                          ? 'מוּכָן לְחִבּוּר'
                          : 'מוכן לחיבור'}
            </span>
          </div>

          {/* End Zone: Clean Balanced Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {isStaff && (
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdminInitialTab(
                      newFloodIncidentsCount > 0
                        ? 'security'
                        : newAlertsCount > 0
                          ? 'alerts'
                          : pendingTeacherRequestsCount > 0 && me.role === 'super_admin'
                            ? 'teachers'
                            : newFeedbackCount > 0 && me.role === 'super_admin'
                              ? 'feedback'
                              : 'approvals',
                    );
                    setAdminOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {me.role === 'super_admin' ? 'ניהול על' : 'ניהול ובקרה'}
                  </span>
                  {staffBadgeCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-md tabular-nums">
                      {staffBadgeCount}
                    </span>
                  )}
                </button>
                <InfoHelpButton
                  topicId="admin-moderation"
                  onOpenHelp={openHelp}
                  label="הסבר על ניהול ובקרה"
                  className="hidden lg:inline-flex"
                />
              </div>
            )}

            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setFeedbackSource('workspace');
                  setFeedbackOpen(true);
                }}
                aria-label="משוב למפתח"
                title="שליחת משוב למפתח (zoharrb@gmail.com)"
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#F5F1FC] hover:bg-[#ebe3f9] text-[#3B266B] font-semibold text-xs border border-[#DDD2F2] transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#6847B0] shrink-0" />
                <span className="hidden xl:inline">משוב למפתח</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setPracticeOpen(true)}
              aria-label="מסך אימון חופשי"
              title={effectiveNiqqud ? 'מָסַךְ אִמּוּן חָפְשִׁי' : 'מסך אימון חופשי'}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] font-semibold text-xs border border-[#C5E4D3] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PenLine className="w-3.5 h-3.5 text-[#2B8255]" />
              <span className="hidden lg:inline">
                {effectiveNiqqud ? 'אִמּוּן' : 'אימון'}
              </span>
            </button>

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
              <span className="hidden md:inline">{effectiveNiqqud ? 'נְגִישׁוּת' : 'נגישות'}</span>
            </button>

            {!isFocusMode && (
              <>
                <button
                  type="button"
                  onClick={() => openHelp('getting-started')}
                  aria-label="מדריך שימוש"
                  title={effectiveNiqqud ? 'מַדְרִיךְ וְעֶזְרָה' : 'מדריך שימוש'}
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold text-xs border border-slate-200 hover:border-blue-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden md:inline">{effectiveNiqqud ? 'מַדְרִיךְ' : 'מדריך'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAboutOpen(true)}
                  aria-label="אודות ופרטי מפתח"
                  title={effectiveNiqqud ? 'אוֹדוֹת' : 'אודות ופרטי מפתח'}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-[#2B8255]" />
                  <span className="hidden md:inline">{effectiveNiqqud ? 'אוֹדוֹת' : 'אודות'}</span>
                </button>

                <PWAInstallButton compact />
              </>
            )}

            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                aria-pressed={speechEnabled}
                aria-label={speechEnabled ? 'הקראה פעילה — לחץ לכיבוי' : 'כבוי — לחץ להפעלת הקראה'}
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
              <InfoHelpButton
                topicId="speech"
                onOpenHelp={openHelp}
                label="הסבר על הקראה קולית"
                className="hidden lg:inline-flex"
              />
            </div>

            <div className="hidden md:inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                {isStudent ? 'קִשּׁוּר' : 'העתק קישור'}
              </button>
              <InfoHelpButton
                topicId="invite-link"
                onOpenHelp={openHelp}
                label="הסבר על העתקת קישור"
                className="hidden xl:inline-flex"
              />
            </div>

            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleOpenModal('code')}
                className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                {isStudent ? 'חִבּוּר' : 'חיבור לחדר'}
              </button>
              <InfoHelpButton
                topicId="connect-room"
                onOpenHelp={openHelp}
                label="הסבר על חיבור לחדר"
                className="hidden lg:inline-flex"
              />
            </div>

            <button
              type="button"
              onClick={handleSignOutClick}
              title={isStudent ? 'יְצִיאָה' : 'התנתק (סוגר שיחות פעילות)'}
              aria-label="התנתק מהמערכת"
              className="w-8 h-8 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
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

      {/* Main Balanced Workspace Grid */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 py-4 sm:py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-8 xl:gap-10 2xl:gap-12 items-start">
        {/* Conversation & Sentence Builder Column */}
        <section
          className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col overflow-hidden"
          aria-label="חלון שיחה"
        >
          {/* Calm Conversation Header (replaces loud animated banner) */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center shrink-0">
                {activeRoom?.type === 'lan_pair' ? (
                  <Monitor className="w-[18px] h-[18px]" strokeWidth={1.9} />
                ) : (
                  <MessageSquare className="w-[18px] h-[18px]" strokeWidth={1.9} />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate leading-normal">
                  {activeRoom
                    ? peerMember?.displayName || activeRoom.title
                    : isStudent
                      ? 'חֶדֶר שִׂיחָה'
                      : 'חדר שיחה'}
                </h1>
                <div className="text-xs text-slate-500 truncate mt-0.5 flex items-center gap-1.5">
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

          {/* Messages Stream */}
          <div
            className="workspace-scroll p-3.5 sm:p-4 space-y-3.5 h-[280px] sm:h-[360px] lg:h-[440px] overflow-y-auto bg-[#FAFBFD]"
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
                    {isStudent
                      ? 'פִּתְחוּ חֶדֶר חָדָשׁ אוֹ הַכְנִיסוּ קוֹד מֵהַמּוֹרָה כְּדֵי לְהַתְחִיל לְדַבֵּר.'
                      : 'פתחו חדר חדש, הזינו קוד מהמחשב השני או חפשו תלמיד לפי כתובת Gmail ארגונית.'}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenModal('code')}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    {isStudent ? 'חִבּוּר עִם קוֹד חֶדֶר' : 'חיבור עם קוד חדר'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenModal('email')}
                    className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    {isStudent ? 'חִפּוּשׂ לְפִי מֵייל' : 'חיפוש לפי Gmail'}
                  </button>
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
                  {isStudent ? 'פְּתַח שִׂיחָה חֲדָשָׁה' : 'פתח בקשת שיחה חדשה'}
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
              messages.map((msg) => {
                const isSelf = msg.senderId === me.uid;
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
                      className={`max-w-[92%] rounded-2xl px-3.5 py-3 border ${
                        isSelf
                          ? 'bg-white border-blue-200/90 text-slate-900 shadow-[0_1px_2px_rgba(37,99,235,0.06)]'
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
                              return (
                                <span
                                  key={`${msg.id}-tok-${i}`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs sm:text-sm font-semibold ${style.chipClass}`}
                                >
                                  <span className={style.iconTintClass}>
                                    <AacPictogram
                                      iconId={resolveIconId(tok.word)}
                                      className="w-4 h-4"
                                    />
                                  </span>
                                    <span>{getDisplayWord(tok.word, isStudent)}</span>
                                </span>
                              );
                            })}
                          </div>

                          {/* Clean sentence line + subtle actions */}
                          <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                            <span className="text-sm font-medium text-slate-800 leading-relaxed">
                              {getDisplaySentence(msg.text, isStudent)}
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

          {/* Balanced Sentence Builder & Composer */}
          <form
            onSubmit={handleComposerSubmit}
            className="p-4 border-t border-slate-100 bg-white space-y-3"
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

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-700 leading-normal">
                  {isStudent ? 'הַמִּשְׁפָּט שֶׁלִּי' : 'המשפט שלי'}
                </span>
                <InfoHelpButton
                  topicId="sentence-builder"
                  onOpenHelp={openHelp}
                  label="הסבר על בניית משפט"
                />
              </div>
              <button
                type="button"
                onClick={handleSpeakComposer}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {isStudent ? 'הַקְרֵא מִשְׁפָּט' : 'הקרא משפט'}
              </button>
            </div>

            <div className="min-h-[60px] p-2 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex flex-wrap items-center gap-1.5">
              {composerTokens.length === 0 ? (
                <span className="text-xs text-slate-400 px-1.5 leading-relaxed">
                  {isStudent
                    ? 'בָּחֲרוּ סְמָלִים מֵהַלּוּחַ כְּדֵי לְהַרְכִּיב מִשְׁפָּט...'
                    : 'בחרו סמלים מהלוח כדי להרכיב משפט...'}
                </span>
              ) : (
                composerTokens.map((tok, idx) => {
                  const style = resolveChipStyle(tok.word);
                  return (
                    <button
                      key={`comp-${idx}-${tok.word}`}
                      type="button"
                      title={isStudent ? 'לַחֲצוּ לְהָסִיר' : 'לחץ להסרה'}
                      onClick={() =>
                        setComposerTokens((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold leading-normal cursor-pointer transition-colors hover:opacity-85 ${style.chipClass}`}
                    >
                      <span className={style.iconTintClass}>
                        <AacPictogram iconId={resolveIconId(tok.word)} className="w-4 h-4" />
                      </span>
                      <span>{getDisplayWord(tok.word, isStudent)}</span>
                      <span className="text-[10px] opacity-60">✕</span>
                    </button>
                  );
                })
              )}
            </div>

            {canSendInRoom && (
              <SentenceSuggestionBar
                suggestions={sentenceSuggestions}
                useNiqqud={effectiveNiqqud}
                disabled={!canSendInRoom}
                isPrefixMode={isPrefixTyping}
                canResetHabits={canResetHabits}
                onOpenHelp={openHelp}
                onSelect={(sug: SentenceSuggestion) => {
                  setSendError(null);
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

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span>
                  {isStudent
                    ? 'כְּתִיבָה בְּמִקְלֶדֶת (אֶפְשָׁר לְהַקְלִיד מִלָּה)'
                    : 'הקלדה חופשית (שילוב סמלים וכתיבה)'}
                </span>
                <InfoHelpButton
                  topicId="free-typing"
                  onOpenHelp={openHelp}
                  label="הסבר על כתיבה חופשית"
                />
              </div>
              <input
                type="text"
                value={manualText}
                disabled={!canSendInRoom}
                onChange={(e) => handleManualChange(e.target.value)}
                onKeyDown={handleManualKeyDown}
                maxLength={LIMITS.MESSAGE_TEXT_MAX}
                placeholder={
                  isRoomPending
                    ? isStudent
                      ? 'הַכְּתִיבָה תִּפָּתַח אַחֲרֵי אִשּׁוּר מוֹרָה...'
                      : 'ההקלדה תיפתח לאחר אישור מורה...'
                    : isRoomClosed
                      ? isStudent
                        ? 'הַשִּׂיחָה סְגוּרָה'
                        : 'השיחה סגורה והתוכן נמחק'
                      : isChatPausedForMe
                        ? isStudent
                          ? 'הַכְּתִיבָה מוּקְפֵּאת כָּרֶגַע...'
                          : 'הכתיבה מוקפאת זמנית על ידי המארח...'
                        : isStudent
                          ? 'אוֹ הַקְלִידוּ מִלָּה / מִשְׁפָּט...'
                          : 'או הקלידו מילה / משפט חופשי...'
                }
                aria-label="הקלדה ידנית של הודעה"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50"
              />
            </div>

            {sendError && (
              <div
                role="alert"
                className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800 leading-relaxed"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{sendError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleUndoToken}
                  disabled={composerTokens.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-slate-700 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Delete className="w-4 h-4 -scale-x-100 shrink-0 text-slate-600" />
                  <span>{isStudent ? 'מְחַק אַחֲרוֹן' : 'מחק אחרון'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearComposer}
                  disabled={composerTokens.length === 0 && !manualText}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-45 text-slate-700 font-semibold text-xs border border-slate-200 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{isStudent ? 'נַקֵּה הַכֹּל' : 'נקה הכל'}</span>
                </button>
                <button
                  type="submit"
                  disabled={
                    !canSendInRoom ||
                    !e2eeReady ||
                    sending ||
                    isGatewayBlockedForMe ||
                    isUserSuspended ||
                    (composerTokens.length === 0 && !manualText.trim())
                  }
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white font-semibold text-xs sm:text-sm cursor-pointer transition-colors whitespace-nowrap"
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
                  <Send className="w-3.5 h-3.5 -scale-x-100 shrink-0" />
                </button>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                <span className="text-center leading-relaxed">
                  {canSendInRoom && !e2eeReady
                    ? isStudent
                      ? 'מַמְתִּין לַחִבּוּר הַשֵּׁנִי...'
                      : 'ממתין שהמשתתף השני יפתח את החדר להחלפת מפתחות הצפנה...'
                    : isStudent
                      ? 'הַשִּׂיחָה מוּגֶנֶת וְנִמְחֶקֶת בַּסּוֹף'
                      : 'הודעות מוצפנות מקצה לקצה (AES-256-GCM) · התוכן נמחק לצמיתות בסגירת השיחה'}
                </span>
                <InfoHelpButton
                  topicId="composer-actions"
                  onOpenHelp={openHelp}
                  label="הסבר על כפתורי השליחה והמחיקה"
                />
              </div>
            </div>
          </form>

          {/* Zoom / Google Meet-style Conversation Control Bar */}
          {activeRoom && (
            <MeetingControlBar
              room={activeRoom}
              isStudent={isStudent}
              canManageHost={canManageHost}
              canRaiseHand={activeRoom.status === 'active' && Boolean(myMember)}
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

        {/* Modern Symbol Library Column */}
        <div className="lg:col-span-7">
          <SymbolBoard
            onSelectSymbol={handleSelectSymbol}
            onSelectFamily={(label) => speak(label)}
            onOpenHelp={openHelp}
            onOpenTemplates={() => setTemplatesOpen(true)}
            onOpenAddCustom={isStaff ? () => setCustomSymOpen(true) : undefined}
            onDeleteCustom={
              isStaff
                ? (symbolId) => {
                    void deleteCustomSymbol(symbolId)
                      .then(() => showToast('הסמל האישי הוסר'))
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : 'שגיאה במחיקת הסמל'),
                      );
                  }
                : undefined
            }
            customSymbols={customSymbols}
            isStaff={isStaff}
            useNiqqud={effectiveNiqqud}
            disabled={!canSendInRoom}
          />
        </div>
      </main>

      {/* Subtle Copyright & Help Footer */}
      <footer className="border-t border-slate-200/80 bg-white/80 mt-auto">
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
                  בקשת גישה למורים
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
                  <Plus className="w-3.5 h-3.5" />
                  חדש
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
                    צור חדר ראשון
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
          configuredWords={moderationWords}
          hasCustomConfig={hasCustomModConfig}
          blockSending={blockSending}
          onClose={() => {
            stopSpeech();
            setAdminOpen(false);
          }}
          onOpenRoom={(roomId) => setActiveRoomId(roomId)}
          onNotify={showToast}
        />
      )}

      {/* Searchable Indexed Help Guide (Student Niqqud + Teacher Pedagogical Guide) */}
      <HelpGuideModal
        open={helpOpen}
        defaultAudience={isStudent ? 'student' : 'teacher'}
        initialTopicId={helpTopic}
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

      {/* Ready-made Lesson Phrase Templates */}
      <LessonTemplatesModal
        open={templatesOpen}
        useNiqqud={effectiveNiqqud}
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
  );
}
