import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Hand,
  HelpCircle,
  Link2,
  LogOut,
  Mic,
  PauseCircle,
  PhoneOff,
  PlayCircle,
  Radio,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useHebrewSpeech } from '../hooks/useHebrewSpeech';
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

function formatShortAudioDeviceName(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return 'התקן חיצוני';
  // Highlight common virtual cable names concisely when available
  if (/cable input/i.test(trimmed)) return 'CABLE Input';
  if (/blackhole/i.test(trimmed)) {
    const match = trimmed.match(/blackhole[^()]*?/i);
    return match ? match[0].trim() : 'BlackHole';
  }
  return trimmed.length > 22 ? `${trimmed.slice(0, 20)}…` : trimmed;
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
  const [audioRouteOpen, setAudioRouteOpen] = useState(false);
  const [audioHelpOpen, setAudioHelpOpen] = useState(false);
  const [advancedTtsOpen, setAdvancedTtsOpen] = useState(false);
  const [testPlayedNotice, setTestPlayedNotice] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);

  const {
    audioOutputDevices,
    selectedAudioOutputId,
    selectedAudioOutputLabel,
    isVirtualOutputActive,
    localMonitorEnabled,
    sinkIdSupported,
    hasHiddenAudioLabels,
    audioOutputLoading,
    audioOutputError,
    virtualOutputNotice,
    externalTtsEndpoint,
    setAudioOutputId,
    setLocalMonitorEnabled,
    setExternalTtsEndpoint,
    refreshAudioOutputDevices,
    requestAudioOutputPermission,
    testAudioOutput,
    clearAudioOutputError,
    clearVirtualOutputNotice,
  } = useHebrewSpeech();

  const isClosed = room.status === 'closed' || room.status === 'archived';
  const isActive = room.status === 'active';
  const hasCode = Boolean(room.stationCode && !isClosed);

  const activeDeviceDisplay = isVirtualOutputActive
    ? formatShortAudioDeviceName(selectedAudioOutputLabel)
    : 'ברירת מחדל';
  const statusLabel = isVirtualOutputActive
    ? `משדר ל-${activeDeviceDisplay}`
    : 'ברירת מחדל';

  useEffect(() => {
    if (!inviteOpen && !leaveOpen && !audioRouteOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setInviteOpen(false);
        setLeaveOpen(false);
        setAudioRouteOpen(false);
        setConfirmEnd(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInviteOpen(false);
        setLeaveOpen(false);
        setAudioRouteOpen(false);
        setConfirmEnd(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [inviteOpen, leaveOpen, audioRouteOpen]);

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

  const handleTestAudio = () => {
    testAudioOutput();
    setTestPlayedNotice(true);
    window.setTimeout(() => setTestPlayedNotice(false), 2400);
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

        {/* Virtual Microphone / Audio Output Routing for Google Meet */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setInviteOpen(false);
              setLeaveOpen(false);
              setConfirmEnd(false);
              setAudioRouteOpen((prev) => {
                const next = !prev;
                if (next) {
                  void refreshAudioOutputDevices();
                }
                return next;
              });
            }}
            aria-expanded={audioRouteOpen}
            aria-label={`ניתוב למיקרופון (Meet) — ${statusLabel}`}
            title={`ניתוב למיקרופון (Meet): ${statusLabel}`}
            className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              audioRouteOpen
                ? 'bg-blue-600 text-white'
                : isVirtualOutputActive
                  ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
          >
            {isVirtualOutputActive ? (
              <Radio className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            ) : (
              <Mic className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isVirtualOutputActive
                ? statusLabel
                : isStudent
                  ? 'מִיקְרוֹפוֹן (Meet)'
                  : 'ניתוב למיקרופון (Meet)'}
            </span>
          </button>

          {audioRouteOpen && (
            <div
              dir="rtl"
              role="dialog"
              aria-label="הגדרות ניתוב למיקרופון וירטואלי"
              className="absolute bottom-[calc(100%+10px)] right-0 w-[min(23rem,calc(100vw-1.5rem))] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-3.5 space-y-3 z-40 max-h-[75vh] overflow-y-auto workspace-scroll"
            >
              {/* Popover Header + (?) Help + Close */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isVirtualOutputActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {isVirtualOutputActive ? (
                      <Radio className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      ניתוב למיקרופון (Meet)
                    </div>
                    <div className="text-[11px] font-semibold flex items-center gap-1 text-slate-600 truncate">
                      <span
                        className={
                          isVirtualOutputActive ? 'text-emerald-700' : 'text-slate-600'
                        }
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAudioHelpOpen((v) => !v)}
                    aria-expanded={audioHelpOpen}
                    aria-label="עזרה והוראות חיבור למיקרופון וירטואלי"
                    title="איך מחברים ל-Google Meet?"
                    className={`w-7 h-7 rounded-lg inline-flex items-center justify-center text-xs font-bold transition-colors cursor-pointer ${
                      audioHelpOpen
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioRouteOpen(false)}
                    aria-label="סגור תפריט מיקרופון"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 3-Step Virtual Cable Setup Guide */}
              {audioHelpOpen && (
                <div className="bg-blue-50/90 border border-blue-200 rounded-xl p-3 space-y-1.5 text-[11px] text-slate-800 leading-relaxed">
                  <div className="font-bold text-blue-950">
                    חיבור בשלושה שלבים לשיחת Google Meet:
                  </div>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>
                      התקינו דרייבר כבל וירטואלי חינמי במחשב (<strong>VB-Cable</strong> ב-Windows או{' '}
                      <strong>BlackHole</strong> ב-Mac).
                    </li>
                    <li>
                      בחרו כאן למטה את התקן היציאה <strong>CABLE Input</strong> /{' '}
                      <strong>BlackHole</strong>.
                    </li>
                    <li>
                      בהגדרות השמע של Google Meet בחרו ב-<strong>CABLE Output</strong> /{' '}
                      <strong>BlackHole</strong> בתור המיקרופון.
                    </li>
                  </ol>
                </div>
              )}

              {/* Unsupported setSinkId Browser Notice */}
              {!sinkIdSupported && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] font-medium text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    דפדפן זה אינו תומך בניתוב יציאת שמע (<code>setSinkId</code>). מומלץ לפתוח ב-Chrome
                    או Edge במחשב כדי לשדר לכבל וירטואלי.
                  </span>
                </div>
              )}

              {/* Permission Unlock Banner for Hidden Device Labels */}
              {hasHiddenAudioLabels && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
                  <p className="text-[11px] text-slate-700 leading-snug">
                    הדפדפן מסתיר את שמות התקני השמע עד לאישור גישה חד-פעמי (אנחנו סוגרים את ההאזנה
                    מיד).
                  </p>
                  <button
                    type="button"
                    disabled={audioOutputLoading}
                    onClick={() => void requestAudioOutputPermission()}
                    className="w-full min-h-[34px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{audioOutputLoading ? 'טוען התקנים...' : 'הצג שמות התקנים מלאים'}</span>
                  </button>
                </div>
              )}

              {/* Error Banner */}
              {audioOutputError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] font-semibold text-rose-900 flex items-start justify-between gap-2"
                >
                  <span>{audioOutputError}</span>
                  <button
                    type="button"
                    onClick={clearAudioOutputError}
                    aria-label="סגור שגיאת שמע"
                    className="text-rose-600 hover:text-rose-800 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Output Devices List + Refresh */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    בחירת התקן פלט לשידור
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshAudioOutputDevices()}
                    disabled={audioOutputLoading}
                    aria-label="רענן רשימת התקני שמע"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${audioOutputLoading ? 'animate-spin' : ''}`}
                    />
                    <span>רענן רשימה</span>
                  </button>
                </div>

                <div className="space-y-1 max-h-40 overflow-y-auto workspace-scroll pr-0.5">
                  <button
                    type="button"
                    onClick={() => void setAudioOutputId('')}
                    className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border text-right text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      !isVirtualOutputActive
                        ? 'bg-blue-50 border-blue-500 text-blue-950 font-bold'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800 font-medium'
                    }`}
                  >
                    <span className="truncate">ברירת מחדל (רמקולים רגילים)</span>
                    {!isVirtualOutputActive && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </button>

                  {audioOutputDevices.map((device) => {
                    const selected = selectedAudioOutputId === device.deviceId;
                    return (
                      <button
                        key={device.deviceId}
                        type="button"
                        disabled={!sinkIdSupported}
                        onClick={() => void setAudioOutputId(device.deviceId, device.label)}
                        className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border text-right text-xs flex items-center justify-between gap-2 transition-colors ${
                          !sinkIdSupported
                            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                            : selected
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold cursor-pointer'
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800 font-medium cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{device.label}</div>
                          {device.isLikelyVirtual && (
                            <div className="text-[10px] font-semibold text-emerald-700">
                              זוהה ככבל שמע וירטואלי
                            </div>
                          )}
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                      </button>
                    );
                  })}

                  {audioOutputDevices.length === 0 && !audioOutputLoading && (
                    <p className="text-[11px] text-slate-500 px-1 py-1">
                      לא נמצאו התקני יציאה נוספים. לחצו על &quot;הצג שמות התקנים&quot; או &quot;רענן
                      רשימה&quot;.
                    </p>
                  )}
                </div>
              </div>

              {/* Dual Playback (Local Monitor) Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={localMonitorEnabled}
                onClick={() => setLocalMonitorEnabled(!localMonitorEnabled)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-right transition-colors cursor-pointer ${
                  localMonitorEnabled
                    ? 'bg-blue-50/70 border-blue-200'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">מוניטור עצמי</div>
                  <div className="text-[10px] text-slate-600 leading-snug">
                    שמע את ההקראה גם אצלי במקביל לשידור ל-Meet
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    localMonitorEnabled
                      ? 'bg-blue-600 justify-start'
                      : 'bg-slate-300 justify-end'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                </span>
              </button>

              {/* Test Microphone Audio Button */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleTestAudio}
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>בדיקת שמע למיקרופון</span>
                </button>
                {testPlayedNotice && (
                  <p className="text-[11px] font-semibold text-emerald-700 text-center">
                    {isVirtualOutputActive
                      ? `נוגנה מילת בדיקה ("שלום") אל ${activeDeviceDisplay}${
                          localMonitorEnabled ? ' + מוניטור עצמי' : ''
                        }`
                      : 'נוגנה מילת בדיקה ("שלום") ברמקול ברירת המחדל'}
                  </p>
                )}
              </div>

              {/* SpeechSynthesis / Dictionary Transparency Note + Optional External TTS URL */}
              <div className="pt-2 border-t border-slate-100 space-y-2 text-[11px] text-slate-600 leading-relaxed">
                <p>
                  בעת שידור למיקרופון וירטואלי המערכת מתעדפת אוטומטית את הקלטות המילון (
                  <code>public/audio/he</code>). טקסט חופשי שאינו במילון מושמע בהקראת המערכת (TTS)
                  ואינה מנותבת על ידי הדפדפן ל-<code>setSinkId</code>.
                </p>

                {virtualOutputNotice && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 text-amber-950 flex items-start justify-between gap-2">
                    <span>{virtualOutputNotice}</span>
                    <button
                      type="button"
                      onClick={clearVirtualOutputNotice}
                      aria-label="סגור התראת TTS"
                      className="text-amber-700 shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => setAdvancedTtsOpen((v) => !v)}
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    {advancedTtsOpen
                      ? 'הסתר הגדרת שרת TTS חיצוני'
                      : 'מתקדם: חיבור Endpoint שמע (MP3/WAV) לטקסט חופשי'}
                  </button>
                  {advancedTtsOpen && (
                    <div className="mt-1.5 space-y-1">
                      <input
                        type="url"
                        dir="ltr"
                        value={externalTtsEndpoint}
                        onChange={(e) => setExternalTtsEndpoint(e.target.value)}
                        placeholder="https://your-tts-endpoint.example/speak"
                        aria-label="כתובת Endpoint שמע לטקסט חופשי"
                        className="w-full px-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
                      />
                      <p className="text-[10px] text-slate-500">
                        שרת המחזיר אודיו MP3/WAV לבקשת POST ינותב גם הוא דרך <code>setSinkId</code>.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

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
            setAudioRouteOpen(false);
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
                setAudioRouteOpen(false);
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
                setAudioRouteOpen(false);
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
                setAudioRouteOpen(false);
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

