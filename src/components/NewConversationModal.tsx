import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Loader2, Mail, Monitor, X } from 'lucide-react';
import {
  createLanPairingRoom,
  createOrOpenDirectRoom,
  findPeerByOrgEmail,
  isStaffRole,
  joinLanPairingRoom,
} from '../lib/workspaceService';
import { formatOrgAddress, sanitizeStationCode } from '../lib/validation';
import type { EmailDirectoryEntry, UserProfile } from '../types';
import { UserRoleBadge } from './WorkspaceHeaderMenus';

interface NewConversationModalProps {
  open: boolean;
  initialTab?: 'email' | 'code';
  initialCode?: string;
  me: UserProfile;
  onClose: () => void;
  onRoomOpened: (roomId: string) => void;
}

export function NewConversationModal({
  open,
  initialTab = 'code',
  initialCode = '',
  me,
  onClose,
  onRoomOpened,
}: NewConversationModalProps) {
  const canCreateRoom = isStaffRole(me.role);
  const displayNickname = me.displayName?.trim() || me.orgHandle;
  const [tab, setTab] = useState<'email' | 'code'>(canCreateRoom ? initialTab : 'code');
  const [emailInput, setEmailInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [foundPeer, setFoundPeer] = useState<EmailDirectoryEntry | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [roomTitleInput, setRoomTitleInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [generatedCode, setGeneratedCode] = useState<{ roomId: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(canCreateRoom ? initialTab : 'code');
      if (initialCode) {
        setJoinCode(sanitizeStationCode(initialCode));
      }
    }
  }, [open, initialTab, initialCode, canCreateRoom]);

  if (!open) return null;

  const handleClose = () => {
    setSearchError(null);
    setCodeError(null);
    setFoundPeer(null);
    setCopied(false);
    onClose();
  };

  const handleSearchEmail = async (e: FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setFoundPeer(null);
    const trimmed = emailInput.trim();
    if (!trimmed) {
      setSearchError('יש להזין כתובת Gmail ארגונית.');
      return;
    }

    setSearching(true);
    try {
      const peer = await findPeerByOrgEmail(trimmed, me.domain);
      if (!peer) {
        setSearchError(
          'לא נמצא משתמש רשום באותו דומיין עם כתובת זו. בקשו ממנו להתחבר תחילה, או התחברו עם קוד חדר.',
        );
        return;
      }
      if (peer.uid === me.uid) {
        setSearchError('זוהי הכתובת שלך. הזינו כתובת של חבר או מחשב אחר.');
        return;
      }
      setFoundPeer(peer);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'שגיאה בחיפוש המשתמש.');
    } finally {
      setSearching(false);
    }
  };

  const handleStartDirectChat = async () => {
    if (!foundPeer) return;
    setSearching(true);
    setSearchError(null);
    try {
      const roomId = await createOrOpenDirectRoom(me, foundPeer);
      setEmailInput('');
      setFoundPeer(null);
      onRoomOpened(roomId);
      handleClose();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'לא ניתן היה לפתוח את השיחה.');
    } finally {
      setSearching(false);
    }
  };

  const handleCreateStationCode = async () => {
    setCodeBusy(true);
    setCodeError(null);
    try {
      const result = await createLanPairingRoom(me, roomTitleInput.trim() || undefined);
      setGeneratedCode(result);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'שגיאה ביצירת קוד חדר.');
    } finally {
      setCodeBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setCodeBusy(true);
    try {
      const roomId = await joinLanPairingRoom(me, joinCode);
      setJoinCode('');
      onRoomOpened(roomId);
      handleClose();
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'קוד החדר אינו תקין או שפג תוקפו.');
    } finally {
      setCodeBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-conv-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h2 id="new-conv-title" className="text-base font-bold text-slate-900">
              {canCreateRoom ? 'פתיחת חדר או חיבור לתלמיד' : 'הצטרפות לחדר עם קוד'}
            </h2>
            <UserRoleBadge role={me.role} fullLabel />
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="סגור חלון"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-5 space-y-3">
          {!canCreateRoom ? (
            <div className="space-y-2.5">
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                רק מורה או מנהל יכולים לפתוח חדר שיחה חדש. כאן ניתן להצטרף לחדר קיים עם קוד מהמורה.
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                <span className="font-bold text-slate-800 truncate">{displayNickname}</span>
                <UserRoleBadge role={me.role} fullLabel />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setTab('code');
                  setSearchError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'code'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-4 h-4" />
                קוד חדר
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('email');
                  setCodeError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'email'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Mail className="w-4 h-4" />
                כתובת Gmail
              </button>
            </div>
          )}
        </div>

        <div className="p-6">
          {tab === 'code' ? (
            <div className="space-y-6">
              <form onSubmit={handleJoinByCode} className="space-y-2.5">
                <label className="block">
                  <span className="text-sm font-semibold text-slate-900 block mb-1">
                    הצטרפות עם קוד קיים
                  </span>
                  <div className="flex items-center gap-2 mt-2">
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(sanitizeStationCode(e.target.value))}
                      placeholder="ABC234"
                      className="flex-1 px-4 py-2.5 text-center tracking-[0.25em] text-base font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500 tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={codeBusy || joinCode.length !== 6}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      הצטרף
                    </button>
                  </div>
                </label>
              </form>

              {canCreateRoom && (
                <div className="border-t border-slate-100 pt-5 space-y-3">
                  <div className="text-sm font-semibold text-slate-900">או צרו חדר חדש לשיתוף</div>
                  {generatedCode ? (
                    <div className="bg-[#F0F7FC] border border-[#CFE3F3] rounded-xl p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-medium text-[#2571AD] mb-1">
                            קוד החדר למחשב השני:
                          </div>
                          <div
                            dir="ltr"
                            className="text-2xl font-mono font-bold tracking-[0.25em] text-slate-900 tabular-nums"
                          >
                            {generatedCode.code}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyCode}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {copied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copied ? 'הועתק' : 'העתק'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onRoomOpened(generatedCode.roomId);
                              handleClose();
                            }}
                            className="px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            כנס לחדר
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        maxLength={40}
                        value={roomTitleInput}
                        onChange={(e) => setRoomTitleInput(e.target.value)}
                        placeholder="שם החדר (רשות), למשל: כיתה א׳ 1"
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={handleCreateStationCode}
                        disabled={codeBusy}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                      >
                        {codeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        הפק קוד חדר חדש
                      </button>
                    </div>
                  )}
                </div>
              )}

              {codeError && (
                <p role="alert" className="text-xs font-medium text-rose-700 leading-relaxed">
                  {codeError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                הזינו את כתובת ה-Gmail הארגונית המדויקת. החיפוש מוצפן ואינו חושף רשימות תלמידים.
              </p>

              <form onSubmit={handleSearchEmail} className="space-y-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700 block mb-1.5">
                    כתובת Gmail ארגונית
                  </span>
                  <input
                    type="email"
                    dir="ltr"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={`name@${me.domain}`}
                    autoFocus
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                  />
                </label>

                <button
                  type="submit"
                  disabled={searching}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  אתר משתמש
                </button>
              </form>

              {searchError && (
                <p role="alert" className="text-xs font-medium text-rose-700 leading-relaxed">
                  {searchError}
                </p>
              )}

              {foundPeer && (
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {foundPeer.displayName}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono" dir="ltr">
                        {formatOrgAddress(foundPeer.orgHandle, foundPeer.domain)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{foundPeer.stationLabel || 'עמדת עבודה'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartDirectChat}
                    disabled={searching}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    פתח שיחה
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
