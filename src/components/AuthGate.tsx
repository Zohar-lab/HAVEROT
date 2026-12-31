import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  HeartHandshake,
  LogOut,
  MessageSquare,
  PenLine,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Volume2,
  Wifi,
} from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AacPictogram } from './AacPictogram';
import { AboutModal } from './AboutModal';
import { HelpGuideModal } from './HelpGuideModal';
import { InfoHelpButton } from './InfoHelpButton';
import { LicenseBadges } from './LicenseBadges';
import { HomeShortcutModal } from './PWAInstallButton';
import { TermsOfUseModal } from './TermsOfUseModal';

interface AuthGateProps {
  mode: 'signin' | 'denied';
  deniedEmail?: string | null;
  authBusy: boolean;
  authError: string | null;
  conversationEnabled?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenPractice?: () => void;
  onOpenDemo?: () => void;
  onRequestTeacherAccess?: () => void;
}

const PREVIEW_SYMBOLS = [
  {
    iconId: 'gesture_wave',
    word: 'שלום',
    card: 'bg-[#FEFAEB] border-[#F0E1AE] text-[#55420E]',
    icon: 'text-[#A07A12]',
  },
  {
    iconId: 'face_happy',
    word: 'שמח',
    card: 'bg-[#F0F7FC] border-[#CFE3F3] text-[#173D5C]',
    icon: 'text-[#2571AD]',
  },
  {
    iconId: 'play',
    word: 'לשחק',
    card: 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]',
    icon: 'text-[#2B8255]',
  },
  {
    iconId: 'help_hand',
    word: 'עזרה',
    card: 'bg-[#FDF2F4] border-[#F2CFD7] text-[#5C1F2F]',
    icon: 'text-[#B3435E]',
  },
  {
    iconId: 'understood',
    word: 'הבנתי',
    card: 'bg-[#FEF5EE] border-[#F4D6BE] text-[#5E2F12]',
    icon: 'text-[#C05E22]',
  },
  {
    iconId: 'what',
    word: 'מה',
    card: 'bg-[#F5F1FC] border-[#DDD2F2] text-[#3B266B]',
    icon: 'text-[#6847B0]',
  },
];

export function AuthGate({
  mode,
  deniedEmail,
  authBusy,
  authError,
  conversationEnabled = false,
  onSignIn,
  onSignOut,
  onOpenPractice,
  onOpenDemo,
  onRequestTeacherAccess,
}: AuthGateProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTopic, setHelpTopic] = useState<HelpTopicId | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const { isInstallable, isInstalled, deviceType, install } = usePWAInstall();
  const { isEssential } = useDeviceProfile();

  const openHelp = (topic?: HelpTopicId) => {
    setHelpTopic(topic ?? null);
    setHelpOpen(true);
  };

  return (
    <div dir="rtl" className="min-h-[100dvh] bg-[#f6f8fb] flex flex-col pb-[env(safe-area-inset-bottom)]">
      {/* Clean modern top bar */}
      <header className="bg-white border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
        <div className={`max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6 ${isEssential ? 'h-12' : 'h-14 sm:h-16'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200/80 bg-white object-contain shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <span className="brand-wordmark block text-base sm:text-xl font-bold text-slate-900 truncate whitespace-nowrap leading-none">
                חברימ<span className="text-[#2571AD]">.</span>ות
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-slate-500 truncate whitespace-nowrap mt-0.5">
                מאמן תקשורת חליפית
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {onOpenDemo && (
              <button
                type="button"
                onClick={onOpenDemo}
                aria-label="הדגמה"
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#18442D] bg-[#EFF8F3] hover:bg-[#dff2e7] rounded-xl border border-[#C5E4D3] transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#2B8255] shrink-0" />
                <span>הדגמה</span>
              </button>
            )}
            {onOpenPractice && (
              <button
                type="button"
                onClick={onOpenPractice}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <PenLine className="w-3.5 h-3.5 text-[#2B8255]" />
                <span>אימון חופשי</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openHelp('getting-started')}
              aria-label="מדריך"
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="hidden sm:inline">מדריך</span>
            </button>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              aria-label="אודות"
              className="hidden min-[380px]:inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-[#2B8255] shrink-0" />
              <span className="hidden sm:inline">אודות</span>
            </button>
            <button
              type="button"
              onClick={mode === 'denied' ? onSignOut : onSignIn}
              disabled={authBusy}
              className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {mode === 'denied' ? 'החלף' : 'כניסה'}
            </button>
          </div>
        </div>
      </header>

      {/* Balanced 2-column modern gateway */}
      <main className={`flex-1 flex items-center px-4 sm:px-6 ${isEssential ? 'py-4' : 'py-8 sm:py-12 lg:py-20'}`}>
        <div className={`max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 items-stretch ${isEssential ? 'gap-5' : 'gap-8 sm:gap-12 lg:gap-16'}`}>
          <div className="lg:col-span-6 flex flex-col justify-center">
            {mode === 'denied' ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                <div className="text-xs font-semibold text-rose-700 mb-2">
                  גישה מוגבלת לחשבונות הארגון
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-3">
                  נדרש חשבון רשום ומאומת בדפדפן
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                  התחברתם באמצעות{' '}
                  <span className="font-mono text-slate-900 inline-block" dir="ltr">
                    {deniedEmail || 'חשבון לא מזוהה'}
                  </span>
                  . נא להתחבר באמצעות חשבון רשום בדפדפן עם כתובת אימייל מאומתת. כל התקשורת מוגבלת למשתמשים באותו דומיין בלבד.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authBusy}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    בחר חשבון רשום בדפדפן
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    disabled={authBusy}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    התנתק
                  </button>
                  {onOpenDemo && (
                    <button
                      type="button"
                      onClick={onOpenDemo}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#EFF8F3] hover:bg-[#dff2e7] border border-[#C5E4D3] text-[#18442D] text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-[#2B8255]" />
                      הדגמה מהירה (שיח סמלים)
                    </button>
                  )}
                  {onOpenPractice && (
                    <button
                      type="button"
                      onClick={onOpenPractice}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <PenLine className="w-4 h-4 text-[#2B8255]" />
                      מסך אימון חופשי
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className={isEssential ? 'mb-2.5 flex items-center gap-3' : 'mb-4'}>
                  <img
                    src="./logo.png"
                    alt="לוגו חברימ.ות"
                    className={`${
                      isEssential
                        ? 'w-14 h-14 rounded-2xl p-1'
                        : 'w-24 h-24 sm:w-28 sm:h-28 rounded-3xl p-1.5'
                    } bg-white border border-slate-200/90 shadow-[0_6px_20px_rgba(37,99,235,0.08)] object-contain shrink-0`}
                  />
                  {isEssential && (
                    <div className="min-w-0">
                      <h1 className="brand-wordmark text-3xl font-bold text-slate-900 leading-none">
                        חברימ<span className="text-[#2571AD]">.</span>ות
                      </h1>
                      <p className="brand-wordmark text-base font-semibold text-[#2571AD] mt-1">
                        מאמן תקשורת חליפית
                      </p>
                    </div>
                  )}
                </div>
                {!isEssential && (
                  <>
                    <p className="text-xs sm:text-sm font-semibold text-blue-600 mb-2">
                      תקשורת תומכת וחליפית · הפרדה לפי דומיין
                    </p>
                    <h1 className="brand-wordmark text-4xl sm:text-5xl lg:text-[3.5rem] font-bold text-slate-900 leading-[1.08] mb-2">
                      חברימ<span className="text-[#2571AD]">.</span>ות
                    </h1>
                    <p className="brand-wordmark text-lg sm:text-2xl font-semibold text-[#2571AD] mb-4 sm:mb-5">
                      מאמן תקשורת חליפית
                    </p>
                  </>
                )}
                <p className={`${isEssential ? 'text-xs mb-4' : 'text-sm sm:text-base mb-6 sm:mb-8'} text-slate-600 leading-relaxed max-w-xl`}>
                  מרחב שיחה בעברית המאפשר לתלמידים שמתקשים בכתיבה להביע רגשות, צרכים ורעיונות בעזרת משפחות סמלים ברורות, הקראה קולית וחיבור מהיר לחדר משותף עם מורה או חבר ממחשב אחר.
                </p>

                <div className={`flex flex-col sm:flex-row sm:flex-wrap sm:items-center ${isEssential ? 'gap-2 mb-3' : 'gap-3 mb-4'}`}>
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={authBusy}
                    className="inline-flex items-center justify-center gap-3 px-6 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm sm:text-base font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {authBusy ? 'מתחבר לחשבון...' : 'כניסה עם חשבון רשום בדפדפן'}
                  </button>
                  {onOpenDemo && (
                    <button
                      type="button"
                      onClick={onOpenDemo}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#EFF8F3] hover:bg-[#dff2e7] border border-[#C5E4D3] text-[#18442D] text-sm sm:text-base font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-[#2B8255] shrink-0" />
                      הדגמה מהירה (שיח סמלים)
                    </button>
                  )}
                  {onOpenPractice && (
                    <button
                      type="button"
                      onClick={onOpenPractice}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <PenLine className="w-4 h-4 text-[#2B8255] shrink-0" />
                      אימון חופשי
                    </button>
                  )}
                  {onRequestTeacherAccess && (
                    <button
                      type="button"
                      onClick={onRequestTeacherAccess}
                      disabled={authBusy}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#2B8255]" />
                      בקשת הצטרפות לצוות ומאגר
                    </button>
                  )}
                </div>

                {!isInstalled && (
                  <div className="mb-6 sm:mb-8">
                    <button
                      type="button"
                      onClick={() => setShortcutOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-blue-700 hover:text-blue-800 underline underline-offset-4 decoration-blue-300 hover:decoration-blue-600 transition-colors cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>הוספת קיצור דרך למסך הבית (מחשב, נייד ו-iPhone)</span>
                    </button>
                  </div>
                )}

                {authError && (
                  <p role="alert" className="text-sm font-medium text-rose-700 mb-6">
                    {authError}
                  </p>
                )}

                <div className={`${isEssential ? 'hidden' : 'grid'} pt-6 border-t border-slate-200/80 grid-cols-1 sm:grid-cols-3 gap-6 text-sm`}>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-[#2B8255]" />
                      <span>הקראה קולית</span>
                      <InfoHelpButton topicId="speech" onOpenHelp={openHelp} label="הסבר על הקראה קולית" />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      הקראה ברורה בעברית לכל סמל, צירוף מילים והודעה.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Wifi className="w-4 h-4 text-[#2571AD]" />
                      <span>רשת מקומית</span>
                      <InfoHelpButton topicId="connect-room" onOpenHelp={openHelp} label="הסבר על פתיחת שיחה וחיבור בקוד" />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      צימוד פשוט בקוד חדר קצר או קישור שיתוף.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#6847B0]" />
                      <span>הפרדה ופרטיות</span>
                      <InfoHelpButton topicId="encryption" onOpenHelp={openHelp} label="הסבר על אבטחה ופרטיות" />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      כניסה לכל דומיין מאומת, ותקשורת מאובטחת באותו דומיין בלבד.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Calm Balanced Vector Symbol Preview */}
          <div className="lg:col-span-6 flex items-stretch">
            <div className="w-full bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-4 border-b border-slate-100">
                <span className="font-medium">דוגמת לוח סמלים מאוזן</span>
                <span>מפתח צבעים · 8 קטגוריות</span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {PREVIEW_SYMBOLS.map((sym) => (
                  <div
                    key={sym.word}
                    className={`${sym.card} border rounded-2xl p-4 flex flex-col items-center justify-center gap-2.5`}
                  >
                    <span
                      className={`w-11 h-11 rounded-xl bg-white/80 flex items-center justify-center ${sym.icon}`}
                      aria-hidden="true"
                    >
                      <AacPictogram iconId={sym.iconId} className="w-7 h-7" />
                    </span>
                    <span className="text-sm font-semibold">{sym.word}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-4 border-t border-slate-100">
                <div className="flex justify-start">
                  <div className="bg-[#FAFBFD] border border-slate-200 rounded-2xl px-3.5 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-800">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FEFAEB] border border-[#F0E1AE] text-[#55420E] font-semibold">
                      <AacPictogram iconId="gesture_wave" className="w-3.5 h-3.5 text-[#A07A12]" />
                      שלום
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EFF8F3] border border-[#C5E4D3] text-[#18442D] font-semibold">
                      <AacPictogram iconId="play" className="w-3.5 h-3.5 text-[#2B8255]" />
                      לשחק
                    </span>
                  </div>
                </div>
                <div className="flex justify-end">
                  <div className="bg-[#FAFBFD] border border-blue-200/80 rounded-2xl px-3.5 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-800">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F5F1FC] border border-[#DDD2F2] text-[#3B266B] font-semibold">
                      <AacPictogram iconId="yes" className="w-3.5 h-3.5 text-[#6847B0]" />
                      כן
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F0F7FC] border border-[#CFE3F3] text-[#173D5C] font-semibold">
                      <AacPictogram iconId="face_happy" className="w-3.5 h-3.5 text-[#2571AD]" />
                      שמח
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-500">
          <LicenseBadges compact />
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {onOpenDemo && (
              <>
                <button
                  type="button"
                  onClick={onOpenDemo}
                  className="hover:text-[#18442D] font-semibold text-[#2B8255] cursor-pointer"
                >
                  הדגמה מהירה (שיח סמלים)
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            {onOpenPractice && (
              <>
                <button
                  type="button"
                  onClick={onOpenPractice}
                  className="hover:text-[#18442D] font-semibold text-[#2B8255] cursor-pointer"
                >
                  מסך אימון חופשי
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            {onRequestTeacherAccess && (
              <>
                <button
                  type="button"
                  onClick={onRequestTeacherAccess}
                  className="hover:text-[#18442D] font-semibold text-[#2B8255] cursor-pointer"
                >
                  בקשת הצטרפות לצוות ומאגר
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            <button
              type="button"
              onClick={() => openHelp('getting-started')}
              className="hover:text-blue-700 font-medium cursor-pointer"
            >
              מדריך שימוש
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="hover:text-blue-700 font-medium cursor-pointer"
            >
              אודות ופרטי מפתח
            </button>
            <span aria-hidden="true">·</span>
            {!isInstalled && (
              <>
                <button
                  type="button"
                  onClick={() => setShortcutOpen(true)}
                  className="hover:text-blue-700 font-medium cursor-pointer"
                >
                  קיצור דרך למסך הבית
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="hover:text-blue-700 font-medium cursor-pointer"
            >
              תנאי שימוש
            </button>
          </div>
        </div>
      </footer>

      <HelpGuideModal
        open={helpOpen}
        defaultAudience="teacher"
        initialTopicId={helpTopic}
        conversationEnabled={conversationEnabled}
        onClose={() => setHelpOpen(false)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onOpenGuide={() => openHelp('getting-started')}
      />

      <TermsOfUseModal
        open={termsOpen}
        mode="view"
        isStaff
        onClose={() => setTermsOpen(false)}
      />

      <HomeShortcutModal
        open={shortcutOpen}
        onClose={() => setShortcutOpen(false)}
        initialTab={deviceType}
        isInstallable={isInstallable}
        onInstall={install}
      />
    </div>
  );
}
