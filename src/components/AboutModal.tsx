import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Lock,
  Mail,
  MessageSquarePlus,
  PenLine,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { stopSpeech } from '../hooks/useHebrewSpeech';
import { LicenseBadges } from './LicenseBadges';

interface AboutModalProps {
  open: boolean;
  isStudent?: boolean;
  onClose: () => void;
  onOpenGuide: () => void;
  onOpenFeedback?: () => void;
}

const DEVELOPER_EMAIL = 'zoharrb@gmail.com';

export function AboutModal({
  open,
  isStudent = false,
  onClose,
  onOpenGuide,
  onOpenFeedback,
}: AboutModalProps) {
  const [copied, setCopied] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      stopSpeech();
    }
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        stopSpeech();
      }
    };
  }, []);

  if (!open) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(DEVELOPER_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard unavailable in restricted browser contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./logo.png"
              alt="לוגו חברימ.ות"
              className="w-11 h-11 rounded-2xl border border-slate-200/90 bg-white p-0.5 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2
                id="about-modal-title"
                className="brand-wordmark text-base sm:text-xl font-bold text-slate-900 leading-tight"
              >
                {isStudent ? 'אוֹדוֹת — ' : 'אודות — '}חברימ<span className="text-[#2571AD]">.</span>ות
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isStudent
                  ? 'מְאַמֵּן תִּקְשׁוֹרֶת חֲלִיפִית · לְדַבֵּר בְּקַלּוּת בְּעֶזְרַת סְמָלִים וּמִלִּים'
                  : 'מאמן תקשורת חליפית · העקרונות החינוכיים ופרטי המפתח'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלון אודות"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto workspace-scroll space-y-5">
          {/* Core Mission */}
          <section className="space-y-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              {isStudent ? 'לָמָּה בָּנִינוּ אֶת הָאֲפְּלִיקַצְיָה?' : 'מהות האפליקציה'}
            </h3>
            {isStudent ? (
              <p className="text-[15px] text-slate-700 leading-relaxed">
                <strong>חברימ.ות</strong> (מְאַמֵּן תִּקְשׁוֹרֶת חֲלִיפִית) נִבְנָה כְּדֵי לַעֲזֹר לְךָ לְהַגִּיד מָה אַתָּה מַרְגִּישׁ,
                מָה אַתָּה צָרִיךְ וּמָה אַתָּה חוֹשֵׁב — גַּם אִם קָשֶׁה לְךָ לִכְתּוֹב. בָּחַרְנוּ סְמָלִים
                בְּרוּרִים, צְבָעִים נְעִימִים, מִלִּים מְנֻקָּדוֹת וְקוֹל בְּעִבְרִית כְּדֵי שֶׁכָּל שִׂיחָה תִּהְיֶה
                קַלָּה, בְּטוּחָה וְשְׂמֵחָה.
              </p>
            ) : (
              <p className="text-sm text-slate-700 leading-relaxed">
                <strong>חברימ.ות — מאמן תקשורת חליפית</strong> הוא מרחב תקשורת תומכת וחליפית (תת״ח) בעברית,
                המיועד לתלמידים המתקשים בכתיבה או בהבעה מילולית. האפליקציה מאפשרת לנהל שיחה בזמן
                אמת בין שני מחשבים או טאבלטים בסביבת בית הספר, תוך שילוב בין לוח סמלים צבעוני מאוזן,
                הקראה קולית, הקלדה חופשית וליווי מורה מתווך.
              </p>
            )}
          </section>

          {/* 3 Guiding Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#F0F7FC] border border-[#CFE3F3] p-3.5 space-y-1">
              <div className="text-xs font-bold text-[#173D5C] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#2571AD]" />
                {isStudent ? 'סְמָלִים וּמִלִּים' : 'חיבור סמל לטקסט'}
              </div>
              <p className="text-xs text-[#173D5C]/90 leading-relaxed">
                {isStudent
                  ? 'כָּל סֵמֶל מַרְאֶה תְּמוּנָה, צֶבַע וּמִלָּה מְנֻקֶּדֶת.'
                  : 'מפתח צבעים קבוע וצימוד תמונה–מילה–קול לבניית שפה.'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#EFF8F3] border border-[#C5E4D3] p-3.5 space-y-1">
              <div className="text-xs font-bold text-[#18442D] flex items-center gap-1.5">
                <PenLine className="w-4 h-4 text-[#2B8255]" />
                {isStudent ? 'דֶּרֶךְ לִכְתּוֹב' : 'גשר לעצמאות בכתיבה'}
              </div>
              <p className="text-xs text-[#18442D]/90 leading-relaxed">
                {isStudent
                  ? 'אֶפְשָׁר לְהַתְחִיל בִּסְמָלִים וְלִכְתּוֹב מִלִּים כְּשֶׁרוֹצִים.'
                  : 'הנגשה הדרגתית המעודדת הקלדה חופשית לתלמידים שמסוגלים.'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F1FC] border border-[#DDD2F2] p-3.5 space-y-1">
              <div className="text-xs font-bold text-[#3B266B] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#6847B0]" />
                {isStudent ? 'מָקוֹם בָּטוּחַ' : 'מוגנות ופרטיות'}
              </div>
              <p className="text-xs text-[#3B266B]/90 leading-relaxed">
                {isStudent
                  ? 'מוֹרָה מְאַשֶּׁרֶת אֶת הַשִּׂיחָה וְהַכֹּל נִמְחָק בַּסּוֹף.'
                  : 'אישור מורה, בקרת מילים, הצפנה מקצה לקצה ומחיקה בסגירה.'}
              </p>
            </div>
          </div>

          {/* Developer Card */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200/90 p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <Mail className="w-4 h-4 text-blue-600" />
              {isStudent ? 'פְּרָטֵי הַמְּפַתֵּחַ' : 'פרטי המפתח ויצירת קשר'}
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {isStudent
                ? 'יֵשׁ שְׁאֵלָה אוֹ רַעְיוֹן לְשִׁפּוּר? אֶפְשָׁר לִפְנוֹת עִם הַמּוֹרָה לַמְּפַתֵּחַ:'
                : 'לשאלות פדגוגיות, הצעות לשיפור, התאמת אוצר מילים או דיווח על תקלה ניתן לפנות ישירות למפתח:'}
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={`mailto:${DEVELOPER_EMAIL}`}
                dir="ltr"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-sm font-mono font-semibold text-blue-700 transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" />
                {DEVELOPER_EMAIL}
              </a>
              <button
                type="button"
                onClick={() => void handleCopyEmail()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    הועתק
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    העתק כתובת
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Copyright & License Symbols */}
          <LicenseBadges isStudent={isStudent} />

          {/* Subtle security note */}
          {!isStudent && (
            <div className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
              <span>
                ההודעות מוצפנות בדפדפן (AES-256-GCM) ונמחקות לצמיתות עם סגירת השיחה.
              </span>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F0F7FC] hover:bg-[#e3eff8] border border-[#CFE3F3] text-[#173D5C] text-xs font-semibold cursor-pointer transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {isStudent ? 'פְּתַח אֶת הַמַּדְרִיךְ' : 'פתח מדריך מלא'}
              </button>
              {!isStudent && onOpenFeedback && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EFF8F3] hover:bg-[#dff1e7] border border-[#C5E4D3] text-[#18442D] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-[#2B8255]" />
                  שליחת משוב
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {isStudent ? 'סְגֹר' : 'סגור'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
