import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogOut,
  PowerOff,
  ScrollText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { stopSpeech } from '../hooks/useHebrewSpeech';
import { LicenseBadges } from './LicenseBadges';

export const TERMS_VERSION = '2026-12-v1';

export function getTermsStorageKey(uid: string, role: string): string {
  return `kesher_terms_accepted_${TERMS_VERSION}_${role}_${uid}`;
}

export function hasAcceptedTerms(uid: string, role: string): boolean {
  try {
    return localStorage.getItem(getTermsStorageKey(uid, role)) === '1';
  } catch {
    return false;
  }
}

export function markTermsAccepted(uid: string, role: string): void {
  try {
    localStorage.setItem(getTermsStorageKey(uid, role), '1');
  } catch {
    // Ignore restricted storage errors
  }
}

interface TermsOfUseModalProps {
  open: boolean;
  mode: 'gate' | 'view';
  isStaff: boolean;
  preferTeacher?: boolean;
  displayName?: string;
  onAccept?: () => void;
  onDecline?: () => void;
  onClose?: () => void;
}

export function TermsOfUseModal({
  open,
  mode,
  isStaff,
  preferTeacher = false,
  displayName,
  onAccept,
  onDecline,
  onClose,
}: TermsOfUseModalProps) {
  const defaultAudience: 'teacher' | 'student' =
    isStaff || preferTeacher ? 'teacher' : 'student';
  const [checked, setChecked] = useState(false);
  const [viewTab, setViewTab] = useState<'teacher' | 'student'>(defaultAudience);
  const [gateAudience, setGateAudience] = useState<'teacher' | 'student'>(defaultAudience);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      setChecked(false);
      const nextAudience = isStaff || preferTeacher ? 'teacher' : 'student';
      setViewTab(nextAudience);
      setGateAudience(nextAudience);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      stopSpeech();
    }
  }, [open, isStaff, preferTeacher]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        stopSpeech();
      }
    };
  }, []);

  useEffect(() => {
    if (!open || mode !== 'view' || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, onClose]);

  if (!open) return null;

  const showingStudent =
    mode === 'gate'
      ? isStaff
        ? false
        : gateAudience === 'student'
      : viewTab === 'student';

  return (
    <div
      className={`${
        mode === 'gate'
          ? 'min-h-screen bg-[#f6f8fb] flex items-center justify-center p-3 sm:p-6'
          : 'fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5'
      }`}
      onClick={mode === 'view' ? onClose : undefined}
      role={mode === 'view' ? 'dialog' : undefined}
      aria-modal={mode === 'view' ? 'true' : undefined}
      aria-labelledby="terms-modal-title"
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className={`bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl flex flex-col overflow-hidden ${
          mode === 'view' ? 'max-h-[90vh]' : 'max-h-[92vh]'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center shrink-0">
              <ScrollText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1
                id="terms-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 leading-tight"
              >
                {showingStudent
                  ? 'תְּנָאֵי שִׁמּוּשׁ וְשִׂיחָה בְּטוּחָה'
                  : 'תנאי שימוש, סייגים ואחריות למורה'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {showingStudent
                  ? 'כְּלָלִים פְּשׁוּטִים לִפְנֵי שֶׁמַּתְחִילִים לְדַבֵּר'
                  : `גרסה ${TERMS_VERSION}${displayName ? ` · עבור ${displayName}` : ''}`}
              </p>
            </div>
          </div>

          {mode === 'view' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור תנאי שימוש"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tab switcher in view mode, and subtle educator switch in gate mode for not-yet-approved teachers */}
        {mode === 'view' ? (
          <div className="px-5 pt-3 pb-2 border-b border-slate-100 bg-slate-50/70">
            <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setViewTab('teacher')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewTab === 'teacher'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                תנאי שימוש למורה
              </button>
              <button
                type="button"
                onClick={() => setViewTab('student')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewTab === 'student'
                    ? 'bg-white text-[#173D5C] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isStaff ? 'כללים לתלמיד' : 'כְּלָלִים לַתַּלְמִיד'}
              </button>
            </div>
          </div>
        ) : (
          !isStaff && (
            <div className="px-5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 font-medium">
                {gateAudience === 'teacher'
                  ? 'תצוגת תנאי שימוש למורה / צוות חינוכי (ללא ניקוד)'
                  : 'מוצגים כללים מנוקדים לתלמידים'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setChecked(false);
                  setGateAudience((prev) => (prev === 'teacher' ? 'student' : 'teacher'));
                }}
                className="text-blue-700 hover:text-blue-900 font-semibold underline cursor-pointer shrink-0"
              >
                {gateAudience === 'teacher'
                  ? 'עבור לכללים לתלמיד'
                  : 'מורה? הצג תנאי שימוש למורה'}
              </button>
            </div>
          )
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto workspace-scroll p-5 sm:p-6 space-y-4">
          {showingStudent ? (
            <>
              {/* Highlighted Teacher-Close Rule for Students */}
              <div className="rounded-2xl bg-[#FDF2F4] border border-[#F2CFD7] p-4 flex items-start gap-3">
                <PowerOff className="w-5 h-5 text-[#B3435E] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm sm:text-base font-bold text-[#5C1F2F]">
                    כְּשֶׁהַמּוֹרָה סוֹגֶרֶת אֶת הַמַּסָּךְ — הַשִּׂיחָה מִסְתַּיֶּמֶת!
                  </div>
                  <p className="text-[14px] sm:text-[15px] text-[#5C1F2F]/90 leading-relaxed">
                    הַמּוֹרָה שׁוֹמֶרֶת עַל הַשִּׂיחָה. בְּרֶגַע שֶׁהִיא סוֹגֶרֶת אֶת הָאֲפְּלִיקַצְיָה,
                    הַשִּׂיחָה נִגְמֶרֶת וְכָל הַהוֹדָעוֹת נִמְחָקוֹת.
                  </p>
                </div>
              </div>

              <ul className="space-y-2.5 text-[15px] text-slate-800 leading-relaxed">
                <li className="rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] px-4 py-3 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#2571AD] shrink-0 mt-0.5" />
                  <span>
                    <strong>כָּבוֹד וְשָׂפָה טוֹבָה:</strong> מְדַבְּרִים בְּנִמּוּס וּלְלֹא מִלִּים פּוֹגְעוֹת.
                  </span>
                </li>
                <li className="rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] px-4 py-3 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#2B8255] shrink-0 mt-0.5" />
                  <span>
                    <strong>אִשּׁוּר מוֹרָה:</strong> שִׂיחָה נִפְתַּחַת רַק אַחֲרֵי שֶׁמּוֹרָה מְאַשֶּׁרֶת אוֹתָהּ.
                  </span>
                </li>
                <li className="rounded-xl bg-[#FEFAEB] border border-[#F0E1AE] px-4 py-3 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#A07A12] shrink-0 mt-0.5" />
                  <span>
                    <strong>שְׁמִירָה עַל פְּרָטִיּוּת:</strong> לֹא מְשַׁתְּפִים קוֹד חֶדֶר עִם מִי שֶׁלֹּא מֻזְמָן.
                  </span>
                </li>
                <li className="rounded-xl bg-[#F5F1FC] border border-[#DDD2F2] px-4 py-3 flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#6847B0] shrink-0 mt-0.5" />
                  <span>
                    <strong>קוֹרְאִים לְעֶזְרָה:</strong> אִם מַשֶּׁהוּ לֹא נָעִים אוֹ מַפְרִיעַ — אוֹמְרִים מִיָּד לַמּוֹרָה.
                  </span>
                </li>
              </ul>

              <LicenseBadges compact isStudent />
            </>
          ) : (
            <>
              {/* CRITICAL HIGHLIGHT: Conversation ends when teacher closes interface */}
              <div className="rounded-2xl bg-[#FDF2F4] border-2 border-[#E3A6B4] p-4 sm:p-5 flex items-start gap-3">
                <PowerOff className="w-6 h-6 text-[#B3435E] shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h2 className="text-sm sm:text-base font-bold text-[#5C1F2F]">
                    הדגשה חשובה: השיחה מסתיימת כאשר המורה סוגר את הממשק
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5C1F2F]/95 leading-relaxed">
                    <strong>נוכחות המורה חיונית לקיום השיחה:</strong> ברגע שהמורה סוגר את חלון
                    האפליקציה, את הלשונית בדפדפן או מתנתק מהחשבון —{' '}
                    <strong>השיחה תסתיים והתוכן יימחק לצמיתות</strong>. באחריות המורה ללחוץ
                    באופן יזום על ״סגור ומחק שיחה״ לפני סגירת הממשק, כדי להבטיח מחיקה מלאה
                    ומיידית גם במקרה של סגירת דפדפן פתאומית.
                  </p>
                </div>
              </div>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2571AD]" />
                  1. פתיחת שיחות ואישור מקדים
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  כל שיחה בין תלמידים נפתחת אך ורק לאחר אישור מורה מפורש. המורה מתחייב/ת לאשר
                  שיחות למטרות חינוכיות ותקשורתיות ברורות בלבד, לאחר אימות זהות המשתתפים, ולא
                  להעביר קודי חדר או קישורי הזמנה לגורמים שאינם מורשים בארגון (
                  <span dir="ltr" className="font-mono">@edu-haifa.org</span> /{' '}
                  <span dir="ltr" className="font-mono">@edu-haifa.org.il</span>).
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#A07A12]" />
                  2. בקרה, תיווך ואחריות חינוכית
                </h3>
                <ul className="space-y-1.5 pr-4 list-disc text-xs sm:text-sm text-slate-700 leading-relaxed">
                  <li>
                    מנגנון סינון המילים הפוגעניות או האלימות הוא{' '}
                    <strong>כלי עזר טכנולוגי בלבד</strong> ואינו מחליף פיקוח והשגחה אנושית של
                    המורה.
                  </li>
                  <li>
                    המערכת עשויה שלא לזהות שגיאות כתיב מכוונות, סלנג חדש, רמיזות, הומור פוגעני או
                    ניסוחים דו-משמעיים. האחריות לפיקוח על אקלים השיח, לתיווך רגשי-חברתי ולטיפול
                    באירוע חריג חלה באופן מלא על הצוות החינוכי.
                  </li>
                  <li>
                    תפקיד המורה כולל תיווך של הקשר בין הסמלים לטקסט הכתוב ועידוד כתיבה עצמאית
                    לתלמידים שמסוגלים לכך, בהתאם ליכולת ולצרכים הרגשיים של כל תלמיד.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  3. פרטיות, הצפנה ואי-שמירת תוכן
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  ההודעות מוצפנות מקצה לקצה בדפדפן ואינן נשמרות לאחר סגירת השיחה. בעת זיהוי מילה
                  חסומה נשמרת התראה קצרה לצוות לצורך בירור חינוכי בלבד. באחריות המורה להימנע
                  מצילום מסך או מהעתקה חיצונית של שיחות אישיות ושל פרטי תלמידים, ולנהוג בהתאם
                  לנהלי הפרטיות של מוסד החינוך והמשרד.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  4. סייגי אחריות ושירות טכנולוגי
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  האפליקציה מסופקת כפי שהיא (AS IS) לשימוש חינוכי לא מסחרי. מפתח האפליקציה אינו
                  אחראי לנזק ישיר או עקיף הנובע מתקלות תקשורת, ניתוקי רשת מקומית, חסימות חומת
                  אש, שימוש בלתי מורשה או הסתמכות בלעדית על מסנן המילים האוטומטי. באחריות המורה
                  והנהלת בית הספר להבטיח גיבוי והשגחה מתאימה בזמן השימוש.
                </p>
              </section>

              <LicenseBadges compact />
            </>
          )}
        </div>

        {/* Footer / Acceptance Bar */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/70">
          {mode === 'gate' ? (
            <div className="space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-blue-600 rounded shrink-0"
                />
                <span
                  className={`leading-relaxed font-semibold text-slate-800 ${
                    showingStudent ? 'text-sm' : 'text-xs sm:text-sm'
                  }`}
                >
                  {showingStudent
                    ? 'קָרָאתִי וַאֲנִי מַסְכִּים לְדַבֵּר בְּכָבוֹד, וְיוֹדֵעַ שֶׁהַשִּׂיחָה מִסְתַּיֶּמֶת כְּשֶׁהַמּוֹרָה סוֹגֶרֶת.'
                    : 'קראתי את תנאי השימוש, הסייגים ותחומי האחריות למורה. אני מאשר/ת כי ידוע לי שהשיחה מסתיימת ונמחקת עם סגירת הממשק, וכי באחריותי לפקח ולתווך את פתיחת השיחות ומהלכן.'}
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {onDecline && (
                  <button
                    type="button"
                    onClick={onDecline}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {showingStudent ? 'יְצִיאָה' : 'לא מאשר/ת — התנתק'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!checked}
                  onClick={onAccept}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {showingStudent ? 'אֲנִי מַסְכִּים — הַתְחֵל' : 'אני מאשר/ת ומסכים/ה לתנאי השימוש'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {showingStudent ? 'סְגֹר' : 'סגור'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
