import { AlertTriangle, Pause, Play, Radio, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { useHebrewSpeech } from '../hooks/useHebrewSpeech';

/**
 * Translucent floating speech control bar rendered above all windows and modals
 * while Hebrew text-to-speech is speaking, paused, or reporting an error / virtual mic notice.
 */
export function FloatingSpeechController() {
  const {
    status,
    currentText,
    speechError,
    virtualOutputNotice,
    isVirtualOutputActive,
    selectedAudioOutputLabel,
    activePlaybackKind,
    rate,
    isActive,
    clearSpeechError,
    clearVirtualOutputNotice,
    cycleRate,
    togglePause,
    restart,
    stop,
  } = useHebrewSpeech();

  if (!isActive && !speechError && !virtualOutputNotice) return null;

  if (!isActive && speechError) {
    return (
      <div
        dir="rtl"
        role="alert"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[70] w-[calc(100vw-1.5rem)] max-w-lg pointer-events-auto"
      >
        <div className="bg-rose-50/95 backdrop-blur-md border border-rose-200 shadow-[0_10px_28px_rgba(15,23,42,0.14)] rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <p className="flex-1 text-xs font-semibold text-rose-900 leading-snug">
            {speechError}
          </p>
          <button
            type="button"
            onClick={clearSpeechError}
            aria-label="סגור הודעת שגיאה"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (!isActive && virtualOutputNotice) {
    return (
      <div
        dir="rtl"
        role="status"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[70] w-[calc(100vw-1.5rem)] max-w-lg pointer-events-auto"
      >
        <div className="bg-amber-50/95 backdrop-blur-md border border-amber-200 shadow-[0_10px_28px_rgba(15,23,42,0.14)] rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <p className="flex-1 text-xs font-semibold text-amber-950 leading-snug">
            {virtualOutputNotice}
          </p>
          <button
            type="button"
            onClick={clearVirtualOutputNotice}
            aria-label="סגור התראה"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const isPaused = status === 'paused';

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="בקרת הקראה"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[70] w-[calc(100vw-1.5rem)] max-w-lg pointer-events-auto space-y-1.5"
    >
      {virtualOutputNotice && (
        <div
          role="status"
          className="bg-amber-50/95 backdrop-blur-md border border-amber-200 shadow-sm rounded-xl px-3 py-1.5 flex items-center gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <p className="flex-1 text-[11px] font-semibold text-amber-950 leading-snug">
            {virtualOutputNotice}
          </p>
          <button
            type="button"
            onClick={clearVirtualOutputNotice}
            aria-label="סגור התראת TTS"
            className="w-6 h-6 rounded-md flex items-center justify-center text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <div className="bg-white/75 hover:bg-white/90 backdrop-blur-md border border-slate-300/75 shadow-[0_10px_32px_rgba(15,23,42,0.16)] rounded-2xl px-3 py-2.5 flex items-center gap-2.5 transition-colors">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
            isPaused
              ? 'bg-[#FEFAEB]/90 border-[#F0E1AE] text-[#A07A12]'
              : 'bg-[#EFF8F3]/90 border-[#C5E4D3] text-[#2B8255]'
          }`}
          aria-hidden="true"
        >
          <Volume2 className={`w-4 h-4 ${isPaused ? '' : 'animate-pulse'}`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-bold text-slate-700 leading-tight flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isPaused ? 'bg-[#D4A017]' : 'bg-[#2B8255] animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span>
              {isPaused
                ? 'ההקראה מושהית'
                : activePlaybackKind === 'studio'
                  ? 'מקריא בקול איכותי'
                  : 'מקריא כעת'}
            </span>
            {isVirtualOutputActive && activePlaybackKind === 'studio' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 truncate">
                <Radio className="w-3 h-3 shrink-0" />
                <span className="truncate">משדר ל-{selectedAudioOutputLabel || 'מיקרופון'}</span>
              </span>
            )}
          </div>
          {currentText && (
            <p className="text-[11px] text-slate-600 truncate leading-snug mt-0.5">
              {currentText}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={cycleRate}
            aria-label={`מהירות הקראה ${rate} — לחץ לשינוי`}
            title="שנה מהירות הקראה"
            className="px-2 py-1.5 rounded-xl bg-white/85 hover:bg-slate-100 border border-slate-200/90 text-slate-700 text-[11px] font-bold tabular-nums cursor-pointer transition-colors"
            dir="ltr"
          >
            {rate}×
          </button>

          <button
            type="button"
            onClick={togglePause}
            aria-label={isPaused ? 'המשך הקראה' : 'השהה הקראה'}
            title={isPaused ? 'המשך' : 'השהה'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-[#F0F7FC] border border-slate-200/90 hover:border-[#CFE3F3] text-[#173D5C] text-[11px] font-semibold cursor-pointer transition-colors"
          >
            {isPaused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isPaused ? 'המשך' : 'השהה'}</span>
          </button>

          <button
            type="button"
            onClick={restart}
            aria-label="התחל הקראה מחדש"
            title="התחל מחדש"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-slate-100 border border-slate-200/90 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">מחדש</span>
          </button>

          <button
            type="button"
            onClick={stop}
            aria-label="עצור הקראה"
            title="עצור"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FDF2F4]/90 hover:bg-[#f9e1e6] border border-[#EBC0CA] text-[#5C1F2F] text-[11px] font-semibold cursor-pointer transition-colors"
          >
            <Square className="w-3 h-3 fill-current" />
            <span className="hidden sm:inline">עצור</span>
          </button>
        </div>
      </div>
    </div>
  );
}
