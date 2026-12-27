import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Hand,
  Link2,
  Lock,
  Monitor,
  PauseCircle,
  Pencil,
  PlayCircle,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { E2EEStatus } from '../hooks/useRoomEncryption';
import { P2P_ENABLED } from '../hooks/useLanPeer';
import { formatOrgAddress, LIMITS } from '../lib/validation';
import type { P2PStatus, RoomDoc, RoomMemberDoc } from '../types';
import type { RoomDrawerTab } from './MeetingControlBar';

interface RoomInfoDrawerProps {
  open: boolean;
  initialTab?: RoomDrawerTab;
  room: RoomDoc;
  members: RoomMemberDoc[];
  myUid: string;
  isStaff: boolean;
  durationLabel?: string;
  e2eeStatus: E2EEStatus;
  e2eeFingerprint: string | null;
  p2pStatus: P2PStatus;
  iceState: string;
  latencyMs: number | null;
  onClose: () => void;
  onCopyInviteLink: () => void;
  onRenameRoom: (title: string) => Promise<void>;
  onToggleChatPaused: (paused: boolean) => Promise<void>;
  onLowerHand: (member: RoomMemberDoc) => Promise<void>;
  onConnectLan: () => void;
  onDisconnectLan: () => void;
  onPingLan: () => void;
  onApproveRoom: () => void;
  onCloseAndWipeRoom: () => void;
}

const ICE_LABEL: Record<string, string> = {
  new: 'טרם הופעל',
  checking: 'מחפש נתיב מקומי',
  connected: 'מחובר ישירות',
  completed: 'חיבור מאומת',
  disconnected: 'מנותק זמנית',
  failed: 'חומת אש / VLAN מפריד',
  closed: 'סגור',
};

const ROOM_STATUS_LABEL: Record<RoomDoc['status'], string> = {
  pending_approval: 'חדר המתנה (ממתין לאישור מורה)',
  waiting: 'ממתינה לחבר השני',
  active: 'שיחה פעילה',
  closed: 'סגורה (התוכן נמחק)',
  archived: 'סגורה',
};

export function RoomInfoDrawer({
  open,
  initialTab = 'participants',
  room,
  members,
  myUid,
  isStaff,
  durationLabel,
  e2eeStatus,
  e2eeFingerprint,
  p2pStatus,
  iceState,
  latencyMs,
  onClose,
  onCopyInviteLink,
  onRenameRoom,
  onToggleChatPaused,
  onLowerHand,
  onConnectLan,
  onDisconnectLan,
  onPingLan,
  onApproveRoom,
  onCloseAndWipeRoom,
}: RoomInfoDrawerProps) {
  const [tab, setTab] = useState<RoomDrawerTab>(initialTab);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [titleDraft, setTitleDraft] = useState(room.title);
  const [renaming, setRenaming] = useState(false);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [hostError, setHostError] = useState<string | null>(null);

  const isCreator = room.createdBy === myUid;
  const isClosed = room.status === 'closed' || room.status === 'archived';
  const canManageHost = (isCreator || isStaff) && !isClosed;
  const canApprove = isStaff && room.status === 'pending_approval';
  const chatPaused = Boolean(room.chatPaused);

  useEffect(() => {
    if (open) {
      setTab(initialTab === 'host' && !canManageHost ? 'participants' : initialTab);
      setTitleDraft(room.title);
      setHostError(null);
      setConfirmClose(false);
    }
  }, [open, initialTab, room.roomId, room.title, canManageHost]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const tabs: Array<{ id: RoomDrawerTab; label: string }> = canManageHost
    ? [
        { id: 'participants', label: `משתתפים (${members.length})` },
        { id: 'host', label: 'ניהול מארח' },
        { id: 'details', label: 'פרטים' },
      ]
    : [
        { id: 'participants', label: `משתתפים (${members.length})` },
        { id: 'details', label: 'פרטים' },
      ];

  const handleCopyCode = async () => {
    if (!room.stationCode) return;
    try {
      await navigator.clipboard.writeText(room.stationCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleLinkClick = () => {
    onCopyInviteLink();
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleSaveTitle = async () => {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setHostError('נא להזין שם שיחה.');
      return;
    }
    if (trimmed === room.title) return;
    setRenaming(true);
    setHostError(null);
    try {
      await onRenameRoom(trimmed);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : 'לא ניתן היה לעדכן את שם השיחה.');
    } finally {
      setRenaming(false);
    }
  };

  const handlePauseToggle = async () => {
    setPauseBusy(true);
    setHostError(null);
    try {
      await onToggleChatPaused(!chatPaused);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : 'לא ניתן היה לעדכן את מצב הכתיבה.');
    } finally {
      setPauseBusy(false);
    }
  };

  const raisedMembers = members.filter((m) => m.handRaised);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="חלונית משתתפים וניהול שיחה"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{room.title}</h3>
          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
            <span>{ROOM_STATUS_LABEL[room.status] || room.status}</span>
            {durationLabel && room.status === 'active' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums" dir="ltr">
                  {durationLabel}
                </span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="סגור חלונית"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="לשוניות ניהול שיחה"
        className="px-3 pt-3 pb-2 border-b border-slate-100 shrink-0"
      >
        <div className={`grid gap-1 p-1 bg-slate-100 rounded-xl ${canManageHost ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-5 flex-1 overflow-y-auto workspace-scroll">
        {tab === 'participants' && (
          <>
            {/* Quick Invite Actions */}
            {!isClosed && (
              <div className="grid grid-cols-2 gap-2">
                {room.stationCode ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCode ? 'קוד הועתק' : `קוד ${room.stationCode}`}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleLinkClick}
                  className={`${room.stationCode ? '' : 'col-span-2'} min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap`}
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  {copiedLink ? 'הקישור הועתק' : 'העתק קישור'}
                </button>
              </div>
            )}

            {/* Waiting Room Admit Strip for Staff */}
            {canApprove && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2.5">
                <div className="text-xs font-bold text-amber-900">חדר המתנה</div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  השיחה ממתינה לאישור כניסה לפני פתיחת הכתיבה והשיתוף.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onApproveRoom}
                    className="min-h-[36px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    אשר כניסה
                  </button>
                  <button
                    type="button"
                    onClick={onCloseAndWipeRoom}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    דחה ומחק
                  </button>
                </div>
              </div>
            )}

            {/* Raised Hands Queue */}
            {raisedMembers.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <Hand className="w-3.5 h-3.5" />
                  ידיים מורמות ({raisedMembers.length})
                </div>
                <div className="space-y-1.5">
                  {raisedMembers.map((m) => (
                    <div
                      key={`hand-${m.uid}`}
                      className="flex items-center justify-between gap-2 text-xs text-amber-950"
                    >
                      <span className="font-semibold truncate">
                        {m.displayName}
                        {m.uid === myUid ? ' (אתה)' : ''}
                      </span>
                      {(canManageHost || m.uid === myUid) && (
                        <button
                          type="button"
                          onClick={() => void onLowerHand(m)}
                          className="px-2 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          הורד יד
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Participants List */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  משתתפים בחדר ({members.length}/2)
                </span>
                {chatPaused && (
                  <span className="text-amber-700 font-semibold">כתיבה מוקפאת</span>
                )}
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                {members.map((member) => {
                  const isHost = member.uid === room.createdBy || member.role === 'owner';
                  return (
                    <div key={member.uid} className="p-3 flex items-start gap-2.5 bg-white">
                      <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">
                        {member.displayName.slice(0, 1)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {member.displayName}
                            {member.uid === myUid ? ' (אתה)' : ''}
                          </div>
                          {member.handRaised && (
                            <Hand
                              className="w-4 h-4 text-amber-600 shrink-0"
                              aria-label="יד מורמת"
                            />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <span className="font-semibold text-slate-700">
                            {isHost ? 'מארח' : 'משתתף'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono truncate" dir="ltr">
                            {formatOrgAddress(member.orgHandle, member.domain)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Monitor className="w-3 h-3 shrink-0" />
                          <span className="truncate">{member.stationLabel || 'עמדת עבודה'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {members.length === 0 && (
                  <div className="p-3.5 bg-slate-50/70 text-xs text-slate-600 leading-relaxed">
                    {room.participantIds.length > 0
                      ? `טוען פרטי משתתפים (${room.participantIds.length})...`
                      : 'אין כרגע משתתפים רשומים בחדר.'}
                  </div>
                )}
                {members.length === 1 && !isClosed && (
                  <div className="p-3 bg-slate-50/70 text-xs text-slate-500">
                    ממתין למשתתף השני להצטרף לחדר...
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {tab === 'host' && canManageHost && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Shield className="w-4 h-4 text-blue-600" />
              פקדי מארח וניהול שיחה
            </div>

            {hostError && (
              <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {hostError}
              </p>
            )}

            {/* Admit / Deny pending room */}
            {canApprove && (
              <section className="pb-4 border-b border-slate-100 space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">חדר המתנה</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onApproveRoom}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    אשר כניסה
                  </button>
                  <button
                    type="button"
                    onClick={onCloseAndWipeRoom}
                    className="min-h-[40px] px-3 py-2 bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    דחה ומחק
                  </button>
                </div>
              </section>
            )}

            {/* Pause / Resume student writing */}
            {room.status === 'active' && (
              <section className="pb-4 border-b border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">הקפאת כתיבה לתלמיד</div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      כשמופעל, רק מורים יכולים לשלוח הודעות זמנית (בדומה להשתקת צ׳אט ב-Zoom / Meet).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pauseBusy}
                  onClick={() => void handlePauseToggle()}
                  className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                    chatPaused
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950'
                  }`}
                >
                  {chatPaused ? (
                    <>
                      <PlayCircle className="w-4 h-4" />
                      חדש כתיבה למשתתפים
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4" />
                      הקפא כתיבה זמנית
                    </>
                  )}
                </button>
              </section>
            )}

            {/* Rename Meeting */}
            <section className="pb-4 border-b border-slate-100 space-y-2">
              <label className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5 text-slate-500" />
                שם השיחה / השיעור
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  maxLength={LIMITS.ROOM_TITLE_MAX}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveTitle();
                  }}
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                />
                <button
                  type="button"
                  disabled={renaming || !titleDraft.trim() || titleDraft.trim() === room.title}
                  onClick={() => void handleSaveTitle()}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {renaming ? 'שומר...' : 'שמור'}
                </button>
              </div>
            </section>

            {/* Lower all raised hands */}
            {raisedMembers.length > 0 && (
              <section className="pb-4 border-b border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-900">
                  ידיים מורמות ({raisedMembers.length})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    for (const m of raisedMembers) {
                      void onLowerHand(m);
                    }
                  }}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <Hand className="w-3.5 h-3.5" />
                  הורד את כל הידיים
                </button>
              </section>
            )}
          </div>
        )}

        {tab === 'details' && (
          <div className="space-y-5">
            {/* Pairing Code section */}
            {room.type === 'lan_pair' && room.stationCode && !isClosed && (
              <section className="pb-4 border-b border-slate-100">
                <div className="text-xs font-medium text-slate-500 mb-2">
                  קוד הצטרפות לחדר
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl">
                  <span
                    dir="ltr"
                    className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900 tabular-nums"
                  >
                    {room.stationCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCode ? 'הועתק' : 'העתק'}
                  </button>
                </div>
              </section>
            )}

            {/* Direct WebRTC LAN Status (hidden while P2P_ENABLED is false) */}
            {P2P_ENABLED && (
              <section className="pb-4 border-b border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">ערוץ רשת מקומית (P2P)</span>
                  {p2pStatus === 'connected' ? (
                    <Wifi className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-slate-400" />
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">מצב ערוץ</span>
                    <span
                      className={`font-semibold ${
                        p2pStatus === 'connected'
                          ? 'text-emerald-700'
                          : p2pStatus === 'connecting'
                            ? 'text-blue-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {p2pStatus === 'connected'
                        ? 'ישיר פעיל'
                        : p2pStatus === 'connecting'
                          ? 'מקים חיבור...'
                          : p2pStatus === 'unavailable'
                            ? 'ענן בלבד'
                            : 'לא הופעל'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">נתיב רשת</span>
                    <span className="text-slate-700">{ICE_LABEL[iceState] || iceState}</span>
                  </div>
                  {latencyMs !== null && p2pStatus === 'connected' && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">זמן תגובה מקומי</span>
                      <span className="font-mono tabular-nums text-slate-900" dir="ltr">
                        {latencyMs} ms
                      </span>
                    </div>
                  )}
                </div>

                {room.status === 'active' && members.length >= 2 && (
                  <div className="flex items-center gap-2 pt-1">
                    {p2pStatus === 'connected' ? (
                      <>
                        <button
                          type="button"
                          onClick={onPingLan}
                          className="flex-1 py-2 px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
                        >
                          בדוק תגובה
                        </button>
                        <button
                          type="button"
                          onClick={onDisconnectLan}
                          className="py-2 px-3 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
                        >
                          נתק P2P
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={onConnectLan}
                        disabled={p2pStatus === 'connecting'}
                        className="w-full py-2 px-3 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg cursor-pointer"
                      >
                        {p2pStatus === 'connecting' ? 'יוצר חיבור ישיר...' : 'הפעל חיבור ישיר ברשת מקומית'}
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* End-to-End Encryption & Privacy */}
            <section className="space-y-2.5 text-xs text-slate-500 leading-relaxed">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  הצפנה מקצה לקצה
                </div>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {e2eeStatus === 'ready'
                    ? 'AES-256-GCM פעיל'
                    : e2eeStatus === 'waiting_peer'
                      ? 'ממתין לשותף'
                      : e2eeStatus === 'error'
                        ? 'שגיאת מפתח'
                        : 'כבוי'}
                </span>
              </div>

              {e2eeFingerprint && (
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">קוד אימות משותף</span>
                  <span dir="ltr" className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                    {e2eeFingerprint}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-slate-800 font-semibold pt-1">
                <ShieldCheck className="w-4 h-4 text-slate-500" />
                פרטיות ובטיחות
              </div>
              <p>
                כל הודעה מוצפנת בדפדפן במפתח זמני שנוצר לשיחה זו בלבד (ECDH P-256 + AES-256-GCM) ונשמרת מוצפנת בלבד עד למחיקתה בסגירת החדר.
              </p>
            </section>
          </div>
        )}
      </div>

      {/* Footer: End Meeting for All (host/teacher) */}
      {canManageHost && (
        <div className="p-4 border-t border-slate-200 shrink-0 space-y-2">
          {confirmClose ? (
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-rose-800 leading-relaxed">
                סגירה תמחק לצמיתות את כל ההודעות בחדר זה. להמשיך?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClose(false);
                    onCloseAndWipeRoom();
                  }}
                  className="min-h-[38px] py-2 px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl cursor-pointer"
                >
                  אשר ומחק
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="min-h-[38px] py-2 px-3 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
                >
                  ביטול
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClose(true)}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-xl transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              סיים שיחה ומחק תוכן לכולם
            </button>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
