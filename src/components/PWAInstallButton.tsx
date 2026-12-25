import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall, type DevicePlatform } from '../hooks/usePWAInstall';

interface HomeShortcutModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: DevicePlatform;
  isInstallable: boolean;
  onInstall: () => Promise<boolean>;
}

const PLATFORM_TABS: Array<{ id: DevicePlatform; label: string }> = [
  { id: 'desktop', label: 'מחשב' },
  { id: 'android', label: 'נייד (Android)' },
  { id: 'ios', label: 'iPhone / iPad' },
];

export function HomeShortcutModal({
  open,
  onClose,
  initialTab = 'desktop',
  isInstallable,
  onInstall,
}: HomeShortcutModalProps) {
  const [activeTab, setActiveTab] = useState<DevicePlatform>(initialTab);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setCopied(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const appUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const handleDirectInstall = async () => {
    const installed = await onInstall();
    if (installed) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcut-modal-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./apple-touch-icon.png"
              alt="מאמן תקשורת סמלים"
              className="w-10 h-10 rounded-xl border border-slate-200 bg-white shrink-0"
            />
            <div className="min-w-0">
              <h3 id="shortcut-modal-title" className="text-base font-bold text-slate-900 truncate">
                הוספת קיצור דרך למסך הבית
              </h3>
              <p className="text-xs text-slate-500">פתיחה מהירה כמו אפליקציה בכל מכשיר</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Device platform tabs */}
          <div
            role="tablist"
            aria-label="בחירת סוג מכשיר"
            className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl"
          >
            {PLATFORM_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selected
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.id === 'desktop' ? (
                    <Monitor className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Native one-click install CTA when browser supports beforeinstallprompt */}
          {isInstallable && activeTab !== 'ios' && (
            <button
              type="button"
              onClick={() => void handleDirectInstall()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {activeTab === 'desktop' ? 'התקן קיצור דרך בלחיצה אחת' : 'הוסף למסך הבית בלחיצה אחת'}
            </button>
          )}

          {/* Desktop instructions */}
          {activeTab === 'desktop' && (
            <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                <p className="font-semibold text-slate-900">ב-Chrome או Edge (Windows / Mac):</p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                  <li>
                    לחצו על סמל <strong>ההתקנה</strong> בצד שורת הכתובת, או פתחו את תפריט הדפדפן{' '}
                    <span className="inline-flex items-center align-middle px-1 py-0.5 rounded bg-white border border-slate-200">
                      <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    .
                  </li>
                  <li>
                    בחרו <strong>שמירה ושיתוף ← יצירת קיצור דרך</strong> (או{' '}
                    <strong>התקן את מאמן תקשורת סמלים</strong>).
                  </li>
                  <li>
                    אשרו בלחיצה על <strong>צור / התקן</strong> כדי שהסמל יופיע בשולחן העבודה.
                  </li>
                </ol>
              </div>
              <p className="text-xs text-slate-500">
                ב-Safari (Mac): לחצו בתפריט העליון על <strong>קובץ ← הוסף ל-Dock</strong>.
              </p>
            </div>
          )}

          {/* Android instructions */}
          {activeTab === 'android' && (
            <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                <p className="font-semibold text-slate-900">ב-Chrome (אנדרואיד):</p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-700">
                  <li>
                    לחצו על תפריט שלוש הנקודות{' '}
                    <span className="inline-flex items-center align-middle px-1 py-0.5 rounded bg-white border border-slate-200">
                      <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>{' '}
                    בפינה העליונה.
                  </li>
                  <li>
                    בחרו <strong>הוסף למסך הבית</strong> (או <strong>התקן אפליקציה</strong>).
                  </li>
                  <li>
                    לחצו <strong>הוסף / התקן</strong> — האייקון יתווסף למסך הבית.
                  </li>
                </ol>
              </div>
              <p className="text-xs text-slate-500">
                בדפדפן Samsung Internet: לחצו על תפריט <strong>≡</strong> ← <strong>הוסף דף אל</strong> ←{' '}
                <strong>מסך הבית</strong>.
              </p>
            </div>
          )}

          {/* iPhone / iPad instructions */}
          {activeTab === 'ios' && (
            <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                <p className="font-semibold text-slate-900">ב-iPhone או iPad (מומלץ ב-Safari):</p>
                <ol className="list-decimal list-inside space-y-2 text-slate-700">
                  <li>
                    פתחו את האתר בדפדפן <strong>Safari</strong> (אם אינכם ב-Safari, העתיקו את הקישור למטה).
                  </li>
                  <li>
                    לחצו על כפתור <strong>שיתוף</strong>{' '}
                    <span className="inline-flex items-center align-middle gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-blue-600">
                      <Share className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>{' '}
                    בסרגל הדפדפן.
                  </li>
                  <li>
                    גללו מטה ובחרו <strong>הוסף למסך הבית</strong>{' '}
                    <span className="inline-flex items-center align-middle gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      <PlusSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>{' '}
                    (Add to Home Screen).
                  </li>
                  <li>
                    לחצו <strong>הוסף</strong> (Add) בפינה העליונה.
                  </li>
                </ol>
              </div>
              <p className="text-xs text-slate-500">
                לאחר ההוספה האפליקציה תיפתח במסך מלא עם הסמל <strong>מאמן סמלים</strong>.
              </p>
            </div>
          )}

          {/* Copy link helper + close */}
          <div className="flex items-center gap-2 pt-1">
            {appUrl && (
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#2B8255]" />
                    <span>הקישור הועתק</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>העתק קישור</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              סגור
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShow?: boolean;
  variant?: 'button' | 'link';
  label?: string;
}

export function PWAInstallButton({
  compact = false,
  alwaysShow = false,
  variant = 'button',
  label,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, deviceType, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (!alwaysShow && !isInstallable && !isIOS) {
    return null;
  }

  const buttonText =
    label ?? (isInstallable && !alwaysShow ? 'התקן אפליקציה' : 'הוספת קיצור דרך למסך הבית');

  const handleClick = () => {
    if (!alwaysShow && isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'link' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-blue-700 hover:text-blue-800 underline underline-offset-4 decoration-blue-300 hover:decoration-blue-600 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{buttonText}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          }`}
        >
          {isInstallable ? (
            <Download className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Share className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className={compact ? 'hidden md:inline' : ''}>{buttonText}</span>
        </button>
      )}

      <HomeShortcutModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        initialTab={deviceType}
        isInstallable={isInstallable}
        onInstall={install}
      />
    </>
  );
}
