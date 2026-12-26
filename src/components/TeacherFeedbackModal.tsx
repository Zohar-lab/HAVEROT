import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  Star,
  X,
} from 'lucide-react';
import { LIMITS } from '../lib/validation';
import { isStaffRole, submitTeacherFeedback } from '../lib/workspaceService';
import type { FeedbackCategory, FeedbackSource, UserProfile } from '../types';

export const FEEDBACK_CATEGORIES: { id: FeedbackCategory; label: string }[] = [
  { id: 'idea', label: 'הצעה לשיפור' },
  { id: 'pedagogy', label: 'רעיון פדגוגי' },
  { id: 'symbols', label: 'בקשת סמלים' },
  { id: 'bug', label: 'דיווח על תקלה' },
  { id: 'other', label: 'אחר' },
];

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  idea: 'הצעה לשיפור',
  pedagogy: 'רעיון פדגוגי',
  symbols: 'בקשת סמלים',
  bug: 'דיווח על תקלה',
  other: 'אחר',
};

export const FEEDBACK_SOURCE_LABELS: Record<FeedbackSource, string> = {
  about: 'מדף אודות',
  guide: 'מהמדריך',
  workspace: 'מהממשק',
};

interface TeacherFeedbackModalProps {
  open: boolean;
  me: UserProfile;
  source: FeedbackSource;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function TeacherFeedbackModal({
  open,
  me,
  source,
  onClose,
  onSubmitted,
}: TeacherFeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('idea');
  const [rating, setRating] = useState<number>(0);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const isStaff = isStaffRole(me.role);

  useEffect(() => {
    if (open) {
      setCategory('idea');
      setRating(0);
      setSubject('');
      setMessage('');
      setError(null);
      setSubmitted(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isStaff) return;

    setSubmitting(true);
    setError(null);
    try {
      await submitTeacherFeedback(me, {
        category,
        rating,
        subject,
        message,
        source,
      });
      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'לא ניתן היה לשלוח את המשוב כרגע.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-feedback-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="teacher-feedback-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                משוב למפתח (מורים וצוות חינוכי)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                המשוב נשמר במסוף הניהול עבור המפתח (zoharrb@gmail.com)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור טופס משוב"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto workspace-scroll">
          {!isStaff ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                טופס המשוב מיועד למורים ולצוות חינוכי מורשה בלבד.
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                אם יש לך הצעה או בקשה לשיפור, אפשר לספר למורה והיא תשלח את המשוב דרך החשבון שלה.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                סגור
              </button>
            </div>
          ) : submitted ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                תודה! המשוב נשלח למסוף הניהול
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                המשוב שלך נקלט ויוצג בפני מנהל העל לצורך בדיקה ושיפור מתמיד של האפליקציה.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                סגור
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
                >
                  {error}
                </div>
              )}

              {/* Category selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">סוג המשוב</label>
                <div className="flex flex-wrap gap-1.5">
                  {FEEDBACK_CATEGORIES.map((item) => {
                    const active = category === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#F0F7FC] border-[#2571AD] text-[#173D5C]'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional rating */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">שביעות רצון כללית (אופציונלי)</span>
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => setRating(0)}
                      className="text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      נקה דירוג
                    </button>
                  )}
                </div>
                <div className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`דירוג ${star} מתוך 5`}
                      className="p-1 cursor-pointer transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= rating
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <label htmlFor="feedback-subject" className="text-xs font-bold text-slate-700 block">
                  נושא המשוב *
                </label>
                <input
                  id="feedback-subject"
                  type="text"
                  required
                  minLength={2}
                  maxLength={LIMITS.FEEDBACK_SUBJECT_MAX}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="למשל: הוספת סמלים לשיעור מדעים"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              {/* Message */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="feedback-message" className="text-xs font-bold text-slate-700">
                    פירוט המשוב *
                  </label>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {message.length}/{LIMITS.FEEDBACK_MESSAGE_MAX}
                  </span>
                </div>
                <textarea
                  id="feedback-message"
                  required
                  minLength={5}
                  maxLength={LIMITS.FEEDBACK_MESSAGE_MAX}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="כתבו כאן הערות, רעיונות לשיפור, סמלים חסרים או דיווח על בעיה..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500 resize-y"
                />
              </div>

              <div className="text-[11px] text-slate-500 leading-relaxed flex flex-wrap items-center justify-between gap-2">
                <span>
                  נשלח בשם: <strong className="text-slate-700">{me.displayName}</strong>{' '}
                  (<span dir="ltr" className="font-mono">@{me.orgHandle}</span>) · מקור:{' '}
                  {FEEDBACK_SOURCE_LABELS[source]}
                </span>
                <a
                  href="mailto:zoharrb@gmail.com?subject=%D7%9E%D7%A9%D7%95%D7%91%20%D7%9E%D7%9E%D7%95%D7%A8%D7%94%20-%20%D7%9E%D7%90%D7%9E%D7%9F%20%D7%AA%D7%A7%D7%A9%D7%95%D7%A8%D7%AA%20%D7%A1%D7%9E%D7%9C%D7%99%D7%9D"
                  dir="ltr"
                  className="font-mono font-semibold text-blue-700 hover:underline shrink-0"
                >
                  zoharrb@gmail.com
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                >
                  ביטול
                </button>
                <button
                  type="submit"
                  disabled={submitting || subject.trim().length < 2 || message.trim().length < 5}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2B8255] hover:bg-[#236a45] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  שלח משוב
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
