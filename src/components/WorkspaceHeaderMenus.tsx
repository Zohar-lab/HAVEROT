import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  FolderKanban,
  HeartHandshake,
  Link2,
  LogIn,
  LogOut,
  MessageSquare,
  MessageSquarePlus,
  Pencil,
  PenLine,
  Shield,
  User,
  UserPlus,
} from 'lucide-react';
import type { UserRole } from '../types';

export function getManagementStatusLabel(role: UserRole, useNiqqud = false): string {
  switch (role) {
    case 'super_admin':
      return 'מנהל';
    case 'editor':
    case 'domain_editor':
    case 'recommender':
      return 'עורך';
    case 'teacher':
      return 'מורה';
    default:
      return useNiqqud ? 'תַּלְמִיד' : 'תלמיד';
  }
}

export function getFullRoleTitle(role: UserRole, useNiqqud = false): string {
  switch (role) {
    case 'super_admin':
      return 'מנהל על';
    case 'editor':
      return 'עורך מאגר';
    case 'domain_editor':
      return 'עורך מנהל תחום';
    case 'recommender':
      return 'ממליץ תוכן';
    case 'teacher':
      return 'מורה מורשה';
    default:
      return useNiqqud ? 'תַּלְמִיד' : 'תלמיד';
  }
}

export function getRoleBadgeClasses(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'bg-slate-900 text-white border-slate-900';
    case 'teacher':
      return 'bg-[#173D5C] text-white border-[#173D5C]';
    case 'editor':
    case 'domain_editor':
    case 'recommender':
      return 'bg-[#F5F1FC] text-[#3B266B] border-[#DDD2F2]';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

interface UserRoleBadgeProps {
  role: UserRole;
  useNiqqud?: boolean;
  fullLabel?: boolean;
  className?: string;
}

export function UserRoleBadge({
  role,
  useNiqqud = false,
  fullLabel = false,
  className = '',
}: UserRoleBadgeProps) {
  const isStaffBadge = role === 'super_admin' || role === 'teacher';
  const label = fullLabel
    ? getFullRoleTitle(role, useNiqqud)
    : getManagementStatusLabel(role, useNiqqud);

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none whitespace-nowrap shrink-0 ${getRoleBadgeClasses(role)} ${className}`}
    >
      {isStaffBadge ? (
        <Shield className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      ) : (
        <User className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

interface ModeToggleSwitchProps {
  activeMode: 'chat' | 'practice';
  useNiqqud?: boolean;
  onSelectChat?: () => void;
  onSelectPractice?: () => void;
}

export function ModeToggleSwitch({
  activeMode,
  useNiqqud = false,
  onSelectChat,
  onSelectPractice,
}: ModeToggleSwitchProps) {
  const isChat = activeMode === 'chat';

  return (
    <div
      role="group"
      aria-label={useNiqqud ? 'מַעֲבָר בֵּין שִׂיחָה לְאִמּוּן' : 'מעבר בין שיחה לאימון'}
      className="inline-flex items-center p-0.5 sm:p-1 rounded-xl sm:rounded-2xl bg-slate-100 border border-slate-200/90 sm:border-2 shadow-xs shrink-0"
    >
      <button
        type="button"
        aria-pressed={isChat}
        onClick={() => {
          if (!isChat) onSelectChat?.();
        }}
        className={`inline-flex items-center gap-1 sm:gap-1.5 min-h-[32px] sm:min-h-[34px] px-2 sm:px-3.5 py-1 rounded-[10px] sm:rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
          isChat
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-slate-700 hover:text-slate-900 hover:bg-white/80'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
        <span>{useNiqqud ? 'שִׂיחָה' : 'שיחה'}</span>
      </button>

      <button
        type="button"
        aria-pressed={!isChat}
        onClick={() => {
          if (isChat) onSelectPractice?.();
        }}
        className={`inline-flex items-center gap-1 sm:gap-1.5 min-h-[32px] sm:min-h-[34px] px-2 sm:px-3.5 py-1 rounded-[10px] sm:rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
          !isChat
            ? 'bg-[#2B8255] text-white shadow-sm'
            : 'text-slate-700 hover:text-slate-900 hover:bg-white/80'
        }`}
      >
        <PenLine className="w-3.5 h-3.5 shrink-0" />
        <span>{useNiqqud ? 'אִמּוּן' : 'אימון'}</span>
      </button>
    </div>
  );
}

interface ManagementMenuButtonProps {
  role: UserRole;
  useNiqqud?: boolean;
  staffBadgeCount?: number;
  onOpenAdmin?: () => void;
  onOpenRepository?: () => void;
  onCopyInviteLink?: () => void;
  onOpenFeedback?: () => void;
  onOpenAbout?: () => void;
  onOpenJoinRequest?: () => void;
  extraMenuSlot?: ReactNode;
}

export function ManagementMenuButton({
  role,
  useNiqqud = false,
  staffBadgeCount = 0,
  onOpenAdmin,
  onOpenRepository,
  onCopyInviteLink,
  onOpenFeedback,
  onOpenAbout,
  onOpenJoinRequest,
  extraMenuSlot,
}: ManagementMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const statusLabel = getManagementStatusLabel(role, useNiqqud);
  const fullRoleTitle = getFullRoleTitle(role, useNiqqud);

  const triggerClass =
    role === 'super_admin'
      ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
      : role === 'teacher'
        ? 'bg-[#173D5C] hover:bg-[#1e4e75] text-white border-[#173D5C]'
        : role === 'editor' || role === 'domain_editor' || role === 'recommender'
          ? 'bg-[#F5F1FC] hover:bg-[#ebe3f9] text-[#3B266B] border-[#DDD2F2]'
          : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200';

  const closeAndRun = (cb?: () => void) => {
    setOpen(false);
    cb?.();
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`ניהול (${statusLabel})`}
        title={`תפריט ניהול · ${fullRoleTitle}`}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${triggerClass}`}
      >
        <Shield className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline opacity-75 font-medium">ניהול:</span>
        <span>{statusLabel}</span>
        {staffBadgeCount > 0 && (
          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-md tabular-nums leading-none">
            {staffBadgeCount}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="תפריט ניהול"
          className="absolute left-0 mt-2 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-right"
        >
          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500">תפריט ניהול</span>
            <span className="text-xs font-bold text-slate-900">{fullRoleTitle}</span>
          </div>

          <div className="p-1.5 space-y-0.5">
            {onOpenAdmin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onOpenAdmin)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer text-right"
              >
                <span className="inline-flex items-center gap-2">
                  <Shield className="w-4 h-4 text-slate-700 shrink-0" />
                  <span>{role === 'super_admin' ? 'ניהול על ובקרה' : 'לוח ניהול ובקרה'}</span>
                </span>
                {staffBadgeCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-500 text-white rounded-md tabular-nums">
                    {staffBadgeCount}
                  </span>
                )}
              </button>
            )}

            {onOpenRepository && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onOpenRepository)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#3B266B] hover:bg-[#F5F1FC] transition-colors cursor-pointer text-right"
              >
                <FolderKanban className="w-4 h-4 text-[#6847B0] shrink-0" />
                <span>איזור המאגר</span>
              </button>
            )}

            {(onOpenAdmin || onOpenRepository) &&
              (onCopyInviteLink || onOpenFeedback || onOpenAbout || onOpenJoinRequest) && (
                <div className="my-1 border-t border-slate-100" />
              )}

            {onCopyInviteLink && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onCopyInviteLink)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-right"
              >
                <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>{useNiqqud ? 'הַעְתֵּק קִשּׁוּר' : 'העתק קישור'}</span>
              </button>
            )}

            {onOpenFeedback && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onOpenFeedback)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#F5F1FC] hover:text-[#3B266B] transition-colors cursor-pointer text-right"
              >
                <MessageSquarePlus className="w-4 h-4 text-[#6847B0] shrink-0" />
                <span>משוב למפתח</span>
              </button>
            )}

            {onOpenAbout && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onOpenAbout)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-right"
              >
                <HeartHandshake className="w-4 h-4 text-[#2B8255] shrink-0" />
                <span>{useNiqqud ? 'אוֹדוֹת' : 'אודות ופרטי מפתח'}</span>
              </button>
            )}

            {onOpenJoinRequest && (
              <button
                type="button"
                role="menuitem"
                onClick={() => closeAndRun(onOpenJoinRequest)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#18442D] hover:bg-[#EFF8F3] transition-colors cursor-pointer text-right"
              >
                <UserPlus className="w-4 h-4 text-[#2B8255] shrink-0" />
                <span>בקשת הצטרפות לצוות ומאגר</span>
              </button>
            )}

            {extraMenuSlot && (
              <div className="pt-1 mt-1 border-t border-slate-100 px-1">{extraMenuSlot}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface UserAvatarDetailsButtonProps {
  displayName: string;
  role: UserRole;
  userEmail?: string;
  orgAddress?: string;
  stationLabel?: string;
  uid?: string;
  assignedDomains?: ReadonlyArray<string>;
  connectionSummary: string;
  useNiqqud?: boolean;
  onEditStation?: () => void;
  onSignOut?: () => void;
  onSignIn?: () => void;
}

export function UserAvatarDetailsButton({
  displayName,
  role,
  userEmail,
  orgAddress,
  stationLabel,
  uid,
  assignedDomains = [],
  connectionSummary,
  useNiqqud = false,
  onEditStation,
  onSignOut,
  onSignIn,
}: UserAvatarDetailsButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const roleTitle = getFullRoleTitle(role, useNiqqud);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`פרטי משתמש: ${displayName}`}
        title={`${displayName} · ${roleTitle}`}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          open
            ? 'bg-blue-50 border-blue-300 text-blue-700'
            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
        }`}
      >
        <User className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="פרטי המשתמש המלאים"
          className="absolute left-0 mt-2 w-80 max-w-[92vw] rounded-2xl bg-white border border-slate-200 shadow-xl p-4 space-y-3 z-50 text-right"
        >
          <div className="flex items-center gap-3 pb-2.5 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-[#F0F7FC] border border-[#C5DFEF] text-[#2571AD] flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 truncate">{displayName}</div>
              <div className="text-xs text-slate-500 truncate mt-0.5">
                {roleTitle} · {connectionSummary}
              </div>
            </div>
          </div>

          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-1.5 flex items-center justify-between gap-3">
              <dt className="text-slate-500 shrink-0">סטטוס והרשאה</dt>
              <dd className="font-semibold text-slate-900 truncate">{roleTitle}</dd>
            </div>

            {userEmail && (
              <div className="py-1.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 shrink-0">דוא״ל מאומת</dt>
                <dd className="font-mono text-slate-800 truncate" dir="ltr">
                  {userEmail}
                </dd>
              </div>
            )}

            {orgAddress && (
              <div className="py-1.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 shrink-0">כתובת ארגונית</dt>
                <dd className="font-mono text-slate-800 truncate" dir="ltr">
                  {orgAddress}
                </dd>
              </div>
            )}

            {stationLabel && (
              <div className="py-1.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 shrink-0">עמדה / שיוך</dt>
                <dd className="font-semibold text-slate-800 flex items-center gap-1.5 min-w-0">
                  <span className="truncate">{stationLabel}</span>
                  {onEditStation && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onEditStation();
                      }}
                      aria-label="ערוך שם עמדה"
                      className="text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                </dd>
              </div>
            )}

            {assignedDomains.length > 0 && (
              <div className="py-1.5 flex items-start justify-between gap-3">
                <dt className="text-slate-500 shrink-0">תחומי מאגר</dt>
                <dd className="font-medium text-slate-800 text-left">
                  {assignedDomains.join(' · ')}
                </dd>
              </div>
            )}

            <div className="py-1.5 flex items-center justify-between gap-3">
              <dt className="text-slate-500 shrink-0">מצב חיבור</dt>
              <dd className="font-medium text-slate-800 truncate">{connectionSummary}</dd>
            </div>

            <div className="py-1.5 flex items-center justify-between gap-3">
              <dt className="text-slate-500 shrink-0">תצוגת טקסט</dt>
              <dd className="font-medium text-slate-800">
                {useNiqqud ? 'טקסט מנוקד פעיל' : 'טקסט ללא ניקוד'}
              </dd>
            </div>

            {uid && (
              <div className="py-1.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 shrink-0">מזהה (UID)</dt>
                <dd className="font-mono text-[11px] text-slate-600 truncate tabular-nums" dir="ltr">
                  {uid}
                </dd>
              </div>
            )}
          </dl>

          {(onSignOut || onSignIn) && (
            <div className="pt-2 border-t border-slate-100">
              {onSignOut ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSignOut();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>התנתק מהמערכת</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSignIn?.();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>כניסה לחשבון ארגוני</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
