import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden md:inline' : ''}>התקן אפליקציה</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          }`}
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span className={compact ? 'hidden md:inline' : ''}>הוסף למסך הבית</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              dir="rtl"
              className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">התקנה ב-iPhone או iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="סגור"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                <img
                  src="./apple-touch-icon.png"
                  alt="מאמן תקשורת סמלים"
                  className="w-12 h-12 rounded-xl border border-slate-200 bg-white shrink-0"
                />
                <div className="text-xs text-slate-700 leading-relaxed">
                  הוסיפו את <strong>מאמן תקשורת סמלים</strong> למסך הבית לגישה מהירה במסך מלא.
                </div>
              </div>
              <ol className="text-xs sm:text-sm text-slate-700 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  לחצו על כפתור <strong>שיתוף</strong> בסרגל הדפדפן Safari.
                </li>
                <li>
                  גללו מטה ובחרו <strong>הוסף למסך הבית</strong> (Add to Home Screen).
                </li>
                <li>
                  לחצו <strong>הוסף</strong> בפינה העליונה.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                הבנתי
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
