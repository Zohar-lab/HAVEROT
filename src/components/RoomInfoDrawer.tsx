import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Lock,
  Monitor,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { E2EEStatus } from '../hooks/useRoomEncryption';
import { formatOrgAddress } from '../lib/validation';
import { P2P_ENABLED } from '../hooks/useLanPeer';
import type { P2PStatus, RoomDoc, RoomMemberDoc } from '../types';

interface RoomInfoDrawerProps {
  open: boolean;
  room: RoomDoc;
  members: RoomMemberDoc[];
  myUid: string;
  isStaff: boolean;
  e2eeStatus: E2EEStatus;
  e2eeFingerprint: string | null;
  p2pStatus: P2PStatus;
  iceState: string;
  latencyMs: number | null;
  onClose: () => void;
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
  pending_approval: 'ממתינה לאישור מורה',
  waiting: 'ממתינה לחבר השני',
  active: 'פעילה',
  closed: 'סגורה (התוכן נמחק)',
  archived: 'סגורה',
};

export function RoomInfoDrawer({
  open,
  room,
  members,
  myUid,
  isStaff,
  e2eeStatus,
  e2eeFingerprint,
  p2pStatus,
  iceState,
  latencyMs,
  onClose,
  onConnectLan,
  onDisconnectLan,
  onPingLan,
  onApproveRoom,
  onCloseAndWipeRoom,
}: RoomInfoDrawerProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  if (!open) return null;

  const isCreator = room.createdBy === myUid;
  const isClosed = room.status === 'closed' || room.status === 'archived';
  const canClose = (isCreator || isStaff) && !isClosed;
  const canApprove = isStaff && room.status === 'pending_approval';

  const handleCopyCode = async () => {
    if (!room.stationCode) return;
    try {
      await navigator.clipboard.writeText(room.stationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <aside className="w-full lg:w-[300px] shrink-0 border-r border-slate-200 bg-white flex flex-col h-full overflow-y-auto workspace-scroll">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold text-slate-900">פרטי חיבור ומשתתפים</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="סגור פרטים"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 space-y-6 flex-1">
        {/* Status */}
        <section className="pb-5 border-b border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-500">מצב שיחה</span>
            <span
              className={`px-2 py-0.5 rounded-md font-semibold ${
                room.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : room.status === 'pending_approval'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : room.status === 'waiting'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              {ROOM_STATUS_LABEL[room.status] || room.status}
            </span>
          </div>
          {canApprove && (
            <button
              type="button"
              onClick={onApproveRoom}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              אשר פתיחת שיחה
            </button>
          )}
        </section>

        {/* Pairing Code section */}
        {room.type === 'lan_pair' && room.stationCode && !isClosed && (
          <section className="pb-5 border-b border-slate-100">
            <div className="text-xs font-medium text-slate-500 mb-2">
              קוד צימוד לעמדה
            </div>
            <div className="flex items-center justify-between gap-2 bg-slate-50 px-3.5 py-3 rounded-lg">
              <span
                dir="ltr"
                className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900 tabular-nums"
              >
                {room.stationCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-md transition-colors cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedCode ? 'הועתק' : 'העתק'}
              </button>
            </div>
            {room.status === 'pending_approval' && (
              <p className="text-xs text-amber-800 mt-2 leading-relaxed">
                החדר ייפתח להצטרפות רק לאחר אישור מורה.
              </p>
            )}
            {room.status === 'waiting' && (
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                ממתין שהמחשב השני יזין קוד זה בחלון &quot;חיבור לחדר&quot;.
              </p>
            )}
          </section>
        )}

        {/* Direct WebRTC LAN Status (hidden while P2P_ENABLED is false) */}
        {P2P_ENABLED && (
          <section className="pb-5 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">ערוץ רשת מקומית (P2P)</span>
              {p2pStatus === 'connected' ? (
                <Wifi className="w-4 h-4 text-emerald-700" />
              ) : (
                <WifiOff className="w-4 h-4 text-slate-400" />
              )}
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">מצב ערוץ</span>
                <span
                  className={`font-medium ${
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
                        ? 'ענן ארגוני בלבד'
                        : 'לא הופעל'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">נתיב רשת</span>
                <span className="text-xs text-slate-700">
                  {ICE_LABEL[iceState] || iceState}
                </span>
              </div>
              {latencyMs !== null && p2pStatus === 'connected' && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">זמן תגובה מקומי</span>
                  <span className="text-xs font-mono tabular-nums text-slate-900" dir="ltr">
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
                      className="flex-1 py-2 px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      בדוק תגובה
                    </button>
                    <button
                      type="button"
                      onClick={onDisconnectLan}
                      className="py-2 px-3 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      נתק P2P
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectLan}
                    disabled={p2pStatus === 'connecting'}
                    className="w-full py-2 px-3 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {p2pStatus === 'connecting' ? 'יוצר חיבור ישיר...' : 'הפעל חיבור ישיר ברשת מקומית'}
                  </button>
                )}
              </div>
            )}

            <p className="text-xs text-slate-500 leading-relaxed">
              כאשר שני המחשבים באותה רשת מקומית, ניתן לפתוח ערוץ WebRTC ישיר. גם ללא חיבור ישיר,
              ההודעות מסתנכרנות מידית דרך Firebase של הארגון.
            </p>
          </section>
        )}

        {/* Participants */}
        <section className="pb-5 border-b border-slate-100 space-y-3">
          <div className="text-xs font-medium text-slate-500">
            משתתפים ({members.length}/2)
          </div>
          <div className="space-y-3">
            {members.map((member) => (
              <div key={member.uid} className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                  {member.displayName.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {member.displayName}
                    {member.uid === myUid ? ' (אתה)' : ''}
                  </div>
                  <div className="text-xs text-slate-500 font-mono truncate" dir="ltr">
                    {formatOrgAddress(member.orgHandle, member.domain)}
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <Monitor className="w-3 h-3 shrink-0" />
                    <span className="truncate">{member.stationLabel || 'עמדת עבודה'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* End-to-End Encryption & Privacy */}
        <section className="space-y-2.5 text-xs text-slate-500 leading-relaxed">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-slate-700 font-medium">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              הצפנה מקצה לקצה
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                e2eeStatus === 'ready'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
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
            <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">קוד אימות משותף</span>
              <span dir="ltr" className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                {e2eeFingerprint}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-slate-700 font-medium pt-1">
            <ShieldCheck className="w-4 h-4 text-slate-500" />
            פרטיות ובטיחות
          </div>
          <p>
            כל הודעה מוצפנת בדפדפן במפתח זמני שנוצר לשיחה זו בלבד (ECDH P-256 + AES-256-GCM) ונשמרת מוצפנת בלבד עד למחיקתה בסגירת החדר.
          </p>
        </section>
      </div>

      {canClose && (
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
                  className="py-2 px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer"
                >
                  אשר ומחק
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="py-2 px-3 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                >
                  ביטול
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClose(true)}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              סגור שיחה ומחק תוכן
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
