import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageSquare,
  MessageSquareText,
  Phone,
  Plus,
  Radio,
  Search,
  Shield,
  ShieldAlert,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { DEFAULT_BLOCKED_WORDS, mergeUniqueWords, normalizeWordEntry } from '../lib/moderation';
import { LIMITS, REPOSITORY_DOMAINS, REPOSITORY_ROLE_LABELS } from '../lib/validation';
import {
  addTeacher,
  approveRoleRequest,
  approveRoom,
  closeAndWipeRoom,
  deleteModerationAlert,
  deleteTeacherFeedback,
  deleteTeacherRequest,
  markAlertHandled,
  markFeedbackReviewed,
  rejectTeacherRequest,
  removeTeacher,
  saveModerationConfig,
  setConversationModeEnabled,
} from '../lib/workspaceService';
import { SecurityIncidentsTab } from './SecurityIncidentsTab';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_SOURCE_LABELS,
} from './TeacherFeedbackModal';
import type {
  FloodIncidentDoc,
  GatewayProtectionDoc,
  ModerationAlertDoc,
  RoomDoc,
  TeacherDoc,
  TeacherFeedbackDoc,
  TeacherRequestDoc,
  UserPresenceDoc,
  UserProfile,
  UserRole,
} from '../types';

export type AdminTab =
  | 'online'
  | 'approvals'
  | 'alerts'
  | 'security'
  | 'words'
  | 'teachers'
  | 'feedback';

export const ONLINE_PRESENCE_WINDOW_MS = 180_000;

export function isPresenceOnlineNow(user: UserPresenceDoc, nowMs: number): boolean {
  if (!user.online || !user.lastSeenAt) return false;
  const lastMs = user.lastSeenAt.toMillis?.() ?? 0;
  return lastMs > 0 && nowMs - lastMs <= ONLINE_PRESENCE_WINDOW_MS;
}

const PRESENCE_ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'מנהל על',
  teacher: 'מורה',
  editor: 'עורך מאגר',
  domain_editor: 'מנהל תחום',
  recommender: 'ממליץ תכנים',
  student: 'תלמיד',
};

interface AdminPanelModalProps {
  open: boolean;
  initialTab?: AdminTab;
  me: UserProfile;
  allRooms: RoomDoc[];
  alerts: ModerationAlertDoc[];
  floodIncidents: FloodIncidentDoc[];
  gatewayState: GatewayProtectionDoc | null;
  presenceUsers?: UserPresenceDoc[];
  configuredWords: string[];
  hasCustomConfig: boolean;
  blockSending: boolean;
  conversationEnabled?: boolean;
  onClose: () => void;
  onOpenRoom: (roomId: string) => void;
  onOpenRepository?: () => void;
  onNotify: (message: string) => void;
}

function formatDateTime(ts?: { toDate: () => Date } | null): string {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('he-IL', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '';
  }
}

function formatRelativeSeen(ts: { toMillis: () => number; toDate: () => Date } | null | undefined, nowMs: number): string {
  if (!ts) return 'לא ידוע';
  try {
    const diffMs = Math.max(0, nowMs - ts.toMillis());
    if (diffMs < 60_000) return 'פעיל עכשיו';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `לפני ${mins} דק׳`;
    return formatDateTime(ts);
  } catch {
    return '';
  }
}

export function AdminPanelModal({
  open,
  initialTab = 'online',
  me,
  allRooms,
  alerts,
  floodIncidents,
  gatewayState,
  presenceUsers = [],
  configuredWords,
  hasCustomConfig,
  blockSending,
  conversationEnabled = false,
  onClose,
  onOpenRoom,
  onOpenRepository,
  onNotify,
}: AdminPanelModalProps) {
  const isSuperAdmin = me.role === 'super_admin';
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [togglingConversation, setTogglingConversation] = useState(false);
  const [confirmCloseRoomId, setConfirmCloseRoomId] = useState<string | null>(null);
  const [confirmRemoveTeacherHash, setConfirmRemoveTeacherHash] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [presenceSearch, setPresenceSearch] = useState('');
  const [presenceModeFilter, setPresenceModeFilter] = useState<'all' | 'practice' | 'chat'>('all');
  const [presenceTick, setPresenceTick] = useState(() => Date.now());

  // Moderation words draft state
  const [wordsDraft, setWordsDraft] = useState<string[]>([]);
  const [blockDraft, setBlockDraft] = useState(true);
  const [newWordInput, setNewWordInput] = useState('');
  const [wordSearch, setWordSearch] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Teachers state (Super Admin only)
  const [teachers, setTeachers] = useState<TeacherDoc[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [teacherRequests, setTeacherRequests] = useState<TeacherRequestDoc[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [feedbackItems, setFeedbackItems] = useState<TeacherFeedbackDoc[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [addingTeacher, setAddingTeacher] = useState(false);

  useEffect(() => {
    if (open) {
      const restrictedTab = (initialTab === 'teachers' || initialTab === 'feedback') && !isSuperAdmin;
      setTab(restrictedTab ? 'online' : initialTab);
      setPanelError(null);
      setConfirmCloseRoomId(null);
      setConfirmRemoveTeacherHash(null);
      setWordsDraft(configuredWords);
      setBlockDraft(blockSending);
      setPresenceTick(Date.now());
    }
  }, [open, initialTab, isSuperAdmin, configuredWords, blockSending]);

  useEffect(() => {
    if (!open) return undefined;
    const id = window.setInterval(() => setPresenceTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open || !isSuperAdmin) return;
    setTeachersLoading(true);
    const q = query(collection(db, 'teachers'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as TeacherDoc);
        list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'he'));
        setTeachers(list);
        setTeachersLoading(false);
      },
      () => {
        setTeachersLoading(false);
      },
    );
    return unsubscribe;
  }, [open, isSuperAdmin]);

  useEffect(() => {
    if (!open || !isSuperAdmin) return;
    setRequestsLoading(true);
    const q = query(collection(db, 'teacherRequests'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as TeacherRequestDoc);
        list.sort((a, b) => {
          const order = { pending: 0, rejected: 1, approved: 2 };
          if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setTeacherRequests(list);
        setRequestsLoading(false);
      },
      () => {
        setRequestsLoading(false);
      },
    );
    return unsubscribe;
  }, [open, isSuperAdmin]);

  useEffect(() => {
    if (!open || !isSuperAdmin) return;
    setFeedbackLoading(true);
    const q = query(collection(db, 'teacherFeedback'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as TeacherFeedbackDoc);
        list.sort((a, b) => {
          if (a.status !== b.status) return a.status === 'new' ? -1 : 1;
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setFeedbackItems(list);
        setFeedbackLoading(false);
      },
      () => {
        setFeedbackLoading(false);
      },
    );
    return unsubscribe;
  }, [open, isSuperAdmin]);

  const pendingTeacherRequestsCount = useMemo(
    () => teacherRequests.filter((r) => r.status === 'pending').length,
    [teacherRequests],
  );

  const newFeedbackCount = useMemo(
    () => feedbackItems.filter((f) => f.status === 'new').length,
    [feedbackItems],
  );

  const pendingRooms = useMemo(
    () => allRooms.filter((r) => r.status === 'pending_approval'),
    [allRooms],
  );

  const openRooms = useMemo(
    () => allRooms.filter((r) => r.status === 'active' || r.status === 'waiting'),
    [allRooms],
  );

  const newAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === 'new').length,
    [alerts],
  );

  const filteredWords = useMemo(() => {
    const q = normalizeWordEntry(wordSearch);
    if (!q) return wordsDraft;
    return wordsDraft.filter((w) => normalizeWordEntry(w).includes(q));
  }, [wordsDraft, wordSearch]);

  const sortedPresenceUsers = useMemo(() => {
    const list = [...presenceUsers];
    list.sort((a, b) => {
      const aOnline = isPresenceOnlineNow(a, presenceTick) ? 1 : 0;
      const bOnline = isPresenceOnlineNow(b, presenceTick) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      const ta = a.lastSeenAt?.toMillis?.() ?? 0;
      const tb = b.lastSeenAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return list;
  }, [presenceUsers, presenceTick]);

  const onlinePresenceUsers = useMemo(
    () => sortedPresenceUsers.filter((u) => isPresenceOnlineNow(u, presenceTick)),
    [sortedPresenceUsers, presenceTick],
  );

  const onlinePracticeCount = useMemo(
    () => onlinePresenceUsers.filter((u) => u.mode === 'practice').length,
    [onlinePresenceUsers],
  );

  const onlineChatCount = useMemo(
    () => onlinePresenceUsers.filter((u) => u.mode === 'chat').length,
    [onlinePresenceUsers],
  );

  const filteredPresenceUsers = useMemo(() => {
    const q = presenceSearch.trim().toLowerCase();
    return sortedPresenceUsers.filter((u) => {
      if (presenceModeFilter !== 'all' && u.mode !== presenceModeFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.orgHandle.toLowerCase().includes(q) ||
        u.domain.toLowerCase().includes(q) ||
        u.stationLabel.toLowerCase().includes(q) ||
        PRESENCE_ROLE_LABELS[u.role].toLowerCase().includes(q)
      );
    });
  }, [sortedPresenceUsers, presenceSearch, presenceModeFilter]);

  if (!open) return null;

  const handleApproveRoom = async (room: RoomDoc) => {
    setBusyId(room.roomId);
    setPanelError(null);
    try {
      const next = await approveRoom(room);
      onNotify(
        next === 'active'
          ? `השיחה "${room.title}" אושרה ופתוחה כעת`
          : `החדר "${room.title}" אושר וממתין להצטרפות`,
      );
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'לא ניתן היה לאשר את השיחה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseAndWipeRoom = async (room: RoomDoc) => {
    setBusyId(room.roomId);
    setPanelError(null);
    try {
      await closeAndWipeRoom(room);
      setConfirmCloseRoomId(null);
      onNotify(`השיחה "${room.title}" נסגרה וכל התוכן נמחק לצמיתות`);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'לא ניתן היה לסגור ולמחוק את השיחה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseRoomFromAlert = async (roomId: string) => {
    const room = allRooms.find((r) => r.roomId === roomId);
    if (!room) {
      onNotify('השיחה כבר סגורה או אינה פעילה');
      return;
    }
    await handleCloseAndWipeRoom(room);
  };

  const handleMarkAlertHandled = async (alertId: string) => {
    setBusyId(alertId);
    setPanelError(null);
    try {
      await markAlertHandled(me, alertId);
      onNotify('ההתראה סומנה כטופלה');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה בעדכון ההתראה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    setBusyId(alertId);
    setPanelError(null);
    try {
      await deleteModerationAlert(alertId);
      onNotify('ההתראה נמחקה');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה במחיקת ההתראה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddWords = (e: FormEvent) => {
    e.preventDefault();
    const parts = newWordInput
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = mergeUniqueWords(wordsDraft, parts);
    setWordsDraft(next);
    setNewWordInput('');
  };

  const handleRemoveWord = (target: string) => {
    setWordsDraft((prev) => prev.filter((w) => w !== target));
  };

  const handleLoadDefaults = () => {
    setWordsDraft((prev) => mergeUniqueWords(prev, DEFAULT_BLOCKED_WORDS));
    onNotify('רשימת ברירת המחדל נטענה לטיוטה — לחצו שמור שינויים');
  };

  const handleSaveModeration = async () => {
    setSavingConfig(true);
    setPanelError(null);
    try {
      await saveModerationConfig(me, wordsDraft, blockDraft);
      onNotify('הגדרות בקרת המילים נשמרו');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה בשמירת רשימת המילים.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddTeacher = async (e: FormEvent) => {
    e.preventDefault();
    setAddingTeacher(true);
    setPanelError(null);
    try {
      await addTeacher(me, teacherEmail, teacherName);
      setTeacherEmail('');
      setTeacherName('');
      onNotify('המורה נוסף בהצלחה לרשימת המורשים');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'לא ניתן היה להוסיף את המורה.');
    } finally {
      setAddingTeacher(false);
    }
  };

  const handleRemoveTeacher = async (emailHash: string) => {
    setBusyId(emailHash);
    setPanelError(null);
    try {
      await removeTeacher(emailHash);
      setConfirmRemoveTeacherHash(null);
      onNotify('הרשאת המורה הוסרה');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'לא ניתן היה להסיר את המורה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveTeacherRequest = async (req: TeacherRequestDoc) => {
    setBusyId(`req-${req.emailHash}`);
    setPanelError(null);
    try {
      await approveRoleRequest(me, req);
      const roleLabel = REPOSITORY_ROLE_LABELS[req.requestedRole || 'teacher'];
      onNotify(`${req.fullName} אושר/ה בתפקיד ${roleLabel}`);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'לא ניתן היה לאשר את הבקשה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectTeacherRequest = async (emailHash: string) => {
    setBusyId(`req-${emailHash}`);
    setPanelError(null);
    try {
      await rejectTeacherRequest(me, emailHash);
      onNotify('בקשת הגישה סומנה כנדחתה');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה בדחיית הבקשה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTeacherRequest = async (emailHash: string) => {
    setBusyId(`req-${emailHash}`);
    setPanelError(null);
    try {
      await deleteTeacherRequest(emailHash);
      onNotify('הבקשה נמחקה');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה במחיקת הבקשה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkFeedbackReviewed = async (feedbackId: string) => {
    setBusyId(`fbk-${feedbackId}`);
    setPanelError(null);
    try {
      await markFeedbackReviewed(me, feedbackId);
      onNotify('המשוב סומן כנקרא');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה בעדכון המשוב.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFeedback = async (feedbackId: string) => {
    setBusyId(`fbk-${feedbackId}`);
    setPanelError(null);
    try {
      await deleteTeacherFeedback(feedbackId);
      onNotify('המשוב נמחק');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'שגיאה במחיקת המשוב.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleConversationMode = async () => {
    if (!isSuperAdmin || togglingConversation) return;
    setTogglingConversation(true);
    setPanelError(null);
    const nextEnabled = !conversationEnabled;
    try {
      await setConversationModeEnabled(me, nextEnabled);
      onNotify(
        nextEnabled
          ? 'מצב שיחה הופעל מרחוק — כפתור "מעבר לשיחה" מוצג כעת למשתמשים'
          : 'מצב שיחה הוסתר מרחוק — האפליקציה נפתחת במצב אימון בלבד',
      );
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'שגיאה בעדכון הגדרת מצב שיחה מרחוק.',
      );
    } finally {
      setTogglingConversation(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="admin-panel-title" className="text-base font-bold text-slate-900 truncate">
                {isSuperAdmin ? 'ממשק ניהול ובקרה — מנהל על' : 'לוח בקרה ואישור שיחות — מורה'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                אישור פתיחת שיחות, התראות שפה פוגענית, סינון מילים ומחיקת תוכן בסגירה
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור ממשק ניהול"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Remote Conversation Mode Feature Banner (Super Admin toggles, Teachers view live status) */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                conversationEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  {isSuperAdmin ? 'שליטה מרחוק: מצב שיחה' : 'סטטוס מצב שיחה'}
                </span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${
                    conversationEnabled
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  {conversationEnabled ? 'מאופשר מרחוק' : 'מוסתר (מצב אימון בלבד)'}
                </span>
                <button
                  type="button"
                  onClick={() => setTab('online')}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  <span>{onlinePresenceUsers.length} מחוברים כעת</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                {isSuperAdmin
                  ? conversationEnabled
                    ? 'כפתור "מעבר לשיחה" מוצג כעת במסך האימון לכל המשתמשים.'
                    : 'האפליקציה נפתחת במצב אימון בלבד ומצב שיחה מוסתר עד להפעלה מרחוק.'
                  : conversationEnabled
                    ? 'מצב שיחה מאופשר מרחוק — ניתן לצפות במחוברים כעת ולפתוח חדרי שיחה.'
                    : 'מצב שיחה מוסתר כעת עד להפעלה מרחוק על ידי מנהל העל. ניתן לראות מי מחובר כעת בלשונית "מחוברים כעת".'}
              </p>
            </div>
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              role="switch"
              aria-checked={conversationEnabled}
              disabled={togglingConversation}
              onClick={() => void handleToggleConversationMode()}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                conversationEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
              }`}
            >
              {togglingConversation ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    conversationEnabled ? 'bg-white' : 'bg-slate-400'
                  }`}
                />
              )}
              <span>
                {conversationEnabled ? 'הסתר מצב שיחה מרחוק' : 'הפעל מצב שיחה מרחוק'}
              </span>
            </button>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 pt-3.5 pb-2 border-b border-slate-100 shrink-0 overflow-x-auto">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl min-w-max">
            <button
              type="button"
              onClick={() => setTab('online')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'online'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-emerald-600" />
              מחוברים כעת
              <span
                className={`px-1.5 py-0.5 text-[11px] font-bold rounded-md tabular-nums ${
                  onlinePresenceUsers.length > 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {onlinePresenceUsers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('approvals')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'approvals'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              אישור שיחות
              {pendingRooms.length > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded-md tabular-nums">
                  {pendingRooms.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'alerts'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              התראות מילים
              {newAlertsCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded-md tabular-nums">
                  {newAlertsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('security')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'security'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              הגנה ואירועים
              {floodIncidents.filter((i) => i.status === 'new').length > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-800 rounded-md tabular-nums">
                  {floodIncidents.filter((i) => i.status === 'new').length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('words')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'words'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              מילים חסומות
              <span className="text-[11px] text-slate-400 tabular-nums">({wordsDraft.length})</span>
            </button>

            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('teachers')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'teachers'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  רשימת מורים
                  {pendingTeacherRequestsCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold bg-blue-100 text-blue-800 rounded-md tabular-nums">
                      {pendingTeacherRequestsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('feedback')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'feedback'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  משובי מורים
                  {newFeedbackCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-md tabular-nums">
                      {newFeedbackCount}
                    </span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {panelError && (
          <div
            role="alert"
            className="mx-5 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
          >
            {panelError}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto workspace-scroll p-5 sm:p-6 bg-[#FAFBFD]">
          {tab === 'online' && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white border border-emerald-200/90 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-emerald-700">מחוברים כעת</div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                    {onlinePresenceUsers.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-slate-500">במצב אימון</div>
                  <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                    {onlinePracticeCount}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-slate-500">במצב שיחה</div>
                  <div className="text-xl font-bold text-blue-700 tabular-nums mt-0.5">
                    {onlineChatCount}
                  </div>
                </div>
                <div className="bg-white border border-slate-200/90 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-slate-500">סה״כ רשומים</div>
                  <div className="text-xl font-bold text-slate-700 tabular-nums mt-0.5">
                    {sortedPresenceUsers.length}
                  </div>
                </div>
              </div>

              {/* Search & Mode Filter */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={presenceSearch}
                    onChange={(e) => setPresenceSearch(e.target.value)}
                    placeholder="חפש לפי שם, כתובת ארגונית, עמדה או תפקיד..."
                    className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                  {(
                    [
                      ['all', 'הכל'],
                      ['practice', 'באימון'],
                      ['chat', 'בשיחה'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPresenceModeFilter(key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        presenceModeFilter === key
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Connected Users List */}
              {filteredPresenceUsers.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center text-xs text-slate-500 space-y-1.5">
                  <p className="font-semibold text-slate-700">
                    לא נמצאו משתמשים מחוברים התואמים לחיפוש.
                  </p>
                  <p>
                    משתמשים שפתחו את האפליקציה בחשבון ארגוני מופיעים כאן בזמן אמת (גם במצב אימון וגם במצב שיחה).
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredPresenceUsers.map((user) => {
                    const isOnline = isPresenceOnlineNow(user, presenceTick);
                    const isSelf = user.uid === me.uid;
                    const orgAddress = `${user.orgHandle}@${user.domain}`;
                    return (
                      <div
                        key={user.uid}
                        className={`bg-white rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isOnline ? 'border-emerald-200/90' : 'border-slate-200/80 opacity-75'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                              title={isOnline ? 'מחובר כעת' : 'התנתק / לא פעיל'}
                              aria-hidden="true"
                            />
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {user.displayName}
                            </span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-md">
                                אתה
                              </span>
                            )}
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 border border-slate-200 text-slate-700 rounded-md">
                              {PRESENCE_ROLE_LABELS[user.role] || user.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                                user.mode === 'chat'
                                  ? 'bg-blue-50 border-blue-200 text-blue-800'
                                  : 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]'
                              }`}
                            >
                              {user.mode === 'chat' ? 'במצב שיחה' : 'במצב אימון'}
                            </span>
                          </div>

                          <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-slate-600" dir="ltr">
                              {orgAddress}
                            </span>
                            {user.stationLabel && (
                              <>
                                <span>·</span>
                                <span>עמדה: {user.stationLabel}</span>
                              </>
                            )}
                            <span>·</span>
                            <span className={isOnline ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                              {isOnline
                                ? formatRelativeSeen(user.lastSeenAt, presenceTick)
                                : `לא מחובר (${formatRelativeSeen(user.lastSeenAt, presenceTick)})`}
                            </span>
                          </div>
                        </div>

                        {!isSelf && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(orgAddress).then(
                                  () => onNotify(`כתובת המשתמש הועתקה: ${orgAddress}`),
                                  () => onNotify(`כתובת המשתמש: ${orgAddress}`),
                                );
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              העתק כתובת
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-[#F0F7FC] border border-[#C5DFEF] rounded-xl p-3 text-xs text-[#173D5C] leading-relaxed">
                הרשימה מתעדכנת בזמן אמת עבור כל משתמש המחובר בחשבון ארגוני (במסך האימון ובמצב שיחה). משתמשים שנכנסו למסך האימון כאורחים ללא לחיצה על &quot;כניסה&quot; אינם מופיעים עד להתחברותם.
              </div>
            </div>
          )}

          {tab === 'approvals' && (
            <div className="space-y-6">
              {/* Pending approval queue */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    בקשות שיחה הממתינות לאישור ({pendingRooms.length})
                  </h3>
                </div>
                {pendingRooms.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-xl p-6 text-center text-xs text-slate-500">
                    אין כרגע בקשות שיחה הממתינות לאישור.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pendingRooms.map((room) => {
                      const isBusy = busyId === room.roomId;
                      const confirming = confirmCloseRoomId === room.roomId;
                      return (
                        <div
                          key={room.roomId}
                          className="bg-white border border-amber-200/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {room.title}
                              </span>
                              <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-800 rounded-md">
                                ממתין לאישור
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {room.type === 'lan_pair' ? 'קוד חדר מקומי' : 'שיחה אישית'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                              <span>{room.participantIds.length} משתתפים</span>
                              {room.stationCode && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono text-slate-700" dir="ltr">
                                    {room.stationCode}
                                  </span>
                                </>
                              )}
                              {room.createdAt && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono tabular-nums">
                                    {formatDateTime(room.createdAt)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveRoom(room)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              אשר שיחה
                            </button>

                            {confirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCloseAndWipeRoom(room)}
                                  className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  אשר מחיקה
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCloseRoomId(null)}
                                  className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  ביטול
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmCloseRoomId(room.roomId)}
                                className="px-3 py-2 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              >
                                דחה ומחק
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Active / waiting rooms overview */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  שיחות פעילות ומאושרות ({openRooms.length})
                </h3>
                {openRooms.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-xl p-6 text-center text-xs text-slate-500">
                    אין כרגע שיחות פעילות.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {openRooms.map((room) => {
                      const isBusy = busyId === room.roomId;
                      const confirming = confirmCloseRoomId === room.roomId;
                      return (
                        <div
                          key={room.roomId}
                          className="bg-white border border-slate-200/90 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {room.title}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                                  room.status === 'active'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {room.status === 'active' ? 'פעילה' : 'ממתינה לחבר'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                              <span>{room.participantIds.length}/2 משתתפים</span>
                              {room.stationCode && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono" dir="ltr">
                                    {room.stationCode}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenRoom(room.roomId);
                                onClose();
                              }}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              פתח
                            </button>
                            {confirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleCloseAndWipeRoom(room)}
                                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  מחק תוכן וסגור
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCloseRoomId(null)}
                                  className="px-2.5 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  ביטול
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmCloseRoomId(room.roomId)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                              >
                                <Trash2 className="w-3 h-3" />
                                סגור ומחק
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'alerts' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  התראות על מילים פוגעניות או אלימות ({alerts.length})
                </h3>
                <span className="text-xs text-slate-500">
                  {newAlertsCount > 0 ? `${newAlertsCount} ממתינות לטיפול` : 'הכל טופל'}
                </span>
              </div>

              {alerts.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center text-xs text-slate-500">
                  לא התקבלו התראות על שפה פוגענית או אלימה.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {alerts.map((alert) => {
                    const isBusy = busyId === alert.id;
                    const roomOpen = allRooms.some(
                      (r) => r.roomId === alert.roomId && r.status !== 'closed' && r.status !== 'archived',
                    );
                    return (
                      <div
                        key={alert.id}
                        className={`bg-white rounded-xl p-4 border space-y-2.5 ${
                          alert.status === 'new' ? 'border-rose-200' : 'border-slate-200/90 opacity-80'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900">
                              {alert.senderName}
                            </span>
                            <span className="text-xs font-mono text-slate-500" dir="ltr">
                              @{alert.senderHandle}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs font-medium text-slate-700">
                              {alert.roomTitle}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                                alert.blocked
                                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {alert.blocked ? 'שליחה נחסמה' : 'נשלחה עם התראה'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {formatDateTime(alert.createdAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {alert.matchedWords.map((word, i) => (
                            <span
                              key={`${alert.id}-w-${i}`}
                              className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold"
                            >
                              {word}
                            </span>
                          ))}
                        </div>

                        {alert.excerpt && (
                          <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-xs text-slate-800 leading-relaxed">
                            {alert.excerpt}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            {alert.status === 'new' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleMarkAlertHandled(alert.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                סמן כטופל
                              </button>
                            )}
                            {roomOpen && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleCloseRoomFromAlert(alert.roomId)}
                                className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                סגור שיחה ומחק תוכן
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteAlert(alert.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            מחק התראה
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'words' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">מדיניות בקרת שפה</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {hasCustomConfig
                        ? 'רשימה מותאמת אישית שמורה ופעילה בכל העמדות.'
                        : 'פועלת כעת רשימת ברירת מחדל. לחצו שמור כדי להתאים ולשמור בארגון.'}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {wordsDraft.length} / {LIMITS.MODERATION_WORDS_MAX}
                  </span>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={blockDraft}
                    onChange={(e) => setBlockDraft(e.target.checked)}
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    חסום שליחת הודעה עם מילה פוגענית ושלח התראה מיידית למורה
                  </span>
                </label>

                <form onSubmit={handleAddWords} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newWordInput}
                    onChange={(e) => setNewWordInput(e.target.value)}
                    placeholder="הוסף מילה או ביטוי (אפשר מופרדים בפסיק)..."
                    className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    הוסף
                  </button>
                </form>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={wordSearch}
                      onChange={(e) => setWordSearch(e.target.value)}
                      placeholder="חפש ברשימה..."
                      className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadDefaults}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      טען ברירת מחדל
                    </button>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => void handleSaveModeration()}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {savingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      שמור שינויים
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                {filteredWords.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">
                    לא נמצאו מילים תואמות.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {filteredWords.map((word) => (
                      <span
                        key={word}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                      >
                        {word}
                        <button
                          type="button"
                          onClick={() => handleRemoveWord(word)}
                          aria-label={`הסר ${word}`}
                          className="text-slate-400 hover:text-rose-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'teachers' && isSuperAdmin && (
            <div className="space-y-5">
              {/* Pending / Submitted Educator & Repository Role Requests */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    בקשות הצטרפות לצוות ומאגר ({pendingTeacherRequestsCount} ממתינות)
                  </h3>
                  {onOpenRepository && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRepository();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
                    >
                      פתח איזור המאגר וניהול עורכים
                    </button>
                  )}
                </div>
                {requestsLoading ? (
                  <div className="h-16 bg-slate-100 rounded-xl" />
                ) : teacherRequests.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-xl p-5 text-center text-xs text-slate-500">
                    אין כרגע בקשות הצטרפות.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {teacherRequests.map((req) => {
                      const isBusy = busyId === `req-${req.emailHash}`;
                      const isPending = req.status === 'pending';
                      const reqRoleLabel = REPOSITORY_ROLE_LABELS[req.requestedRole || 'teacher'];
                      return (
                        <div
                          key={req.emailHash}
                          className={`bg-white rounded-xl p-4 border space-y-2.5 ${
                            isPending ? 'border-blue-200' : 'border-slate-200/80 opacity-85'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="text-sm font-bold text-slate-900">
                                {req.fullName}
                              </span>
                              <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200">
                                {reqRoleLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                                  req.status === 'pending'
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : req.status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}
                              >
                                {req.status === 'pending'
                                  ? 'ממתינה לאישור'
                                  : req.status === 'approved'
                                    ? 'אושרה'
                                    : 'נדחתה'}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                              {formatDateTime(req.createdAt)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate font-medium text-slate-800">
                                {req.schoolName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{req.roleTitle}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <a
                                href={`tel:${req.phone}`}
                                dir="ltr"
                                className="font-mono text-blue-700 hover:underline"
                              >
                                {req.phone}
                              </a>
                            </div>
                            <div className="font-mono text-slate-500 truncate" dir="ltr">
                              {req.email}
                            </div>
                          </div>

                          {req.requestedDomains && req.requestedDomains.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {req.requestedDomains.map((domId) => (
                                <span
                                  key={domId}
                                  className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700"
                                >
                                  {REPOSITORY_DOMAINS.find((d) => d.id === domId)?.label || domId}
                                </span>
                              ))}
                            </div>
                          )}

                          {req.notes && (
                            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2 leading-relaxed">
                              {req.notes}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                            <div className="flex items-center gap-2">
                              {isPending && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleApproveTeacherRequest(req)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  אשר תפקיד
                                </button>
                              )}
                              {isPending && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleRejectTeacherRequest(req.emailHash)}
                                  className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  דחה
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteTeacherRequest(req.emailHash)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              מחק
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddTeacher}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <UserPlus className="w-4 h-4 text-blue-600" />
                  הוספת מורה מורשה
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  מורים מורשים יכולים לאשר שיחות, לקבל התראות מילים פוגעניות, לערוך את רשימת המילים החסומות ולסגור שיחות. חשבון מנהל העל נשאר פעיל תמיד.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.DISPLAY_NAME_MAX}
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="שם מלא של המורה"
                    className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={teacherEmail}
                    onChange={(e) => setTeacherEmail(e.target.value)}
                    placeholder="teacher@edu-haifa.org.il"
                    className="px-3.5 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingTeacher}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    {addingTeacher ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    הוסף לרשימת המורים
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">
                  מורים מורשים ({teachers.length})
                </h3>
                {teachersLoading ? (
                  <div className="h-14 bg-slate-100 rounded-xl" />
                ) : teachers.length === 0 ? (
                  <div className="bg-white border border-slate-200/80 rounded-xl p-6 text-center text-xs text-slate-500">
                    עדיין לא נוספו מורים נוספים. כרגע רק מנהל העל מאשר שיחות ומקבל התראות.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {teachers.map((teacher) => {
                      const confirming = confirmRemoveTeacherHash === teacher.emailHash;
                      const isBusy = busyId === teacher.emailHash;
                      return (
                        <div
                          key={teacher.emailHash}
                          className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {teacher.displayName}
                            </div>
                            <div className="text-xs font-mono text-slate-500 truncate" dir="ltr">
                              {teacher.email}
                            </div>
                          </div>
                          {confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRemoveTeacher(teacher.emailHash)}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                אשר הסרה
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveTeacherHash(null)}
                                className="px-2.5 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                ביטול
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveTeacherHash(teacher.emailHash)}
                              className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              הסר הרשאה
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'feedback' && isSuperAdmin && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  משובים מהמורים והצוות החינוכי ({feedbackItems.length})
                </h3>
                <span className="text-xs text-slate-500">
                  {newFeedbackCount > 0 ? `${newFeedbackCount} חדשים` : 'הכל נקרא'}
                </span>
              </div>

              {feedbackLoading ? (
                <div className="h-20 bg-slate-100 rounded-xl" />
              ) : feedbackItems.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center text-xs text-slate-500">
                  עדיין לא התקבלו משובים ממורים. מורים יכולים לשלוח משוב מתוך דף אודות או מהמדריך.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {feedbackItems.map((fb) => {
                    const isBusy = busyId === `fbk-${fb.id}`;
                    const isNew = fb.status === 'new';
                    return (
                      <div
                        key={fb.id}
                        className={`bg-white rounded-xl p-4 border space-y-2.5 ${
                          isNew ? 'border-emerald-200' : 'border-slate-200/80 opacity-85'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="text-sm font-bold text-slate-900">
                              {fb.subject}
                            </span>
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#F0F7FC] border border-[#CFE3F3] text-[#173D5C] rounded-md">
                              {FEEDBACK_CATEGORY_LABELS[fb.category]}
                            </span>
                            {isNew && (
                              <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md">
                                חדש
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                            {formatDateTime(fb.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{fb.senderName}</span>
                          <span className="font-mono text-slate-400" dir="ltr">
                            @{fb.senderHandle}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>{FEEDBACK_SOURCE_LABELS[fb.source]}</span>
                          {fb.rating > 0 && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-0.5" aria-label={`דירוג ${fb.rating} מתוך 5`}>
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`w-3.5 h-3.5 ${
                                      s <= fb.rating
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-slate-200'
                                    }`}
                                  />
                                ))}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-slate-800 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap">
                          {fb.message}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                          <div>
                            {isNew && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleMarkFeedbackReviewed(fb.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                סמן כנקרא
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteFeedback(fb.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            מחק משוב
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'security' && (
            <SecurityIncidentsTab
              me={me}
              incidents={floodIncidents}
              gatewayState={gatewayState}
              onNotify={onNotify}
              onError={setPanelError}
            />
          )}
        </div>
      </div>
    </div>
  );
}
