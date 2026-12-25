import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { formatCountdown } from '../lib/antiFlood';
import { db } from '../lib/firebase';
import { ANTI_FLOOD_LIMITS } from '../lib/validation';
import {
  clearGatewayBlock,
  deleteFloodIncident,
  liftUserSuspension,
  markFloodIncidentReviewed,
  triggerGatewayBlock,
} from '../lib/workspaceService';
import type {
  FloodIncidentDoc,
  FloodIncidentType,
  GatewayProtectionDoc,
  UserProfile,
  UserRateLimitDoc,
} from '../types';

interface SecurityIncidentsTabProps {
  me: UserProfile;
  incidents: FloodIncidentDoc[];
  gatewayState: GatewayProtectionDoc | null;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const INCIDENT_TYPE_LABELS: Record<FloodIncidentType, string> = {
  rate_limit: 'חריגת קצב (1/10 שנ׳)',
  char_spam: 'רצף אותיות / דפוס',
  enter_flood: 'הצפת מקש אנטר',
  user_suspension: 'השעיית משתמש (דקה)',
  gateway_flood_block: 'חסימת מבוא זמנית',
};

const ACTION_LABELS: Record<string, string> = {
  message: 'שליחת הודעה',
  room_create: 'פתיחת חדר',
  room_join: 'הצטרפות לחדר',
  enter_key: 'מקש אנטר',
  text_input: 'הקלדה חופשית',
  feedback: 'משוב מורה',
  teacher_request: 'בקשת גישה',
  gateway: 'מבוא רשת',
};

function formatFullDateTime(ts?: { toDate: () => Date } | null): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('he-IL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(ts.toDate());
  } catch {
    return '—';
  }
}

export function SecurityIncidentsTab({
  me,
  incidents,
  gatewayState,
  onNotify,
  onError,
}: SecurityIncidentsTabProps) {
  const isSuperAdmin = me.role === 'super_admin';
  const [filter, setFilter] = useState<'all' | FloodIncidentType>('all');
  const [rateLimits, setRateLimits] = useState<UserRateLimitDoc[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const q = query(collection(db, 'rateLimits'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setRateLimits(snapshot.docs.map((d) => d.data() as UserRateLimitDoc));
      },
      () => {
        // Non-fatal
      },
    );
    return unsubscribe;
  }, []);

  const gatewayBlockedUntilMs = gatewayState?.blockedUntil?.toMillis?.() ?? 0;
  const gatewayActive = Boolean(gatewayState?.blocked && gatewayBlockedUntilMs > nowMs);

  const suspendedUsers = useMemo(
    () =>
      rateLimits
        .filter((r) => (r.suspendedUntil?.toMillis?.() ?? 0) > nowMs)
        .sort(
          (a, b) =>
            (b.suspendedUntil?.toMillis?.() ?? 0) - (a.suspendedUntil?.toMillis?.() ?? 0),
        ),
    [rateLimits, nowMs],
  );

  // Live countdown ticker only while a suspension or gateway block is active
  useEffect(() => {
    if (!gatewayActive && suspendedUsers.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [gatewayActive, suspendedUsers.length]);

  const filteredIncidents = useMemo(() => {
    if (filter === 'all') return incidents;
    return incidents.filter((inc) => inc.type === filter);
  }, [incidents, filter]);

  const handleUnlockGateway = async () => {
    setBusyId('gateway-unlock');
    onError(null);
    try {
      await clearGatewayBlock(me);
      onNotify('חסימת המבוא שוחררה');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'שחרור חסימת המבוא נכשל.');
    } finally {
      setBusyId(null);
    }
  };

  const handleManualGatewayLock = async () => {
    setBusyId('gateway-lock');
    onError(null);
    try {
      await triggerGatewayBlock(
        me,
        `חסימת מבוא יזומה על ידי ${me.displayName} (2 דקות)`,
        ANTI_FLOOD_LIMITS.GATEWAY_INCIDENT_THRESHOLD,
        ANTI_FLOOD_LIMITS.GATEWAY_BLOCK_MS,
      );
      setNowMs(Date.now());
      onNotify('חסימת מבוא זמנית הופעלה ל-2 דקות');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'הפעלת החסימה נכשלה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLiftSuspension = async (uid: string) => {
    setBusyId(`sus-${uid}`);
    onError(null);
    try {
      await liftUserSuspension(uid);
      onNotify('ההשעיה הוסרה והמשתמש יכול להמשיך');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'הסרת ההשעיה נכשלה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkReviewed = async (incidentId: string) => {
    setBusyId(`inc-${incidentId}`);
    onError(null);
    try {
      await markFloodIncidentReviewed(me, incidentId);
      onNotify('האירוע סומן כטופל');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'עדכון האירוע נכשל.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteIncident = async (incidentId: string) => {
    setBusyId(`del-${incidentId}`);
    onError(null);
    try {
      await deleteFloodIncident(incidentId);
      onNotify('רישום האירוע נמחק');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'מחיקת האירוע נכשלה.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportJson = () => {
    try {
      const payload = filteredIncidents.map((inc) => ({
        id: inc.id,
        createdAt: inc.createdAt?.toDate?.()?.toISOString?.() ?? '',
        type: inc.type,
        severity: inc.severity,
        userName: inc.userName,
        userHandle: inc.userHandle,
        userRole: inc.userRole,
        uid: inc.uid,
        roomId: inc.roomId,
        action: inc.action,
        sourceGroup: inc.sourceGroup,
        clientInfo: inc.clientInfo,
        requestsInWindow: inc.requestsInWindow,
        windowSeconds: inc.windowSeconds,
        suspendedUntil: inc.suspendedUntilMs
          ? new Date(inc.suspendedUntilMs).toISOString()
          : '',
        blockedUntil: inc.blockedUntilMs ? new Date(inc.blockedUntilMs).toISOString() : '',
        reason: inc.reason,
        status: inc.status,
      }));
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flood-incidents-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('קובץ רישום האירועים הורד');
    } catch {
      onError('ייצוא קובץ האירועים נכשל.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Classroom Capacity & Policy Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[#CFE3F3] bg-[#F0F7FC] p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#173D5C]">
            <Users className="w-4 h-4 text-[#2571AD]" />
            מדיניות הגנה מפני הצפת בקשות
          </div>
          <p className="text-xs text-[#173D5C]/90 leading-relaxed">
            קיבולת כיתה: עד <strong>{ANTI_FLOOD_LIMITS.CLASS_MAX_STUDENTS} תלמידים</strong> · תקרה
            קשיחה למשתמש בודד: <strong>בקשה אחת כל 10 שניות</strong> (נאכף גם בכללי השרת) · בהצפת
            אותיות או אנטר מהיר: <strong>השעיה לדקה + התראה למורה</strong>.
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 flex flex-col justify-between gap-2.5 ${
            gatewayActive
              ? 'border-[#EBC0CA] bg-[#FDF2F4]'
              : 'border-[#C5E4D3] bg-[#EFF8F3]'
          }`}
        >
          <div className="space-y-1">
            <div
              className={`flex items-center gap-2 text-xs font-bold ${
                gatewayActive ? 'text-[#5C1F2F]' : 'text-[#18442D]'
              }`}
            >
              {gatewayActive ? (
                <ShieldAlert className="w-4 h-4 text-[#B3435E]" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#2B8255]" />
              )}
              {gatewayActive
                ? `חסימת מבוא זמנית פעילה (${formatCountdown(gatewayBlockedUntilMs - nowMs)})`
                : 'מבוא הרשת פתוח ותקין'}
            </div>
            <p
              className={`text-xs leading-relaxed ${
                gatewayActive ? 'text-[#5C1F2F]/90' : 'text-[#18442D]/90'
              }`}
            >
              {gatewayActive
                ? `${gatewayState?.reason || 'זוהתה הצפת בקשות'} · קבוצה: ${gatewayState?.sourceGroup || 'כללי'}`
                : 'בזיהוי 4 אירועי הצפה תוך דקה תופעל אוטומטית חסימת מבוא זמנית ל-2 דקות לתלמידים (ללא חסימת צוות חינוכי).'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {gatewayActive ? (
              <button
                type="button"
                disabled={busyId === 'gateway-unlock'}
                onClick={() => void handleUnlockGateway()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                שחרר חסימת מבוא עכשיו
              </button>
            ) : (
              <button
                type="button"
                disabled={busyId === 'gateway-lock'}
                onClick={() => void handleManualGatewayLock()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#FDF2F4] border border-[#EBC0CA] disabled:opacity-50 text-[#5C1F2F] text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                הפעל חסימת חירום (2 דק׳)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Currently Suspended Users */}
      {suspendedUsers.length > 0 && (
        <div className="rounded-2xl border border-[#F0E1AE] bg-[#FEFAEB] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#55420E]">
            <Clock className="w-4 h-4 text-[#A07A12]" />
            משתמשים מושעים כעת ({suspendedUsers.length})
          </div>
          <div className="space-y-2">
            {suspendedUsers.map((rl) => {
              const remMs = (rl.suspendedUntil?.toMillis?.() ?? 0) - nowMs;
              return (
                <div
                  key={rl.uid}
                  className="bg-white border border-[#F0E1AE] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="text-xs text-slate-700 space-y-0.5">
                    <div className="font-mono text-slate-900 font-semibold" dir="ltr">
                      {rl.uid}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      הפרות מצטברות: {rl.violationCount} · זמן נותר:{' '}
                      <strong className="text-[#A07A12] tabular-nums">
                        {formatCountdown(remMs)}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `sus-${rl.uid}`}
                    onClick={() => void handleLiftSuspension(rl.uid)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    שחרר השעיה
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Incident Log Header + Filters + Export */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `הכל (${incidents.length})`],
              ['user_suspension', 'השעיות'],
              ['char_spam', 'רצף אותיות'],
              ['enter_flood', 'הצפת אנטר'],
              ['rate_limit', 'חריגת קצב'],
              ['gateway_flood_block', 'חסימת מבוא'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredIncidents.length > 0 && (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ייצוא יומן (JSON)
          </button>
        )}
      </div>

      {/* Exact Incident List */}
      {filteredIncidents.length === 0 ? (
        <div className="py-12 text-center bg-white border border-slate-200/80 rounded-2xl">
          <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">אין אירועי הצפה או חריגות קצב</p>
          <p className="text-xs text-slate-500 mt-1">
            כל אירוע של חריגת קצב, רצף אותיות, הצפת אנטר או חסימת מבוא יירשם כאן בדיוק מלא.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredIncidents.map((inc) => {
            const isNew = inc.status === 'new';
            const severityStyle =
              inc.severity === 'critical'
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : inc.severity === 'high'
                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200';
            const severityLabel =
              inc.severity === 'critical'
                ? 'קריטי'
                : inc.severity === 'high'
                  ? 'גבוה'
                  : 'אזהרה';

            return (
              <div
                key={inc.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  isNew
                    ? 'bg-white border-rose-200 shadow-[0_1px_4px_rgba(179,67,94,0.08)]'
                    : 'bg-slate-50/70 border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${severityStyle}`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {severityLabel}
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {INCIDENT_TYPE_LABELS[inc.type] || inc.type}
                    </span>
                    {isNew && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        חדש
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-slate-500" dir="ltr">
                    {formatFullDateTime(inc.createdAt)}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
                  {inc.reason}
                </p>

                {/* Precise forensic details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-800">משתמש: </span>
                    {inc.userName} ({inc.userHandle})
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">פעולה: </span>
                    {ACTION_LABELS[inc.action] || inc.action}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">קצב נמדד: </span>
                    {inc.requestsInWindow} ב-{inc.windowSeconds} שנ׳
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">קבוצת כתובות: </span>
                    <span className="font-mono" dir="ltr">
                      {inc.sourceGroup}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="font-semibold text-slate-800">מכשיר/דפדפן: </span>
                    <span dir="ltr">{inc.clientInfo || '—'}</span>
                  </div>
                  <div className="truncate">
                    <span className="font-semibold text-slate-800">מזהה אירוע: </span>
                    <span className="font-mono" dir="ltr">
                      {inc.id}
                    </span>
                  </div>
                  {inc.roomId && (
                    <div className="truncate">
                      <span className="font-semibold text-slate-800">חדר: </span>
                      <span className="font-mono" dir="ltr">
                        {inc.roomId}
                      </span>
                    </div>
                  )}
                  {inc.suspendedUntilMs > 0 && (
                    <div>
                      <span className="font-semibold text-slate-800">השעיה עד: </span>
                      <span className="font-mono" dir="ltr">
                        {new Date(inc.suspendedUntilMs).toLocaleTimeString('he-IL')}
                      </span>
                    </div>
                  )}
                  {inc.blockedUntilMs > 0 && (
                    <div>
                      <span className="font-semibold text-slate-800">חסימת מבוא עד: </span>
                      <span className="font-mono" dir="ltr">
                        {new Date(inc.blockedUntilMs).toLocaleTimeString('he-IL')}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <div>
                    {isNew && (
                      <button
                        type="button"
                        disabled={busyId === `inc-${inc.id}`}
                        onClick={() => void handleMarkReviewed(inc.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        סמן כטופל
                      </button>
                    )}
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={busyId === `del-${inc.id}`}
                      onClick={() => void handleDeleteIncident(inc.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      מחק רישום
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
