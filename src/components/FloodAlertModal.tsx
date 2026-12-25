import { AlertTriangle, Clock, ShieldAlert, X } from 'lucide-react';
import { formatCountdown } from '../lib/antiFlood';

interface FloodAlertModalProps {
  open: boolean;
  kind: 'suspension' | 'gateway' | 'rate_limit';
  isStudent: boolean;
  reason: string;
  remainingMs: number;
  onClose: () => void;
}

export function FloodAlertModal({
  open,
  kind,
  isStudent,
  reason,
  remainingMs,
  onClose,
}: FloodAlertModalProps) {
  if (!open) return null;

  const isGateway = kind === 'gateway';
  const isSuspension = kind === 'suspension';

  const title = isGateway
    ? isStudent
      ? 'הַשִּׂיחָה נֶעֶצְרָה לִזְמַן קָצָר'
      : 'חסימת מבוא זמנית פעילה'
    : isSuspension
      ? isStudent
        ? 'רֶגַע של הַפְסָקָה — הַשְׁהָיָה לְדַקָּה'
        : 'המשתמש הושהה זמנית לדקה'
      : isStudent
        ? 'מַהֵר מִדַּי — נָא לְהַמְתִּין רֶגַע'
        : 'חריגה מקצב הבקשות המותר';

  const subtitle = isGateway
    ? isStudent
      ? 'נִשְׁלְחוּ הַרְבֵּה הוֹדָעוֹת בְּיַחַד. נִשְׁלְחָה הַתְרָאָה לַמּוֹרָה וְלַמְּנַהֵל.'
      : 'זוהתה הצפת בקשות החורגת מקיבולת הכיתה (עד 30 תלמידים). נשלחה התראה למורה ולמנהל העל.'
    : isSuspension
      ? isStudent
        ? 'זִהִינוּ הַרְבֵּה לְחִיצוֹת אוֹ אוֹתִיּוֹת חוֹזְרוֹת. הַמּוֹרָה קִבְּלָה הַתְרָאָה וְאֶפְשָׁר לְהַמְשִׁיךְ בְּעוֹד רֶגַע.'
        : 'זוהתה הצפה (רצף אותיות, אנטר מהיר או בקשות תכופות). נשלחה התראה למורה והאירוע תועד ביומן.'
      : isStudent
        ? 'אֶפְשָׁר לִשְׁלֹחַ הוֹדָעָה אַחַת כָּל 10 שְׁנִיּוֹת.'
        : 'מותר לשלוח בקשה אחת בלבד כל 10 שניות למשתמש.';

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="flood-alert-title"
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-rose-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#FDF2F4] border-b border-[#F2CFD7] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#EBC0CA] text-[#B3435E] flex items-center justify-center shrink-0">
              {isGateway ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="flood-alert-title"
                className="text-base font-bold text-[#5C1F2F] leading-snug"
              >
                {title}
              </h2>
              <p className="text-xs sm:text-sm text-[#5C1F2F]/90 mt-1 leading-relaxed">
                {subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור התראה"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#5C1F2F]/70 hover:bg-white/70 hover:text-[#5C1F2F] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {remainingMs > 0 && (
            <div className="rounded-2xl bg-[#FEFAEB] border border-[#F0E1AE] px-4 py-3 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#55420E]">
                <Clock className="w-4 h-4 text-[#A07A12]" />
                {isStudent ? 'אֶפְשָׁר לְהַמְשִׁיךְ בְּעוֹד:' : 'זמן המתנה נותר:'}
              </span>
              <span
                dir="ltr"
                className="text-lg font-mono font-bold text-[#55420E] tabular-nums"
              >
                {formatCountdown(remainingMs)}
              </span>
            </div>
          )}

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900">
              {isStudent ? 'סִבָּה: ' : 'פירוט האירוע: '}
            </span>
            {reason}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            >
              {isStudent ? 'הֵבַנְתִּי' : 'הבנתי'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
