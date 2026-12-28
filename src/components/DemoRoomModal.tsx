import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Hand,
  Link2,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { RoomDrawerTab } from './MeetingControlBar';
import { DEFAULT_BLOCKED_WORDS } from '../lib/moderation';
import type {
  DemoIncident,
  DemoParticipant,
  DemoRole,
} from '../lib/demoRoomEngine';

interface DemoRoomModalProps {
  open: boolean;
  initialTab: RoomDrawerTab;
  roomCode: string;
  myId: string;
  myRole: DemoRole;
  participants: DemoParticipant[];
  incidents: DemoIncident[];
  chatPaused: boolean;
  simPartnerEnabled: boolean;
  otherTabUrl: string;
  onClose: () => void;
  onTabChange: (tab: RoomDrawerTab) => void;
  onCopyCode: () => void;
  onCopyInviteLink: () => void;
  onToggleChatPaused: () => void;
  onToggleSimPartner: () => void;
  onSwitchRole: (role: DemoRole) => void;
  onLowerHand: (participantId: string) => void;
  onLowerAllHands: () => void;
  onClearIncidents: () => void;
  onResetRoom: () => void;
}

export function DemoRoomModal({
  open,
  initialTab,
  roomCode,
  myId,
  myRole,
  participants,
  incidents,
  chatPaused,
  simPartnerEnabled,
  otherTabUrl,
  onClose,
  onTabChange,
  onCopyCode,
  onCopyInviteLink,
  onToggleChatPaused,
  onToggleSimPartner,
  onSwitchRole,
  onLowerHand,
  onLowerAllHands,
  onClearIncidents,
  onResetRoom,
}: DemoRoomModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isTeacher = myRole === 'teacher';
  const raisedCount = participants.filter((p) => p.handRaised).length;

  const tabs: Array<{ id: RoomDrawerTab; label: string; badge?: number }> = [
    { id: 'participants', label: 'משתתפים', badge: participants.length },
    { id: 'host', label: 'בקרה ומארח', badge: incidents.length > 0 ? incidents.length : undefined },
    { id: 'details', label: 'פרטי חדר' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-room-modal-title"
    >
      <div
        dir="rtl"
        className="w-full max-w-lg max-h-[86vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="demo-room-modal-title" className="text-base font-bold text-slate-900 truncate">
              ניהול חדר הדגמה מקומי
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
              <span>קוד חדר:</span>
              <span dir="ltr" className="font-mono font-bold text-slate-800 tracking-widest">
                {roomCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>ללא חיבור לענן</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-2 border-b border-slate-100 flex items-center gap-1 bg-slate-50/60 shrink-0">
          {tabs.map((tab) => {
            const active = initialTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'border-blue-600 text-blue-700 bg-white rounded-t-xl'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                      tab.id === 'host' && incidents.length > 0
                        ? 'bg-amber-100 text-amber-800'
                        : active
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto workspace-scroll space-y-4 flex-1">
          {initialTab === 'participants' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>מחוברים כרגע ({participants.length})</span>
                </div>
                {isTeacher && raisedCount > 0 && (
                  <button
                    type="button"
                    onClick={onLowerAllHands}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-semibold cursor-pointer"
                  >
                    הורד את כל הידיים ({raisedCount})
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {participants.map((p) => {
                  const isMe = p.id === myId;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                            p.isSimulated
                              ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#2B8255]'
                              : p.role === 'teacher'
                                ? 'bg-[#F0F7FC] border-[#CFE3F3] text-[#2571AD]'
                                : 'bg-[#FEFAEB] border-[#F0E1AE] text-[#A07A12]'
                          }`}
                          aria-hidden="true"
                        >
                          {p.isSimulated ? (
                            <Bot className="w-4 h-4" />
                          ) : p.role === 'teacher' ? (
                            <Shield className="w-4 h-4" />
                          ) : (
                            <Users className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{p.displayName}</span>
                            {isMe && (
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-md">
                                אני
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.isSimulated
                              ? 'תשובה אוטומטית מקומית ללשונית יחידה'
                              : p.role === 'teacher'
                                ? 'מנחה / מורה'
                                : 'תלמיד'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.handRaised && (
                          <button
                            type="button"
                            disabled={!isTeacher && !isMe}
                            onClick={() => onLowerHand(p.id)}
                            title={isTeacher || isMe ? 'לחץ להורדת היד' : 'יד מורמת'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-semibold cursor-pointer disabled:cursor-default"
                          >
                            <Hand className="w-3.5 h-3.5" />
                            <span>יד מורמת</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] p-3.5 space-y-2.5">
                <p className="text-xs text-[#18442D] leading-relaxed">
                  להדגמה חיה של שני משתתפים זה לצד זה באותו מחשב, פתחו לשונית נוספת המצטרפת אוטומטית לאותו קוד חדר (<span dir="ltr" className="font-mono font-bold">{roomCode}</span>).
                </p>
                <a
                  href={otherTabUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2B8255] hover:bg-[#236b46] text-white text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    פתח לשונית שנייה בתפקיד {myRole === 'student' ? 'מורה' : 'תלמיד'}
                  </span>
                </a>
              </div>
            </>
          )}

          {initialTab === 'host' && (
            <>
              {/* Role & Mode controls */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">החלפת תצוגת תפקיד</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSwitchRole('student')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      myRole === 'student'
                        ? 'bg-[#FEFAEB] border-[#E0C778] text-[#55420E]'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    תלמיד (עם ניקוד)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSwitchRole('teacher')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      myRole === 'teacher'
                        ? 'bg-[#F0F7FC] border-[#99C2E6] text-[#173D5C]'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    מורה / מארח (ניהול חדר)
                  </button>
                </div>
              </div>

              {/* Pause & Simulated partner */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onToggleChatPaused}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    chatPaused
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {chatPaused ? (
                      <PlayCircle className="w-4 h-4 text-amber-700" />
                    ) : (
                      <PauseCircle className="w-4 h-4 text-slate-600" />
                    )}
                    {chatPaused ? 'חדש כתיבת תלמיד' : 'הקפא כתיבת תלמיד (הדגמת ניהול שיעור)'}
                  </span>
                  <span className="text-[11px] opacity-80">{chatPaused ? 'מוקפא' : 'פעיל'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSimPartner}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    simPartnerEnabled
                      ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bot className="w-4 h-4 text-[#2B8255]" />
                    <span>בן־שיח מדומה אוטומטי (ללשונית יחידה)</span>
                  </span>
                  <span className="text-[11px]">{simPartnerEnabled ? 'מופעל' : 'כבוי'}</span>
                </button>
              </div>

              {/* Local Moderation & Safety Incidents */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2B8255]" />
                    <span>בקרת בטיחות והצפה מקומית</span>
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {DEFAULT_BLOCKED_WORDS.length} מילות סינון פעילות
                  </span>
                </div>

                {incidents.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3 leading-relaxed">
                    לא נרשמו חריגות בהדגמה זו. מנוע הבקרה בודק מילים פוגעניות, הצפת תווים וקצב שליחה מהיר — הכל נשאר מקומי בדפדפן ואינו נשלח לענן.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-amber-800">
                        {incidents.length} התראות הדגמה מקומיות
                      </span>
                      <button
                        type="button"
                        onClick={onClearIncidents}
                        className="text-[11px] font-semibold text-slate-600 hover:text-rose-700 cursor-pointer"
                      >
                        נקה יומן
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto workspace-scroll">
                      {incidents.map((inc) => (
                        <div
                          key={inc.id}
                          className="rounded-xl bg-amber-50/80 border border-amber-200 p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-amber-900 font-semibold">
                            <span className="inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {inc.kind === 'moderation'
                                ? 'סינון תוכן'
                                : inc.kind === 'spam'
                                  ? 'חסימת הצפת תווים'
                                  : 'בקרת קצב שליחה'}
                            </span>
                            <span className="text-[10px] font-normal tabular-nums">
                              {inc.timeLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-900/90">{inc.reason}</p>
                          {inc.excerpt && (
                            <p className="text-[11px] text-slate-600 truncate">
                              טקסט שנבדק: &quot;{inc.excerpt}&quot;
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Reset Room */}
              <div className="pt-3 border-t border-slate-100">
                {confirmReset ? (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-rose-800">
                      איפוס ינקה את כל ההודעות והתראות הבקרה של חדר ההדגמה המקומי ({roomCode}). להמשיך?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReset(false);
                          onResetRoom();
                        }}
                        className="py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        אפס חדר
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        ביטול
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    איפוס חדר הדגמה והתראות
                  </button>
                )}
              </div>
            </>
          )}

          {initialTab === 'details' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-700">קוד חדר הדגמה</div>
                <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <span
                    dir="ltr"
                    className="font-mono text-lg font-bold tracking-[0.2em] text-slate-900 tabular-nums"
                  >
                    {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onCopyCode();
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1600);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-[#2B8255]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCode ? 'הועתק' : 'העתק קוד'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onCopyInviteLink();
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 1600);
                  }}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copiedLink ? 'קישור ההדגמה הועתק' : 'העתק קישור ישיר להדגמה'}
                </button>
              </div>

              <div className="rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] p-4 space-y-1.5 text-xs text-[#173D5C] leading-relaxed">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2571AD]" />
                  <span>פרטיות מלאה · ללא ענן</span>
                </div>
                <p>
                  מצב זה מריץ את המנוע המלא של חברימ.ות (מאמן תקשורת חליפית) — מילון, השלמת מילים, הקלטות אולפן, בקרת בטיחות וניהול שיחה — באופן מקומי לחלוטין בדפדפן שלך באמצעות BroadcastChannel ו-localStorage.
                </p>
                <p>
                  לא נשלחת אף הודעה לשרתים חיצוניים, ולא נדרשת התחברות או חשבון ענן.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
