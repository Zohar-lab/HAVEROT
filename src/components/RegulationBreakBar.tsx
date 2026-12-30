import { useEffect, useRef, useState } from 'react';
import { CalendarClock, ChevronDown, PauseCircle, VolumeX, Wind, X } from 'lucide-react';
import {
  BREATHING_PATTERNS,
  ENERGY_LEVEL_OPTIONS,
  REGULATION_QUICK_ACTIONS,
} from '../data/socialAndScheduleDefaults';
import { useAccessibilitySettings } from '../hooks/useAccessibilitySettings';

interface RegulationBreakBarProps {
  useNiqqud: boolean;
  onTriggerUrgent: (spokenText: string, displayWord: string, emoji: string) => void;
  onOpenSchedule: () => void;
  compact?: boolean;
  /** When false (default), renders a single clean button opening a focused popover. */
  expanded?: boolean;
}

type BreathingPhase = 'inhale' | 'hold' | 'exhale';

export function RegulationBreakBar({
  useNiqqud,
  onTriggerUrgent,
  onOpenSchedule,
  compact = false,
  expanded = false,
}: RegulationBreakBarProps) {
  const { settings } = useAccessibilitySettings();
  const [energyLevel, setEnergyLevel] = useState<1 | 2 | 3>(1);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [patternIdx, setPatternIdx] = useState(0);
  const [phase, setPhase] = useState<BreathingPhase>('inhale');
  const [secondsLeft, setSecondsLeft] = useState(BREATHING_PATTERNS[0].inhaleSec);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion =
    settings.disableAutoplayAnimations ||
    (typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const pattern = BREATHING_PATTERNS[patternIdx] || BREATHING_PATTERNS[0];

  useEffect(() => {
    if (!popoverOpen) return undefined;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  useEffect(() => {
    if (!breathingOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBreathingOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [breathingOpen]);

  useEffect(() => {
    if (!breathingOpen) return undefined;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setPhase((currentPhase) => {
          if (currentPhase === 'inhale') {
            setSecondsLeft(pattern.holdSec);
            return 'hold';
          }
          if (currentPhase === 'hold') {
            setSecondsLeft(pattern.exhaleSec);
            return 'exhale';
          }
          setSecondsLeft(pattern.inhaleSec);
          return 'inhale';
        });
        return prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [breathingOpen, pattern]);

  const phaseLabel =
    phase === 'inhale'
      ? useNiqqud
        ? 'שְׁאִיפָה לְאַט'
        : 'שאיפה עמוקה'
      : phase === 'hold'
        ? useNiqqud
          ? 'עֲצִירָה קַלָּה'
          : 'החזקה קלה'
        : useNiqqud
          ? 'נְשִׁיפָה רְגוּעָה'
          : 'נשיפה איטית';

  const openBreathing = () => {
    setPopoverOpen(false);
    setPhase('inhale');
    setSecondsLeft(pattern.inhaleSec);
    setBreathingOpen(true);
  };

  const renderBreathingModal = () =>
    breathingOpen ? (
      <div
        className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={() => setBreathingOpen(false)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="breathing-modal-title"
      >
        <div
          dir="rtl"
          className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-sm p-5 space-y-5 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-right">
              <span className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
                <Wind className="w-4 h-4" />
              </span>
              <div>
                <h3 id="breathing-modal-title" className="text-sm font-bold text-slate-900">
                  {useNiqqud ? 'הַרְגָּעָה וּנְשִׁימָה' : 'הרגעה ונשימה'}
                </h3>
                <p className="text-[11px] text-slate-500">{pattern.label}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBreathingOpen(false)}
              aria-label="סגור"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {reducedMotion ? (
            <div className="rounded-2xl bg-teal-50 border border-teal-200 p-5 space-y-3">
              <p className="text-base font-bold text-teal-950">{phaseLabel}</p>
              <p className="text-3xl font-extrabold text-teal-800" dir="ltr">
                {secondsLeft}s
              </p>
              <div className="h-2.5 w-full rounded-full bg-teal-100 overflow-hidden">
                <div
                  className="h-full bg-teal-600"
                  style={{
                    width: `${
                      phase === 'inhale'
                        ? ((pattern.inhaleSec - secondsLeft + 1) / pattern.inhaleSec) * 100
                        : phase === 'hold'
                          ? 100
                          : (secondsLeft / pattern.exhaleSec) * 100
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-teal-700">מצב תצוגה סטטי להפחתת תנועה פעיל</p>
            </div>
          ) : (
            <div className="py-4 flex flex-col items-center justify-center space-y-4">
              <div
                className={`w-36 h-36 rounded-full border-4 flex flex-col items-center justify-center transition-transform duration-1000 ease-in-out ${
                  phase === 'inhale'
                    ? 'scale-110 bg-teal-50 border-teal-400 text-teal-950'
                    : phase === 'hold'
                      ? 'scale-110 bg-sky-50 border-sky-400 text-sky-950'
                      : 'scale-90 bg-slate-50 border-slate-300 text-slate-800'
                }`}
              >
                <span className="text-sm font-bold">{phaseLabel}</span>
                <span className="text-2xl font-extrabold mt-1" dir="ltr">
                  {secondsLeft}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            {BREATHING_PATTERNS.map((bp, i) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => {
                  setPatternIdx(i);
                  setPhase('inhale');
                  setSecondsLeft(bp.inhaleSec);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  patternIdx === i
                    ? 'bg-teal-600 border-teal-600 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {bp.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    ) : null;

  if (!expanded) {
    return (
      <>
        <div ref={rootRef} className="relative shrink-0" dir="rtl">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={popoverOpen}
            aria-label={useNiqqud ? 'הַפְסָקָה וְוִסּוּת' : 'הפסקה / ויסות'}
            title={useNiqqud ? 'הַפְסָקָה, נְשִׁימָה וּמַד וִסּוּת' : 'הפסקה, תרגיל נשימה ומד ויסות'}
            onClick={() => setPopoverOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 min-[360px]:w-9 min-[360px]:h-9 sm:w-auto sm:h-auto sm:min-h-[38px] sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              popoverOpen
                ? 'bg-amber-100 border-amber-400 text-amber-950 shadow-xs'
                : 'bg-amber-50/90 hover:bg-amber-100 border-amber-200 text-amber-950'
            }`}
          >
            <PauseCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="hidden sm:inline">
              {useNiqqud ? 'הַפְסָקָה / וִסּוּת' : 'הפסקה / ויסות'}
            </span>
            <ChevronDown
              className={`hidden sm:inline-block w-3.5 h-3.5 text-amber-700 shrink-0 transition-transform ${
                popoverOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {popoverOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setPopoverOpen(false)}
                className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[2px]"
              />
              <div
                role="dialog"
                aria-label="אפשרויות הפסקה וויסות"
                className="absolute left-0 mt-2 w-80 max-w-[92vw] rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl p-3.5 space-y-3 z-50 text-right"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-900">
                    {useNiqqud ? 'וִסּוּת וְהַפְסָקָה מְהִירָה' : 'ויסות והפסקה מהירה'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    aria-label="סגור תפריט ויסות"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Urgent Break & Sensory Noise Actions */}
                <div className="grid grid-cols-1 gap-1.5">
                  {REGULATION_QUICK_ACTIONS.map((action, idx) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => {
                        setPopoverOpen(false);
                        onTriggerUrgent(action.spokenText, action.word, action.emoji);
                      }}
                      className={`w-full inline-flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer active:scale-[0.99] text-right ${action.buttonClass}`}
                    >
                      {idx === 0 ? (
                        <PauseCircle className="w-4 h-4 shrink-0" />
                      ) : (
                        <VolumeX className="w-4 h-4 shrink-0" />
                      )}
                      <span>{useNiqqud ? action.niqqudText : action.word}</span>
                    </button>
                  ))}
                </div>

                {/* Breathing + Schedule Actions */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={openBreathing}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Wind className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>{useNiqqud ? 'נְשִׁימָה' : 'תרגיל נשימה'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPopoverOpen(false);
                      onOpenSchedule();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <CalendarClock className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span>{useNiqqud ? 'סֵדֶר יוֹם' : 'תחילה ← אחר כך'}</span>
                  </button>
                </div>

                {/* Energy / Regulation Meter */}
                {!compact && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-500">
                      {useNiqqud ? 'מַד וִסּוּת וְאֵנֶרְגְּיָה:' : 'מד ויסות:'}
                    </span>
                    <div
                      className="grid grid-cols-3 gap-1 bg-slate-50 border border-slate-200/80 rounded-xl p-1"
                      role="group"
                      aria-label="מד אנרגיה וויסות"
                    >
                      {ENERGY_LEVEL_OPTIONS.map((opt) => {
                        const selected = energyLevel === opt.level;
                        return (
                          <button
                            key={opt.level}
                            type="button"
                            onClick={() => {
                              setEnergyLevel(opt.level);
                              setPopoverOpen(false);
                              onTriggerUrgent(opt.spokenText, opt.label, opt.emoji);
                            }}
                            aria-pressed={selected}
                            className={`inline-flex items-center justify-center gap-1 min-h-[38px] px-2 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? `${opt.activeClass} shadow-xs`
                                : 'border-transparent text-slate-600 hover:bg-white'
                            }`}
                          >
                            <span aria-hidden="true">{opt.emoji}</span>
                            <span>{useNiqqud ? opt.niqqudLabel : opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        {renderBreathingModal()}
      </>
    );
  }

  return (
    <>
      <div
        dir="rtl"
        className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
        aria-label="סרגל ויסות והפסקה מהיר"
      >
        <div className="flex flex-wrap items-center gap-2">
          {REGULATION_QUICK_ACTIONS.map((action, idx) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onTriggerUrgent(action.spokenText, action.word, action.emoji)}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer active:scale-[0.98] ${action.buttonClass}`}
            >
              {idx === 0 ? (
                <PauseCircle className="w-4 h-4 shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" />
              )}
              <span>{useNiqqud ? action.niqqudText : action.word}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={openBreathing}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
          >
            <Wind className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{useNiqqud ? 'נְשִׁימָה' : 'תרגיל נשימה'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSchedule}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
          >
            <CalendarClock className="w-4 h-4 text-indigo-700 shrink-0" />
            <span>{useNiqqud ? 'סֵדֶר יוֹם' : 'תחילה ← אחר כך'}</span>
          </button>
        </div>

        {!compact && (
          <div
            className="flex items-center gap-1 bg-slate-50 border border-slate-200/80 rounded-xl p-1"
            role="group"
            aria-label="מד אנרגיה וויסות"
          >
            <span className="text-[11px] font-semibold text-slate-500 px-1.5 hidden sm:inline">
              {useNiqqud ? 'אֵנֶרְגְּיָה:' : 'מד ויסות:'}
            </span>
            {ENERGY_LEVEL_OPTIONS.map((opt) => {
              const selected = energyLevel === opt.level;
              return (
                <button
                  key={opt.level}
                  type="button"
                  onClick={() => {
                    setEnergyLevel(opt.level);
                    onTriggerUrgent(opt.spokenText, opt.label, opt.emoji);
                  }}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1 min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? `${opt.activeClass} shadow-xs`
                      : 'border-transparent text-slate-600 hover:bg-white'
                  }`}
                >
                  <span aria-hidden="true">{opt.emoji}</span>
                  <span>{useNiqqud ? opt.niqqudLabel : opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {renderBreathingModal()}
    </>
  );
}
