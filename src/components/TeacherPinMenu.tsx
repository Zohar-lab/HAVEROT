import { useEffect, useRef, useState } from 'react';
import {
  BookTemplate,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Settings2,
  Unlock,
} from 'lucide-react';
import type { SymbolSize } from '../hooks/useAccessibilitySettings';

const TEACHER_PIN_KEY = 'kesher_teacher_toolbar_pin_v1';

interface TeacherPinMenuProps {
  symbolSize: SymbolSize;
  maskEditMode: boolean;
  maskedCount: number;
  isStaff: boolean;
  useNiqqud: boolean;
  onChangeSize: (size: SymbolSize) => void;
  onToggleMaskEdit: () => void;
  onOpenTemplates?: () => void;
  onOpenAddCustom?: () => void;
}

function readStoredPin(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const val = localStorage.getItem(TEACHER_PIN_KEY);
    return val && /^\d{4}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

function saveStoredPin(pin: string | null) {
  try {
    if (!pin) {
      localStorage.removeItem(TEACHER_PIN_KEY);
    } else {
      localStorage.setItem(TEACHER_PIN_KEY, pin);
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
}

export function TeacherPinMenu({
  symbolSize,
  maskEditMode,
  maskedCount,
  isStaff,
  useNiqqud,
  onChangeSize,
  onToggleMaskEdit,
  onOpenTemplates,
  onOpenAddCustom,
}: TeacherPinMenuProps) {
  const [open, setOpen] = useState(false);
  const [storedPin, setStoredPin] = useState<string | null>(() => readStoredPin());
  const [unlocked, setUnlocked] = useState(() => !readStoredPin());
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [settingNewPin, setSettingNewPin] = useState(false);
  const [newPinDraft, setNewPinDraft] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPinEntry('');
        setPinError(null);
        setSettingNewPin(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinEntry('');
        setPinError(null);
        setSettingNewPin(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && storedPin) {
        setUnlocked(false);
        setPinEntry('');
        setPinError(null);
      }
      return next;
    });
  };

  const handleVerifyPin = () => {
    if (pinEntry === storedPin) {
      setUnlocked(true);
      setPinEntry('');
      setPinError(null);
    } else {
      setPinError('קוד שגוי — נסו שוב');
    }
  };

  const handleSaveNewPin = () => {
    if (!/^\d{4}$/.test(newPinDraft)) {
      setPinError('יש להזין 4 ספרות בדיוק');
      return;
    }
    saveStoredPin(newPinDraft);
    setStoredPin(newPinDraft);
    setSettingNewPin(false);
    setNewPinDraft('');
    setPinError(null);
    setUnlocked(true);
  };

  const handleRemovePin = () => {
    saveStoredPin(null);
    setStoredPin(null);
    setUnlocked(true);
    setPinError(null);
  };

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-label="הגדרות מורה והתאמת לוח"
        className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
          maskEditMode
            ? 'bg-amber-100 border-amber-400 text-amber-950'
            : open
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
        }`}
      >
        {storedPin ? (
          <Lock className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Settings2 className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{useNiqqud ? 'הַגְדָּרוֹת / מוֹרָה' : 'הגדרות / מורה'}</span>
        {maskedCount > 0 && !open && (
          <span className="text-[10px] font-bold text-amber-700">({maskedCount})</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="תפריט כלי מורה והתאמת לוח"
          className="absolute left-0 top-[calc(100%+8px)] w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-3.5 space-y-3 z-40"
        >
          {!unlocked && storedPin ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Lock className="w-4 h-4 text-slate-600" />
                <span>כלי המורה נעולים בקוד PIN</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                הזינו קוד בן 4 ספרות כדי לשנות גודל סמלים, מיסוך מרחבי או תבניות בזמן שיחה.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinEntry}
                  onChange={(e) => {
                    setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleVerifyPin();
                  }}
                  placeholder="••••"
                  aria-label="קוד PIN"
                  dir="ltr"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-center tracking-[0.35em] font-mono text-sm focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyPin}
                  className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  פתח
                </button>
              </div>
              {pinError && <p className="text-[11px] font-semibold text-rose-700">{pinError}</p>}
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  גודל כפתורי סמלים
                </span>
                <div
                  className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl"
                  role="group"
                  aria-label="גודל כפתורי סמלים"
                >
                  {(
                    [
                      { id: 'sm', label: 'קטן' },
                      { id: 'md', label: 'רגיל' },
                      { id: 'lg', label: 'גדול' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeSize(opt.id)}
                      className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        symbolSize === opt.id
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onToggleMaskEdit();
                    setOpen(false);
                  }}
                  aria-pressed={maskEditMode}
                  className={`w-full min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    maskEditMode
                      ? 'bg-amber-100 border-amber-400 text-amber-950'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {maskEditMode ? (
                      <Eye className="w-4 h-4" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                    {maskEditMode ? 'סיום מצב מיסוך' : 'מיסוך מרחבי'}
                  </span>
                  {maskedCount > 0 && (
                    <span className="text-[11px] text-amber-700 tabular-nums">
                      {maskedCount} מוסתרים
                    </span>
                  )}
                </button>

                {onOpenTemplates && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenTemplates();
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#C5E4D3] bg-[#EFF8F3] hover:bg-[#dff2e7] text-[#18442D] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <BookTemplate className="w-4 h-4 text-[#2B8255]" />
                    <span>{useNiqqud ? 'תַּבְנִיּוֹת לְשִׁעוּר' : 'תבניות לשיעור'}</span>
                  </button>
                )}

                {isStaff && onOpenAddCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenAddCustom();
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#DDD2F2] bg-[#F5F1FC] hover:bg-[#ebe3f9] text-[#3B266B] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[#6847B0]" />
                    <span>+ סמל אישי</span>
                  </button>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                {settingNewPin ? (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      הגדירו קוד PIN (4 ספרות)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPinDraft}
                        onChange={(e) => {
                          setNewPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                          setPinError(null);
                        }}
                        placeholder="1234"
                        dir="ltr"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-center font-mono text-xs tracking-[0.3em]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveNewPin}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        שמור
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingNewPin(false);
                          setNewPinDraft('');
                          setPinError(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] cursor-pointer"
                      >
                        ביטול
                      </button>
                    </div>
                    {pinError && (
                      <p className="text-[11px] font-semibold text-rose-700">{pinError}</p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      {storedPin ? (
                        <Lock className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      {storedPin ? 'נעילת PIN פעילה' : 'ללא נעילת PIN'}
                    </span>
                    {storedPin ? (
                      <button
                        type="button"
                        onClick={handleRemovePin}
                        className="text-rose-700 hover:underline font-semibold cursor-pointer"
                      >
                        בטל נעילה
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSettingNewPin(true)}
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline font-semibold cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        הגדר PIN
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
