import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpenCheck,
  Check,
  FolderKanban,
  Info,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { SYMBOL_FAMILIES } from '../data/symbols';
import {
  LIMITS,
  REPOSITORY_DOMAINS,
  REPOSITORY_ROLE_LABELS,
  SUPER_ADMIN_EMAIL,
} from '../lib/validation';
import type {
  RepositoryContributionKind,
  RepositoryContributionStatus,
  RepositoryJoinRole,
  RepositoryRole,
  UserRole,
} from '../types';

export interface RepositoryPortalContributionItem {
  id: string;
  kind: RepositoryContributionKind;
  domainId: string;
  title: string;
  niqqudText: string;
  emoji: string;
  familyId: string;
  notes: string;
  authorName: string;
  authorUid?: string;
  status: RepositoryContributionStatus;
  reviewerNote: string;
}

export interface RepositoryPortalRoleItem {
  id: string;
  email: string;
  displayName: string;
  role: RepositoryRole;
  domains: string[];
}

export interface RepositoryPortalJoinRequestItem {
  id: string;
  email: string;
  fullName: string;
  schoolName: string;
  requestedRole: RepositoryJoinRole;
  requestedDomains: string[];
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface RepositoryPortalModalProps {
  open: boolean;
  mode: 'cloud' | 'local';
  currentRole: UserRole;
  currentUserUid?: string;
  assignedDomains?: string[];
  contributions: RepositoryPortalContributionItem[];
  roles: RepositoryPortalRoleItem[];
  joinRequests: RepositoryPortalJoinRequestItem[];
  onClose: () => void;
  onNotify?: (message: string) => void;
  onSubmitContribution: (input: {
    kind: RepositoryContributionKind;
    domainId: string;
    title: string;
    niqqudText: string;
    emoji: string;
    familyId: string;
    notes: string;
  }) => Promise<void> | void;
  onReviewContribution?: (id: string, status: 'approved' | 'rejected') => Promise<void> | void;
  onDeleteContribution?: (id: string) => Promise<void> | void;
  onSaveRole?: (input: {
    email: string;
    displayName: string;
    role: RepositoryRole;
    domains: string[];
  }) => Promise<void> | void;
  onRemoveRole?: (id: string) => Promise<void> | void;
  onApproveRequest?: (id: string) => Promise<void> | void;
  onRejectRequest?: (id: string) => Promise<void> | void;
  onOpenRequestModal?: () => void;
  onSubmitLocalJoinRequest?: (input: {
    email: string;
    fullName: string;
    schoolName: string;
    requestedRole: RepositoryJoinRole;
    requestedDomains: string[];
    notes: string;
  }) => void;
  onChangeLocalSimulatedRole?: (role: UserRole, domains?: string[]) => void;
}

type PortalTab = 'contributions' | 'roles' | 'guide';

const KIND_LABELS: Record<RepositoryContributionKind, string> = {
  symbol: 'סמל חדש ללוח',
  social_script: 'תסריט חברתי',
  context_board: 'לוח הקשר',
};

const QUICK_EMOJIS = ['⭐', '🎧', '⚽', '💬', '🤝', '📘', '🍎', '🎨', '⏸️', '💧'];

export function RepositoryPortalModal({
  open,
  mode,
  currentRole,
  currentUserUid,
  assignedDomains = [],
  contributions,
  roles,
  joinRequests,
  onClose,
  onNotify,
  onSubmitContribution,
  onReviewContribution,
  onDeleteContribution,
  onSaveRole,
  onRemoveRole,
  onApproveRequest,
  onRejectRequest,
  onOpenRequestModal,
  onSubmitLocalJoinRequest,
  onChangeLocalSimulatedRole,
}: RepositoryPortalModalProps) {
  const [tab, setTab] = useState<PortalTab>('contributions');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved'>('all');
  const [filterDomain, setFilterDomain] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New contribution form state
  const [kind, setKind] = useState<RepositoryContributionKind>('symbol');
  const [domainId, setDomainId] = useState<string>('classroom');
  const [title, setTitle] = useState('');
  const [niqqudText, setNiqqudText] = useState('');
  const [emoji, setEmoji] = useState('⭐');
  const [familyId, setFamilyId] = useState(SYMBOL_FAMILIES[0].id);
  const [notes, setNotes] = useState('');
  const [submittingContrib, setSubmittingContrib] = useState(false);

  // Direct editor role assignment (Super Admin)
  const [roleEmail, setRoleEmail] = useState('');
  const [roleDisplayName, setRoleDisplayName] = useState('');
  const [roleType, setRoleType] = useState<RepositoryRole>('domain_editor');
  const [roleDomains, setRoleDomains] = useState<string[]>(['classroom']);
  const [savingRole, setSavingRole] = useState(false);

  // Local join request simulation form (Demo/Practice)
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqSchool, setReqSchool] = useState('בית ספר לדוגמה');
  const [reqRole, setReqRole] = useState<RepositoryJoinRole>('recommender');
  const [reqDomains, setReqDomains] = useState<string[]>(['feelings']);
  const [reqNotes, setReqNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isSuperAdmin = currentRole === 'super_admin';
  const canReviewDomain = (targetDomainId: string) => {
    if (currentRole === 'super_admin' || currentRole === 'editor') return true;
    if (currentRole === 'domain_editor') return assignedDomains.includes(targetDomainId);
    return false;
  };

  const pendingContributionsCount = useMemo(
    () => contributions.filter((c) => c.status === 'pending').length,
    [contributions],
  );
  const pendingRequestsCount = useMemo(
    () => joinRequests.filter((r) => r.status === 'pending').length,
    [joinRequests],
  );

  const visibleContributions = useMemo(() => {
    return contributions.filter((c) => {
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (filterDomain !== 'all' && c.domainId !== filterDomain) return false;
      return true;
    });
  }, [contributions, filterDomain, filterStatus]);

  if (!open) return null;

  const handleCreateContribution = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 2) {
      setErrorMsg('נא להזין מילה או ביטוי באורך 2 תווים לפחות.');
      return;
    }
    setSubmittingContrib(true);
    try {
      await onSubmitContribution({
        kind,
        domainId,
        title: title.trim(),
        niqqudText: niqqudText.trim() || title.trim(),
        emoji: emoji.trim() || '⭐',
        familyId,
        notes: notes.trim(),
      });
      setTitle('');
      setNiqqudText('');
      setNotes('');
      onNotify?.('הצעת התוכן נשלחה לאיזור המאגר לבדיקה ואישור');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'שגיאה בשליחת התרומה.');
    } finally {
      setSubmittingContrib(false);
    }
  };

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveRole) return;
    setErrorMsg(null);
    if (roleType === 'domain_editor' && roleDomains.length === 0) {
      setErrorMsg('יש לבחור לפחות תחום תוכן אחד עבור מנהל תחום.');
      return;
    }
    setSavingRole(true);
    try {
      await onSaveRole({
        email: roleEmail.trim(),
        displayName: roleDisplayName.trim(),
        role: roleType,
        domains: roleType === 'domain_editor' || roleType === 'recommender' ? roleDomains : [],
      });
      setRoleEmail('');
      setRoleDisplayName('');
      onNotify?.('התפקיד באיזור המאגר נשמר בהצלחה');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'שגיאה בשמירת התפקיד.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleLocalJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onSubmitLocalJoinRequest) return;
    if (!reqName.trim() || !reqEmail.trim()) return;
    onSubmitLocalJoinRequest({
      email: reqEmail.trim(),
      fullName: reqName.trim(),
      schoolName: reqSchool.trim() || 'בית ספר',
      requestedRole: reqRole,
      requestedDomains: reqDomains,
      notes: reqNotes.trim(),
    });
    setReqName('');
    setReqEmail('');
    setReqNotes('');
    onNotify?.('בקשת ההצטרפות נוספה לתור האישורים המקומי');
  };

  const toggleSelection = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repo-portal-title"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="repo-portal-title" className="text-base sm:text-lg font-bold text-slate-900">
                  איזור המאגר — שיתוף, בקרה וניהול עורכים
                </h2>
                <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                  {REPOSITORY_ROLE_LABELS[currentRole]}
                </span>
                {mode === 'local' && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                    מצב הדגמה מקומי
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                העלאה ואישור סמלים, תסריטים חברתיים ולוחות הקשר לפי תחום, וניהול תפקידי צוות
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור איזור המאגר"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Local Demo Role Switcher */}
        {mode === 'local' && onChangeLocalSimulatedRole && (
          <div className="px-5 py-2.5 bg-amber-50/70 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-amber-950">
              תצוגה פעילה להדגמה: החליפו תפקיד כדי להתנסות בזרימות מנהל, עורך, מנהל תחום וממליץ
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {(
                ['super_admin', 'editor', 'domain_editor', 'recommender', 'teacher', 'student'] as const
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onChangeLocalSimulatedRole(r, ['classroom', 'feelings'])}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    currentRole === r
                      ? 'bg-amber-700 border-amber-700 text-white'
                      : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {REPOSITORY_ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-100 shrink-0 bg-slate-50/50">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('contributions')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'contributions' ? 'bg-white text-indigo-800 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>תרומות ותכני מאגר</span>
              {pendingContributionsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px]">
                  {pendingContributionsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('roles')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'roles' ? 'bg-white text-indigo-800 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>ניהול עורכים ובקשות הצטרפות</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px]">
                  {pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('guide')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'guide' ? 'bg-white text-indigo-800 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>איך מתחברים ומצטרפים?</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto workspace-scroll p-5 space-y-5 bg-[#FAFBFD]">
          {tab === 'contributions' && (
            <div className="space-y-5">
              {/* Submit Contribution Form */}
              <form
                onSubmit={handleCreateContribution}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-600" />
                    הצעת תוכן חדש למאגר
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    פריטים מאושרים מצטרפים אוטומטית ללוח הסמלים ולתסריטים
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700">סוג פריט</span>
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value as RepositoryContributionKind)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="symbol">סמל חדש ללוח</option>
                      <option value="social_script">תסריט חברתי</option>
                      <option value="context_board">משפט ללוח הקשר</option>
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700">תחום תוכן (דומיין)</span>
                    <select
                      value={domainId}
                      onChange={(e) => setDomainId(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      {REPOSITORY_DOMAINS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {kind === 'symbol' && (
                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-700">קטגוריית צבע בלוח</span>
                      <select
                        value={familyId}
                        onChange={(e) => setFamilyId(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        {SYMBOL_FAMILIES.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700">
                      מילה / משפט להוספה <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={LIMITS.CONTRIB_TITLE_MAX}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={kind === 'symbol' ? 'למשל: אוזניות שקט' : 'למשל: אפשר תור בבקשה?'}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700">גרסה מנוקדת (אופציונלי)</span>
                    <input
                      type="text"
                      maxLength={LIMITS.CONTRIB_NIQQUD_MAX}
                      value={niqqudText}
                      onChange={(e) => setNiqqudText(e.target.value)}
                      placeholder="לדוגמה: אָזְנִיּוֹת שֶׁקֶט"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">אייקון:</span>
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setEmoji(em)}
                        className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center cursor-pointer ${
                          emoji === em
                            ? 'bg-indigo-50 border-indigo-500'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={submittingContrib || !title.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
                  >
                    {submittingContrib && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    שלח לבקרת המאגר
                  </button>
                </div>
              </form>

              {/* Contributions Filter & Queue */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    מאגר הצעות ותכנים ({visibleContributions.length})
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={filterDomain}
                      onChange={(e) => setFilterDomain(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="all">כל התחומים</option>
                      {REPOSITORY_DOMAINS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterStatus}
                      onChange={(e) =>
                        setFilterStatus(e.target.value as 'all' | 'pending' | 'approved')
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="all">כל הסטטוסים</option>
                      <option value="pending">ממתינים לאישור</option>
                      <option value="approved">מאושרים ופעילים</option>
                    </select>
                  </div>
                </div>

                {visibleContributions.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                    אין עדיין תרומות בסינון זה.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleContributions.map((item) => {
                      const domainLabel =
                        REPOSITORY_DOMAINS.find((d) => d.id === item.domainId)?.label ||
                        item.domainId;
                      const canReview = canReviewDomain(item.domainId);
                      const canDelete =
                        isSuperAdmin || (item.status === 'pending' && item.authorUid === currentUserUid);
                      const isBusy = busyId === item.id;

                      return (
                        <div
                          key={item.id}
                          className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span className="text-2xl shrink-0" aria-hidden="true">
                              {item.emoji}
                            </span>
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-slate-900">
                                  {item.title}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                  {KIND_LABELS[item.kind]}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-semibold">
                                  {domainLabel}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                    item.status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : item.status === 'rejected'
                                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {item.status === 'approved'
                                    ? 'מאושר במאגר'
                                    : item.status === 'rejected'
                                      ? 'נדחה'
                                      : 'ממתין לאישור'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500">
                                מאת: {item.authorName}
                                {item.niqqudText && item.niqqudText !== item.title
                                  ? ` · ניקוד: ${item.niqqudText}`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {canReview && item.status === 'pending' && onReviewContribution && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyId(item.id);
                                    try {
                                      await onReviewContribution(item.id, 'approved');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  אשר
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyId(item.id);
                                    try {
                                      await onReviewContribution(item.id, 'rejected');
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  דחה
                                </button>
                              </>
                            )}
                            {canDelete && onDeleteContribution && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setBusyId(item.id);
                                  try {
                                    await onDeleteContribution(item.id);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                aria-label="מחק פריט"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-5">
              {/* For non-admin Cloud users: direct CTA to request joining */}
              {mode === 'cloud' && !isSuperAdmin && (
                <div className="bg-white border border-blue-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      רוצים להצטרף כמורים, ממליצים, עורכים או מנהלי תחום?
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      שלחו בקשת הצטרפות עם בחירת התפקיד והתחומים; הבקשה תופיע אצל מנהל העל לאישור.
                    </p>
                  </div>
                  {onOpenRequestModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRequestModal();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      הגש בקשת הצטרפות
                    </button>
                  )}
                </div>
              )}

              {/* In local demo mode, let users submit a join request to see how it flows */}
              {mode === 'local' && onSubmitLocalJoinRequest && (
                <form
                  onSubmit={handleLocalJoinSubmit}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
                >
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-blue-600" />
                    סימולציית בקשת הצטרפות לצוות / מאגר (מצב מקומי)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder="שם מלא"
                      className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      placeholder="name@edu-haifa.org.il"
                      className="px-3 py-2 text-xs sm:text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <select
                      value={reqRole}
                      onChange={(e) => setReqRole(e.target.value as RepositoryJoinRole)}
                      className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="recommender">ממליץ תוכן</option>
                      <option value="domain_editor">עורך מנהל תחום</option>
                      <option value="editor">עורך מאגר ראשי</option>
                      <option value="teacher">מורה / צוות חינוכי</option>
                    </select>
                  </div>
                  {(reqRole === 'domain_editor' || reqRole === 'recommender') && (
                    <div className="flex flex-wrap gap-1.5">
                      {REPOSITORY_DOMAINS.map((d) => {
                        const active = reqDomains.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => toggleSelection(reqDomains, d.id, setReqDomains)}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                              active
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      שלח בקשה לתור האישורים
                    </button>
                  </div>
                </form>
              )}

              {/* Super Admin section: Pending Join Requests & Role Management */}
              {isSuperAdmin && (
                <>
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      בקשות הצטרפות ממתינות וטופלו ({joinRequests.length})
                    </h3>
                    {joinRequests.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
                        אין כרגע בקשות הצטרפות בתור.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {joinRequests.map((req) => (
                          <div
                            key={req.id}
                            className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-slate-900">
                                  {req.fullName}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                                  {REPOSITORY_ROLE_LABELS[req.requestedRole]}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                    req.status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-800'
                                      : req.status === 'rejected'
                                        ? 'bg-rose-50 text-rose-800'
                                        : 'bg-blue-50 text-blue-800'
                                  }`}
                                >
                                  {req.status === 'approved'
                                    ? 'אושרה'
                                    : req.status === 'rejected'
                                      ? 'נדחתה'
                                      : 'ממתינה'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                                <span dir="ltr" className="font-mono">
                                  {req.email}
                                </span>
                                <span>· {req.schoolName}</span>
                                {req.requestedDomains.length > 0 && (
                                  <span>
                                    · תחומים:{' '}
                                    {req.requestedDomains
                                      .map(
                                        (id) =>
                                          REPOSITORY_DOMAINS.find((d) => d.id === id)?.label || id,
                                      )
                                      .join(', ')}
                                  </span>
                                )}
                              </div>
                            </div>
                            {req.status === 'pending' && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                {onApproveRequest && (
                                  <button
                                    type="button"
                                    onClick={() => void onApproveRequest(req.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    אשר תפקיד
                                  </button>
                                )}
                                {onRejectRequest && (
                                  <button
                                    type="button"
                                    onClick={() => void onRejectRequest(req.id)}
                                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                                  >
                                    דחה
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Direct Assign Role Form */}
                  {onSaveRole && (
                    <form
                      onSubmit={handleSaveRole}
                      className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
                    >
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        הוספה או עדכון ישיר של עורך, מנהל תחום או ממליץ
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          required
                          maxLength={LIMITS.DISPLAY_NAME_MAX}
                          value={roleDisplayName}
                          onChange={(e) => setRoleDisplayName(e.target.value)}
                          placeholder="שם מלא"
                          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                        />
                        <input
                          type="email"
                          required
                          dir="ltr"
                          value={roleEmail}
                          onChange={(e) => setRoleEmail(e.target.value)}
                          placeholder="editor@edu-haifa.org.il"
                          className="px-3 py-2 text-xs sm:text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
                        />
                        <select
                          value={roleType}
                          onChange={(e) => setRoleType(e.target.value as RepositoryRole)}
                          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          <option value="domain_editor">עורך מנהל תחום</option>
                          <option value="editor">עורך מאגר ראשי</option>
                          <option value="recommender">ממליץ תוכן</option>
                        </select>
                      </div>

                      {(roleType === 'domain_editor' || roleType === 'recommender') && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-slate-700 block">
                            תחומים משויכים:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {REPOSITORY_DOMAINS.map((d) => {
                              const active = roleDomains.includes(d.id);
                              return (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() => toggleSelection(roleDomains, d.id, setRoleDomains)}
                                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                    active
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}
                                >
                                  {d.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingRole}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                        >
                          {savingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          שמור הרשאת מאגר
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Active Assigned Roles List */}
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      בעלי תפקידים פעילים באיזור המאגר ({roles.length})
                    </h3>
                    {roles.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-5 text-center text-xs text-slate-500">
                        עדיין לא הוגדרו עורכים או ממליצים.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {roles.map((r) => (
                          <div
                            key={r.id}
                            className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-slate-900">
                                  {r.displayName}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-[11px] font-bold">
                                  {REPOSITORY_ROLE_LABELS[r.role]}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 flex flex-wrap gap-2">
                                <span dir="ltr" className="font-mono">
                                  {r.email}
                                </span>
                                {r.domains.length > 0 && (
                                  <span>
                                    · תחומים:{' '}
                                    {r.domains
                                      .map(
                                        (id) =>
                                          REPOSITORY_DOMAINS.find((d) => d.id === id)?.label || id,
                                      )
                                      .join(', ')}
                                  </span>
                                )}
                              </div>
                            </div>
                            {onRemoveRole && (
                              <button
                                type="button"
                                onClick={() => void onRemoveRole(r.id)}
                                aria-label={`הסר את ${r.displayName}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'guide' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                <BookOpenCheck className="w-5 h-5 text-indigo-600" />
                מדריך חיבור והצטרפות לאיזור המאגר
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900">1. כיצד מנהל העל מתחבר לניהול עורכים?</h4>
                <p>
                  מנהל העל מתחבר במסך הכניסה עם חשבון Google הארגוני המורשה (
                  <span className="font-mono text-xs" dir="ltr">
                    {SUPER_ADMIN_EMAIL}
                  </span>
                  ). לאחר הכניסה מופיעים בסרגל העליון שני כפתורים: <strong>&quot;איזור המאגר&quot;</strong>{' '}
                  (לניהול ישיר של עורכים, ממליצים, מנהלי תחום ואישור תכנים) ו־
                  <strong>&quot;ניהול ובקרה&quot;</strong> (לאישור בקשות הצטרפות, ניהול מורים ובקרת שיחות).
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900">
                  2. כיצד אנשים מבקשים להצטרף כמורים, ממליצים, עורכים ומנהלי תחום?
                </h4>
                <p>
                  כל משתמש מחובר יכול ללחוץ במסך ההזדהות הראשוני או בתוך <strong>&quot;איזור המאגר&quot;</strong> על{' '}
                  <strong>&quot;בקשת הצטרפות לצוות ומאגר&quot;</strong>, לבחור את התפקיד המבוקש
                  (מורה / ממליץ תוכן / עורך מנהל תחום / עורך ראשי) ולסמן את תחומי התוכן הרלוונטיים.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-slate-900">3. מה ההבדל בין התפקידים?</h4>
                <ul className="list-disc pr-5 space-y-1">
                  <li>
                    <strong>מורה / צוות חינוכי:</strong> מאשר חדרי שיחה, מקבל התראות שפה ומנהל מילים חסומות.
                  </li>
                  <li>
                    <strong>ממליץ תוכן:</strong> מציע סמלים, תסריטים חברתיים ולוחות הקשר לבדיקה.
                  </li>
                  <li>
                    <strong>עורך מנהל תחום:</strong> מאשר או דוחה תרומות רק בתחומי התוכן ששויכו אליו.
                  </li>
                  <li>
                    <strong>עורך מאגר ראשי:</strong> מאשר ומנהל תרומות תוכן בכל תחומי המאגר.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
