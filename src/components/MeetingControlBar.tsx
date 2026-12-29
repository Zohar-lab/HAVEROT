import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Hand,
  Link2,
  LogOut,
  PauseCircle,
  PhoneOff,
  PlayCircle,
  Shield,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RoomDoc } from '../types';

export type RoomDrawerTab = 'participants' | 'host' | 'details';

interface MeetingControlBarProps {
  room: RoomDoc;
  isStudent: boolean;
  canManageHost: boolean;
  canRaiseHand: boolean;
  speechEnabled: boolean;
  myHandRaised: boolean;
  raisedHandsCount: number;
  participantsCount: number;
  chatPaused: boolean;
  onToggleSpeech: () => void;
  onToggleHand: () => void;
  onOpenDrawerTab: (tab: RoomDrawerTab) => void;
  onCopyCode: () => void;
  onCopyInviteLink: () => void;
  onToggleChatPaused: () => void;
  onLeaveRoom: () => void;
  onEndAndWipeRoom: () => void;
  hideExitButton?: boolean;
  hideSpeechToggle?: boolean;
}

export function MeetingControlBar({
  room,
  isStudent,
  canManageHost,
  canRaiseHand,
  speechEnabled,
  myHandRaised,
  raisedHandsCount,
  participantsCount,
  chatPaused,
  onToggleSpeech,
  onToggleHand,
  onOpenDrawerTab,
  onCopyCode,
  onCopyInviteLink,
  onToggleChatPaused,
  onLeaveRoom,
  onEndAndWipeRoom,
  hideExitButton = false,
  hideSpeechToggle = false,
}: MeetingControlBarProps) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);

  const isClosed = room.status === 'closed' || room.status === 'archived';
  const isActive = room.status === 'active';
  const hasCode = Boolean(room.stationCode && !isClosed);

  useEffect(() => {
    if (!inviteOpen && !leaveOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setInviteOpen(false);
        setLeaveOpen(false);
        setConfirmEnd(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInviteOpen(false);
        setLeaveOpen(false);
        setConfirmEnd(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [inviteOpen, leaveOpen]);

  const handleCodeClick = () => {
    onCopyCode();
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleLinkClick = () => {
    onCopyInviteLink();
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1600);
  };

  const raiseHandTitle = !isActive
    ? 'הרמת יד זמינה כשהשיחה פעילה'
    : !canRaiseHand
      ? 'רק משתתפים בחדר יכולים להרים יד'
      : myHandRaised
        ? 'הורד יד'
        : 'הרם יד';

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="סרגל ניהול שיחה"
      className="relative px-2.5 sm:px-3 py-2.5 bg-slate-900 text-white border-t border-slate-800 flex flex-wrap items-center justify-between gap-1.5"
    >
      {/* Core Meeting Controls (wrap neatly inside lg:col-span-5 without clipping) */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {/* Speech Mute/Unmute (hidden when controlled from compact header) */}
        {!hideSpeechToggle && (
          <button
            type="button"
            onClick={onToggleSpeech}
            aria-pressed={!speechEnabled}
            aria-label={speechEnabled ? 'השתק הקראה קולית' : 'הפעל הקראה קולית'}
            title={speechEnabled ? 'השתק הקראה' : 'הפעל הקראה'}
            className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              speechEnabled
                ? 'bg-slate-800 hover:bg-slate-700 text-white'
                : 'bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            {speechEnabled ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {speechEnabled
                ? isStudent
                  ? 'קוֹל'
                  : 'קול'
                : isStudent
                  ? 'מוּשְׁתָּק'
                  : 'מושתק'}
            </span>
          </button>
        )}

        {/* Raise Hand — always visible in any open room */}
        {!isClosed && (
          <button
            type="button"
            onClick={onToggleHand}
            disabled={!canRaiseHand}
            aria-pressed={myHandRaised}
            aria-label={raiseHandTitle}
            title={raiseHandTitle}
            className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              myHandRaised
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                : canRaiseHand
                  ? 'bg-slate-800 hover:bg-slate-700 text-white cursor-pointer'
                  : 'bg-slate-800/60 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Hand className="w-3.5 h-3.5 shrink-0" />
            <span>
              {myHandRaised
                ? isStudent
                  ? 'הוֹרֵד יָד'
                  : 'הורד יד'
                : isStudent
                  ? 'הֲרָמַת יָד'
                  : 'הרם יד'}
            </span>
          </button>
        )}

        {/* Participants Panel Toggle */}
        <button
          type="button"
          onClick={() => {
            setInviteOpen(false);
            setLeaveOpen(false);
            onOpenDrawerTab('participants');
          }}
          aria-label={`משתתפים (${participantsCount})`}
          title="משתתפים"
          className="relative min-h-[38px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{isStudent ? 'מִשְׁתַּתְּפִים' : 'משתתפים'}</span>
          <span className="tabular-nums">{participantsCount}</span>
          {raisedHandsCount > 0 && (
            <span
              aria-label={`${raisedHandsCount} ידיים מורמות`}
              className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums"
            >
              {raisedHandsCount}
            </span>
          )}
        </button>

        {/* Invite / Meeting Code Popover */}
        {!isClosed && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLeaveOpen(false);
                setConfirmEnd(false);
                setInviteOpen((v) => !v);
              }}
              aria-expanded={inviteOpen}
              aria-label="פרטי הזמנה וקוד חדר"
              title="קוד והזמנה"
              className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                inviteOpen
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isStudent ? 'קִשּׁוּר' : 'הזמנה'}</span>
            </button>

            {inviteOpen && (
              <div
                role="dialog"
                aria-label="הזמנה לשיחה"
                className="absolute bottom-[calc(100%+10px)] right-0 w-64 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-3.5 space-y-2.5 z-30"
              >
                <div className="text-xs font-bold text-slate-900">
                  {isStudent ? 'הַזְמָנָה לַשִּׂיחָה' : 'פרטי הצטרפות לשיחה'}
                </div>
                {hasCode && (
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <span
                      dir="ltr"
                      className="font-mono text-base font-bold tracking-[0.2em] text-slate-900 tabular-nums"
                    >
                      {room.stationCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCodeClick}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedCode ? 'הועתק' : 'העתק'}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleLinkClick}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  {copiedLink ? 'הקישור הועתק' : 'העתק קישור הזמנה'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInviteOpen(false);
                    onOpenDrawerTab('details');
                  }}
                  className="w-full py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  הצג פרטי הצפנה ואבטחה
                </button>
              </div>
            )}
          </div>
        )}

        {/* Host Controls (Teacher / Room Creator) */}
        {canManageHost && !isClosed && (
          <>
            {isActive && (
              <button
                type="button"
                onClick={onToggleChatPaused}
                aria-pressed={chatPaused}
                aria-label={chatPaused ? 'חדש כתיבת תלמיד' : 'הקפא כתיבת תלמיד'}
                title={chatPaused ? 'חדש כתיבה' : 'הקפא כתיבה'}
                className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  chatPaused
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                {chatPaused ? (
                  <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{chatPaused ? 'חדש' : 'הקפא'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInviteOpen(false);
                setLeaveOpen(false);
                onOpenDrawerTab('host');
              }}
              aria-label="בקרת מארח"
              title="בקרת מארח"
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>מארח</span>
            </button>
          </>
        )}
      </div>

      {/* End / Leave Meeting Button (optional when moved to safe header corner CHG-003) */}
      {!hideExitButton && (
      <div className="relative shrink-0">
        {canManageHost && !isClosed ? (
          <>
            <button
              type="button"
              onClick={() => {
                setInviteOpen(false);
                setConfirmEnd(false);
                setLeaveOpen((v) => !v);
              }}
              aria-expanded={leaveOpen}
              aria-label="יציאה או סיום שיחה"
              title="יציאה / סיום שיחה"
              className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <PhoneOff className="w-3.5 h-3.5 shrink-0" />
              <span>{isStudent ? 'סִיּוּם' : 'סיום'}</span>
            </button>

            {leaveOpen && (
              <div
                role="dialog"
                aria-label="אפשרויות יציאה מהשיחה"
                className="absolute bottom-[calc(100%+10px)] left-0 w-64 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-3 space-y-2 z-30"
              >
                {confirmEnd ? (
                  <>
                    <p className="text-xs font-semibold text-rose-800 leading-relaxed px-1">
                      סיום לכולם ימחק לצמיתות את כל הודעות השיחה. להמשיך?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmEnd(false);
                          setLeaveOpen(false);
                          onEndAndWipeRoom();
                        }}
                        className="min-h-[38px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        אשר ומחק
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmEnd(false)}
                        className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        ביטול
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setLeaveOpen(false);
                        onLeaveRoom();
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      צא מהתצוגה (השיחה נשארת פתוחה)
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(true)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      סיים ומחק לכולם
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="צא מהשיחה"
            title="צא מהשיחה"
            className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>{isStudent ? 'יְצִיאָה' : 'יציאה'}</span>
          </button>
        )}
      </div>
      )}
    </div>
  );
}
