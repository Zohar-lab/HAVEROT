import { useEffect, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { LIMITS, REPOSITORY_DOMAINS, REPOSITORY_ROLE_LABELS } from '../lib/validation';
import { getMyTeacherRequest, submitTeacherRequest } from '../lib/workspaceService';
import type { RepositoryJoinRole, TeacherRequestDoc, UserProfile } from '../types';

interface TeacherAccessRequestModalProps {
  open: boolean;
  me: UserProfile;
  userEmail: string;
  onClose: () => void;
  onSubmitted?: (req: TeacherRequestDoc) => void;
}

const REQUESTED_ACCESS_OPTIONS: Array<{
  id: RepositoryJoinRole;
  title: string;
  desc: string;
}> = [
  { id: 'teacher', title: 'מורה / צוות חינוכי', desc: 'בקרה ואישור שיחות, בקרת מילים והוספת סמלים' },
  { id: 'recommender', title: 'ממליץ תוכן למאגר', desc: 'הצעת סמלים, תסריטים חברתיים ולוחות הקשר' },
  { id: 'domain_editor', title: 'עורך מנהל תחום', desc: 'בדיקה ואישור תרומות בתחומים ייעודיים' },
  { id: 'editor', title: 'עורך מאגר ראשי', desc: 'בדיקה ואישור תרומות בכל תחומי המאגר' },
];

const ROLE_OPTIONS = [
  'מחנך / מחנכת',
  'מורה שילוב / חינוך מיוחד',
  'קלינאי / קלינאית תקשורת',
  'יועץ / יועצת חינוכית',
  'מרפא / מרפאה בעיסוק',
  'פסיכולוג / פסיכולוגית חינוכית',
  'סייע / סייעת',
  'רכז / רכזת פדגוגי',
  'מנהל / מנהלת בית ספר',
  'אחר',
];

export function TeacherAccessRequestModal({
  open,
  me,
  userEmail,
  onClose,
  onSubmitted,
}: TeacherAccessRequestModalProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [existing, setExisting] = useState<TeacherRequestDoc | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState(me.displayName || '');
  const [phone, setPhone] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [selectedRole, setSelectedRole] = useState(ROLE_OPTIONS[0]);
  const [customRole, setCustomRole] = useState('');
  const [requestedRole, setRequestedRole] = useState<RepositoryJoinRole>('teacher');
  const [requestedDomains, setRequestedDomains] = useState<string[]>(['classroom']);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setEditing(false);

    void (async () => {
      const req = await getMyTeacherRequest(userEmail);
      if (cancelled) return;
      setExisting(req);
      if (req) {
        setFullName(req.fullName);
        setPhone(req.phone);
        setSchoolName(req.schoolName);
        if (ROLE_OPTIONS.includes(req.roleTitle)) {
          setSelectedRole(req.roleTitle);
          setCustomRole('');
        } else {
          setSelectedRole('אחר');
          setCustomRole(req.roleTitle);
        }
        setRequestedRole(req.requestedRole || 'teacher');
        setRequestedDomains(
          Array.isArray(req.requestedDomains) && req.requestedDomains.length > 0
            ? req.requestedDomains
            : ['classroom'],
        );
        setNotes(req.notes || '');
      } else {
        setFullName(me.displayName || '');
        setPhone('');
        setSchoolName('');
        setSelectedRole(ROLE_OPTIONS[0]);
        setCustomRole('');
        setRequestedRole('teacher');
        setRequestedDomains(['classroom']);
        setNotes('');
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, userEmail, me.displayName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const effectiveRoleTitle =
    selectedRole === 'אחר' ? customRole.trim() : selectedRole;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (requestedRole === 'domain_editor' && requestedDomains.length === 0) {
      setError('יש לבחור לפחות תחום תוכן אחד בעת בקשה לעורך מנהל תחום.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const saved = await submitTeacherRequest(me, userEmail, {
        fullName,
        phone,
        schoolName,
        roleTitle: effectiveRoleTitle,
        requestedRole,
        requestedDomains:
          requestedRole === 'domain_editor' || requestedRole === 'recommender'
            ? requestedDomains
            : [],
        notes,
      });
      setExisting(saved);
      setEditing(false);
      onSubmitted?.(saved);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'לא ניתן היה לשלוח את הבקשה. נסו שוב.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleDomain = (domainId: string) => {
    setRequestedDomains((prev) =>
      prev.includes(domainId) ? prev.filter((d) => d !== domainId) : [...prev, domainId],
    );
  };

  const showStatusCard = existing && !editing;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-req-title"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="teacher-req-title"
                className="text-base sm:text-lg font-bold text-slate-900 leading-tight"
              >
                בקשת הצטרפות לצוות ולאיזור המאגר
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                מלאו פרטים ובחרו תפקיד מבוקש (מורה, ממליץ, עורך או מנהל תחום) לאישור מנהל העל
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלון בקשת גישה"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto workspace-scroll space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              <span>בודק סטטוס בקשה קיימת...</span>
            </div>
          ) : showStatusCard ? (
            <div className="space-y-4">
              {existing.status === 'pending' && (
                <div className="rounded-2xl bg-[#FEFAEB] border border-[#F0E1AE] p-4 flex items-start gap-3">
                  <Clock className="w-5 h-5 text-[#A07A12] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#55420E]">
                      הבקשה שלך ממתינה לאישור מנהל העל
                    </div>
                    <p className="text-xs text-[#55420E]/90 leading-relaxed">
                      הפרטים נשלחו בהצלחה. לאחר שהמנהל יאשר את הבקשה, בפעם הבאה שתתחברו או תרעננו את הדף ייפתחו כלי הניהול והבקרה למורה.
                    </p>
                  </div>
                </div>
              )}

              {existing.status === 'approved' && (
                <div className="rounded-2xl bg-[#EFF8F3] border border-[#C5E4D3] p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#2B8255] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#18442D]">
                      הגישה אושרה!
                    </div>
                    <p className="text-xs text-[#18442D]/90 leading-relaxed">
                      חשבונך אושר כמורה מורשה. רעננו את העמוד כדי להציג את כפתור &quot;ניהול ובקרה&quot; ולנהל שיחות תלמידים.
                    </p>
                  </div>
                </div>
              )}

              {existing.status === 'rejected' && (
                <div className="rounded-2xl bg-[#FDF2F4] border border-[#F2CFD7] p-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-[#B3435E] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#5C1F2F]">
                      הבקשה לא אושרה בשלב זה
                    </div>
                    <p className="text-xs text-[#5C1F2F]/90 leading-relaxed">
                      אפשר לעדכן פרטים ולשלוח שוב לאישור, או לפנות למנהל העל לבירור.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-4 space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">שם מלא:</span>
                  <span className="font-semibold text-slate-900">{existing.fullName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">אימייל ארגוני:</span>
                  <span className="font-mono text-slate-800 text-xs" dir="ltr">
                    {existing.email}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">טלפון:</span>
                  <span className="font-mono text-slate-800" dir="ltr">
                    {existing.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">בית ספר:</span>
                  <span className="font-semibold text-slate-900">{existing.schoolName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">תפקיד מקצועי:</span>
                  <span className="font-semibold text-slate-900">{existing.roleTitle}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">הרשאה מבוקשת במערכת:</span>
                  <span className="font-bold text-blue-700">
                    {REPOSITORY_ROLE_LABELS[existing.requestedRole || 'teacher']}
                  </span>
                </div>
                {existing.requestedDomains && existing.requestedDomains.length > 0 && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-500 shrink-0">תחומי תוכן:</span>
                    <span className="font-medium text-slate-800 text-left">
                      {existing.requestedDomains
                        .map((id) => REPOSITORY_DOMAINS.find((d) => d.id === id)?.label || id)
                        .join(', ')}
                    </span>
                  </div>
                )}
                {existing.notes && (
                  <div className="pt-2 border-t border-slate-200/80">
                    <span className="text-xs text-slate-500 block mb-1">הערות נוספות:</span>
                    <p className="text-xs text-slate-700 leading-relaxed">{existing.notes}</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {existing.status !== 'approved' ? (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    ערוך פרטים ושלח שוב
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  סגור
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Verified Org Email (read-only) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  אימייל מאומת בדפדפן
                </span>
                <span className="text-xs font-mono font-semibold text-slate-800" dir="ltr">
                  {userEmail}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <UserRound className="w-3.5 h-3.5 text-slate-400" />
                    שם מלא <span className="text-rose-600">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={LIMITS.DISPLAY_NAME_MAX}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="למשל: דנה לוי"
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    טלפון ליצירת קשר <span className="text-rose-600">*</span>
                  </span>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    maxLength={LIMITS.PHONE_MAX}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="050-1234567"
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  בית ספר / מסגרת חינוכית <span className="text-rose-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={LIMITS.SCHOOL_NAME_MAX}
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="שם בית הספר, סמל מוסד או עיר"
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                />
              </label>

              {/* Requested System Role */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  הרשאה מבוקשת במערכת ובאיזור המאגר <span className="text-rose-600">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {REQUESTED_ACCESS_OPTIONS.map((opt) => {
                    const selected = requestedRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRequestedRole(opt.id)}
                        className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                          selected
                            ? 'bg-blue-50 border-blue-500 text-slate-900'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <span className="text-xs font-bold block">{opt.title}</span>
                        <span className="text-[11px] text-slate-500 block mt-0.5 leading-snug">
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(requestedRole === 'domain_editor' || requestedRole === 'recommender') && (
                <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <span className="text-xs font-semibold text-slate-700 block">
                    בחירת תחומי תוכן {requestedRole === 'domain_editor' ? '(חובה תחום אחד לפחות)' : '(אופציונלי)'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {REPOSITORY_DOMAINS.map((dom) => {
                      const active = requestedDomains.includes(dom.id);
                      return (
                        <button
                          key={dom.id}
                          type="button"
                          onClick={() => toggleDomain(dom.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {dom.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    תפקיד מקצועי <span className="text-rose-600">*</span>
                  </span>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedRole === 'אחר' && (
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={LIMITS.ROLE_TITLE_MAX}
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="פרטו את התפקיד..."
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                )}
              </div>

              <label className="space-y-1 block">
                <span className="text-xs font-semibold text-slate-700">
                  הערות נוספות / שכבת גיל (אופציונלי)
                </span>
                <textarea
                  rows={3}
                  maxLength={LIMITS.REQUEST_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="למשל: עבודה עם תלמידי כיתה ב׳ שילוב..."
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 resize-none"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
                >
                  {error}
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">
                הפרטים נשמרים באופן מאובטח וגלויים אך ורק לך ולמנהל העל לצורך אימות והענקת הרשאת מורה.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                {existing && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    ביטול
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-55 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  שלח בקשה לאישור
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
