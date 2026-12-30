import { useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';

interface SafeExitButtonProps {
  isStudent: boolean;
  canEndAndWipe?: boolean;
  onLeave: () => void;
  onEndAndWipe?: () => void;
  useNiqqud?: boolean;
}

export function SafeExitButton({
  isStudent,
  canEndAndWipe = false,
  onLeave,
  onEndAndWipe,
  useNiqqud = false,
}: SafeExitButtonProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        aria-label={canEndAndWipe ? 'יציאה או סיום שיחה' : 'יציאה מהשיחה'}
        className="inline-flex items-center justify-center gap-1 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
      >
        <LogOut className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {useNiqqud ? 'יְצִיאָה' : 'יציאה'}
        </span>
      </button>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="אישור יציאה מהשיחה"
            className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900">
                {isStudent && useNiqqud ? 'לָצֵאת מֵהַשִּׂיחָה?' : 'לצאת מהשיחה?'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {canEndAndWipe
                  ? 'בחרו אם לעזוב רק את התצוגה שלכם או לסיים ולמחוק את השיחה לכולם.'
                  : 'כדי למנוע ניתוק בטעות, אשרו אם ברצונכם לצאת מהשיחה.'}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onLeave();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{canEndAndWipe ? 'צא מהתצוגה (השיחה נשארת פתוחה)' : 'צא מהשיחה'}</span>
              </button>

              {canEndAndWipe && onEndAndWipe && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    onEndAndWipe();
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>סיים ומחק לכולם</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
              >
                {isStudent && useNiqqud ? 'הַמְשֵׁךְ בַּשִּׂיחָה' : 'המשך בשיחה'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
