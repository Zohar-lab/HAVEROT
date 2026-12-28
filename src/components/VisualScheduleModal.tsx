import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  CheckCircle2,
  Circle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_VISUAL_SCHEDULE,
  SCHEDULE_QUICK_STEPS,
  type VisualScheduleStep,
} from '../data/socialAndScheduleDefaults';

const SCHEDULE_STORAGE_KEY = 'kesher_visual_schedule_v1';

interface VisualScheduleModalProps {
  open: boolean;
  useNiqqud: boolean;
  onClose: () => void;
  onSpeakText?: (text: string) => void;
}

function loadSteps(): VisualScheduleStep[] {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_VISUAL_SCHEDULE;
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY);
    if (!raw) return DEFAULT_VISUAL_SCHEDULE;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_VISUAL_SCHEDULE;
    return parsed.slice(0, 12);
  } catch {
    return DEFAULT_VISUAL_SCHEDULE;
  }
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignore audio context restrictions
  }
}

export function VisualScheduleModal({
  open,
  useNiqqud,
  onClose,
  onSpeakText,
}: VisualScheduleModalProps) {
  const [steps, setSteps] = useState<VisualScheduleStep[]>(loadSteps);
  const [newLabel, setNewLabel] = useState('');
  const [newMinutes, setNewMinutes] = useState(5);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(
    (loadSteps().find((s) => !s.done)?.durationMinutes ?? 10) * 60,
  );
  const alertedWarningRef = useRef(false);
  const alertedFinishRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(steps));
    } catch {
      // Ignore storage error
    }
  }, [steps]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const currentIndex = steps.findIndex((s) => !s.done);
  const firstStep = currentIndex >= 0 ? steps[currentIndex] : null;
  const thenStep = currentIndex >= 0 && currentIndex + 1 < steps.length ? steps[currentIndex + 1] : null;

  useEffect(() => {
    if (!timerRunning) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (!alertedFinishRef.current) {
            alertedFinishRef.current = true;
            if (chimeEnabled) playGentleChime();
            onSpeakText?.('הזמן לשלב הנוכחי הסתיים, אפשר לעבור לשלב הבא');
          }
          return 0;
        }
        const next = prev - 1;
        if (next === 60 && !alertedWarningRef.current) {
          alertedWarningRef.current = true;
          onSpeakText?.('עוד דקה אחת לסיום השלב');
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [chimeEnabled, onSpeakText, timerRunning]);

  if (!open) return null;

  const toggleStepDone = (id: string) => {
    const nextSteps = steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s));
    setSteps(nextSteps);
    const nextPending = nextSteps.find((s) => !s.done);
    if (nextPending) {
      setSecondsRemaining(nextPending.durationMinutes * 60);
      setTimerRunning(false);
      alertedWarningRef.current = false;
      alertedFinishRef.current = false;
    }
  };

  const addCustomStep = (label: string, emoji = '📌', durationMinutes = newMinutes, niqqudLabel?: string) => {
    const clean = label.trim();
    if (!clean) return;
    const created: VisualScheduleStep = {
      id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: clean,
      niqqudLabel: niqqudLabel || clean,
      emoji,
      durationMinutes: Math.max(1, Math.min(60, durationMinutes)),
      done: false,
    };
    setSteps((prev) => [...prev, created].slice(0, 12));
    setNewLabel('');
  };

  const deleteStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const resetSchedule = () => {
    const fresh = DEFAULT_VISUAL_SCHEDULE.map((s) => ({ ...s, done: false }));
    setSteps(fresh);
    setTimerRunning(false);
    setSecondsRemaining(fresh[0].durationMinutes * 60);
    alertedWarningRef.current = false;
    alertedFinishRef.current = false;
  };

  const mins = Math.floor(secondsRemaining / 60);
  const secs = secondsRemaining % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isTransitionSoon = secondsRemaining > 0 && secondsRemaining <= 60;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-schedule-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </span>
            <div>
              <h3 id="visual-schedule-title" className="text-base font-bold text-slate-900">
                {useNiqqud ? 'לוּחַ סֵדֶר יוֹם: תְּחִלָּה ← אַחַר כָּךְ' : 'לוח סדר יום: תחילה ← אחר כך'}
              </h3>
              <p className="text-xs text-slate-500">מעקב צעד־אחר־צעד וטיימר מעבר רגוע</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto workspace-scroll">
          {/* First - Then Highlight */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch gap-2.5">
            <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 p-3.5 text-center space-y-1">
              <span className="text-[11px] font-bold text-indigo-700 block">
                {useNiqqud ? 'תְּחִלָּה (עַכְשָׁו):' : 'תחילה (עכשיו):'}
              </span>
              {firstStep ? (
                <>
                  <span className="text-2xl block" aria-hidden="true">
                    {firstStep.emoji}
                  </span>
                  <span className="text-sm font-bold text-slate-900 block">
                    {useNiqqud ? firstStep.niqqudLabel : firstStep.label}
                  </span>
                </>
              ) : (
                <span className="text-sm font-bold text-emerald-700 block py-2">
                  כל השלבים הושלמו! 🌟
                </span>
              )}
            </div>

            <div className="flex items-center justify-center text-slate-400">
              <ArrowLeft className="w-5 h-5 hidden sm:block" />
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center space-y-1">
              <span className="text-[11px] font-bold text-emerald-700 block">
                {useNiqqud ? 'אַחַר כָּךְ (הַבָּא):' : 'אחר כך (הבא):'}
              </span>
              {thenStep ? (
                <>
                  <span className="text-2xl block" aria-hidden="true">
                    {thenStep.emoji}
                  </span>
                  <span className="text-sm font-bold text-slate-900 block">
                    {useNiqqud ? thenStep.niqqudLabel : thenStep.label}
                  </span>
                </>
              ) : (
                <span className="text-xs font-medium text-slate-500 block py-3">
                  השלב האחרון לסיום
                </span>
              )}
            </div>
          </div>

          {/* Calm Countdown Timer */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-700 block">טיימר מעבר שלב</span>
                <span
                  className={`text-2xl font-extrabold tracking-tight ${
                    isTransitionSoon
                      ? 'text-amber-700'
                      : secondsRemaining === 0
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                  }`}
                  dir="ltr"
                >
                  {formattedTime}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (secondsRemaining === 0 && firstStep) {
                      setSecondsRemaining(firstStep.durationMinutes * 60);
                    }
                    setTimerRunning((r) => !r);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    timerRunning
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`}
                >
                  {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{timerRunning ? 'השהה' : 'הפעל טיימר'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsRemaining((firstStep?.durationMinutes ?? 5) * 60);
                    alertedWarningRef.current = false;
                    alertedFinishRef.current = false;
                  }}
                  title="אפס טיימר לשלב הנוכחי"
                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setChimeEnabled((c) => !c)}
                  aria-pressed={chimeEnabled}
                  title={chimeEnabled ? 'צליל סיום עדין פעיל' : 'צליל סיום כבוי'}
                  className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    chimeEnabled
                      ? 'bg-white border-indigo-200 text-indigo-700'
                      : 'bg-slate-100 border-slate-200 text-slate-500'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{chimeEnabled ? 'צליל עדין' : 'ללא צליל'}</span>
                </button>
              </div>
            </div>

            {isTransitionSoon && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900">
                תזכורת מעבר מוקדמת: נותרה פחות מדקה לסיום השלב הנוכחי.
              </div>
            )}

            {onSpeakText && firstStep && (
              <button
                type="button"
                onClick={() =>
                  onSpeakText(
                    thenStep
                      ? `תחילה ${firstStep.label}, ואחר כך ${thenStep.label}`
                      : `עכשיו ${firstStep.label}`,
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                הקרא סדר יום בקול
              </button>
            )}
          </div>

          {/* Steps Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">רשימת שלבים ({steps.length})</span>
              <button
                type="button"
                onClick={resetSchedule}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                איפוס לברירת מחדל
              </button>
            </div>
            <div className="space-y-1.5">
              {steps.map((step) => (
                <div
                  key={step.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                    step.done
                      ? 'bg-emerald-50/50 border-emerald-200 text-slate-500'
                      : firstStep?.id === step.id
                        ? 'bg-indigo-50/50 border-indigo-300 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleStepDone(step.id)}
                    className="flex items-center gap-2.5 flex-1 text-right cursor-pointer min-w-0"
                  >
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span aria-hidden="true">{step.emoji}</span>
                    <span className={`text-sm font-semibold truncate ${step.done ? 'line-through' : ''}`}>
                      {useNiqqud ? step.niqqudLabel : step.label}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">({step.durationMinutes} דק׳)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteStep(step.id)}
                    aria-label={`הסר שלב ${step.label}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Quick add presets + custom step */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-700 block">הוספת שלב לסדר היום</span>
            <div className="flex flex-wrap gap-1.5">
              {SCHEDULE_QUICK_STEPS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => addCustomStep(q.label, q.emoji, q.durationMinutes, q.niqqudLabel)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <span aria-hidden="true">{q.emoji}</span>
                  <span>+ {useNiqqud ? q.niqqudLabel : q.label}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCustomStep(newLabel, '📌', newMinutes);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="הוסף שלב מותאם אישית..."
                className="flex-1 min-w-[160px] px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-indigo-500"
              />
              <input
                type="number"
                min={1}
                max={60}
                value={newMinutes}
                onChange={(e) => setNewMinutes(Number(e.target.value) || 5)}
                aria-label="משך בדקות"
                className="w-16 px-2 py-2 text-xs sm:text-sm text-center bg-slate-50 border border-slate-200 rounded-xl"
              />
              <span className="text-xs text-slate-500">דק׳</span>
              <button
                type="submit"
                disabled={!newLabel.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                הוסף
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
