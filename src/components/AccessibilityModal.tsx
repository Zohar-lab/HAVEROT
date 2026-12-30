import { useEffect } from 'react';
import {
  Accessibility,
  Contrast,
  Eye,
  EyeOff,
  Hand,
  MonitorSmartphone,
  MousePointerClick,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import {
  ACCESSIBILITY_PRESETS,
  useAccessibilitySettings,
  type AccessibilityPresetId,
  type NiqqudMode,
  type SymbolSize,
} from '../hooks/useAccessibilitySettings';
import { HOLD_MS_MAX, HOLD_MS_MIN } from '../lib/accessibilityInputController';
import {
  getDetailLevelDisplayLabel,
  getInputModeDisplayLabel,
  getOSDisplayLabel,
  getScreenTierDisplayLabel,
  useDeviceProfile,
  type DetailLevelOverride,
} from '../hooks/useDeviceProfile';
import {
  SPEECH_RATES,
  useHebrewSpeech,
  type SpeechRate,
} from '../hooks/useHebrewSpeech';

interface AccessibilityModalProps {
  open: boolean;
  onClose: () => void;
  defaultNiqqudForRole: boolean;
}

const SIZE_OPTIONS: Array<{ id: SymbolSize; label: string }> = [
  { id: 'sm', label: 'קטן' },
  { id: 'md', label: 'רגיל' },
  { id: 'lg', label: 'גדול' },
];

const NIQQUD_OPTIONS: Array<{ id: NiqqudMode; label: string }> = [
  { id: 'auto', label: 'אוטומטי' },
  { id: 'on', label: 'עם ניקוד' },
  { id: 'off', label: 'ללא ניקוד' },
];

const DEBOUNCE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'ללא (0ms)' },
  { value: 200, label: '200ms' },
  { value: 300, label: '300ms' },
  { value: 500, label: '500ms' },
];

const PRESET_ORDER: AccessibilityPresetId[] = ['standard', 'cp_motor', 'reading_focus'];

const DETAIL_LEVEL_OPTIONS: Array<{ id: DetailLevelOverride; label: string }> = [
  { id: 'auto', label: 'אוטומטי' },
  { id: 'essential', label: 'תמציתי' },
  { id: 'balanced', label: 'מאוזן' },
  { id: 'full', label: 'מלא' },
];

const RATE_LABELS: Record<SpeechRate, string> = {
  0.5: 'איטי מאוד',
  0.65: 'איטי',
  0.8: 'רגוע',
  0.9: 'מתון',
  1: 'רגיל',
  1.2: 'מהיר',
};

export function AccessibilityModal({
  open,
  onClose,
  defaultNiqqudForRole,
}: AccessibilityModalProps) {
  const { settings, updateSettings, applyPreset, clearMaskedWords, resetSettings } =
    useAccessibilitySettings();
  const deviceProfile = useDeviceProfile();
  const {
    speechEnabled,
    speechError,
    supported,
    setSpeechEnabled,
    rate,
    voiceURI,
    voiceSource,
    studioAudioCount,
    hebrewVoices,
    setRate,
    setVoiceURI,
    setVoiceSource,
    speak,
  } = useHebrewSpeech();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="a11y-modal-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div>
              <h3 id="a11y-modal-title" className="text-base font-bold text-slate-900">
                נגישות, תצוגה והקראה
              </h3>
              <p className="text-xs text-slate-500">ההגדרות נשמרות אוטומטית במכשיר זה</p>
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
          {/* Quick accessibility profiles */}
          <div className="space-y-2">
            <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Accessibility className="w-4 h-4 text-[#2571AD]" />
              פרופיל נגישות מהיר
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESET_ORDER.map((presetId) => {
                const preset = ACCESSIBILITY_PRESETS[presetId];
                const isSelected =
                  (presetId === 'cp_motor' &&
                    settings.holdDwellEnabled &&
                    settings.releaseToCommit &&
                    settings.symbolSize === 'lg') ||
                  (presetId === 'reading_focus' &&
                    settings.dyslexiaTypography &&
                    settings.focusMode &&
                    settings.disableAutoplayAnimations) ||
                  (presetId === 'standard' &&
                    !settings.holdDwellEnabled &&
                    !settings.releaseToCommit &&
                    !settings.dyslexiaTypography &&
                    !settings.focusMode &&
                    settings.symbolSize === 'md');

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F0F7FC] border-[#2571AD] text-slate-900 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/80 text-slate-800'
                    }`}
                  >
                    <span className="text-xs font-bold block">{preset.label}</span>
                    <span className="text-[10px] text-slate-500 leading-snug block mt-0.5">
                      {preset.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Adaptive device & progressive disclosure level */}
          <div className="space-y-2.5 p-3 rounded-xl bg-slate-50/90 border border-slate-200/90">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <MonitorSmartphone className="w-4 h-4 text-[#2571AD]" />
                התאמה למכשיר ורמת פירוט
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                זוהה אוטומטית
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="px-2 py-1.5 rounded-lg bg-white border border-slate-200/80">
                <span className="block text-slate-400">מערכת</span>
                <span className="font-bold text-slate-800 block truncate">
                  {getOSDisplayLabel(deviceProfile.os)}
                </span>
              </div>
              <div className="px-2 py-1.5 rounded-lg bg-white border border-slate-200/80">
                <span className="block text-slate-400">מסך</span>
                <span className="font-bold text-slate-800 block truncate">
                  {getScreenTierDisplayLabel(
                    deviceProfile.screenTier,
                    deviceProfile.isShortViewport,
                    deviceProfile.orientation,
                  )}
                </span>
              </div>
              <div className="px-2 py-1.5 rounded-lg bg-white border border-slate-200/80">
                <span className="block text-slate-400">קלט פעיל</span>
                <span className="font-bold text-slate-800 block truncate">
                  {getInputModeDisplayLabel(deviceProfile.inputMode)}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-700">רמת פירוט בתצוגה</span>
                <span className="text-slate-500">
                  פעיל: {getDetailLevelDisplayLabel(deviceProfile.detailLevel)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 bg-slate-200/70 p-1 rounded-xl">
                {DETAIL_LEVEL_OPTIONS.map((opt) => {
                  const active = deviceProfile.detailLevelOverride === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => deviceProfile.setDetailLevelOverride(opt.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                במסכים קטנים או נמוכים מוצגים מיידית ללא גלילה רק כלי הדיבור, הפיסוק ולוח הסמלים; פרטים משניים זמינים בתפריטים או בלשונית שיחה.
                {deviceProfile.isKeyboard
                  ? ` קיצורי מקלדת פעילים עם מקש ${deviceProfile.modifierKeyLabel}.`
                  : ''}
              </p>
            </div>
          </div>

          {/* Niqqud toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">תצוגת ניקוד</span>
              <span className="text-[11px] text-slate-500">
                ברירת מחדל: {defaultNiqqudForRole ? 'מנוקד' : 'ללא ניקוד'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {NIQQUD_OPTIONS.map((opt) => {
                const active = settings.niqqudMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ niqqudMode: opt.id })}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Symbol button size */}
          <div className="space-y-2">
            <span className="text-sm font-bold text-slate-900 block">גודל כפתורי סמלים</span>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {SIZE_OPTIONS.map((opt) => {
                const active = settings.symbolSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ symbolSize: opt.id })}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Motor & Switch Access (CP) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Hand className="w-4 h-4 text-[#2571AD]" />
              הנגשה מוטורית (CP ומתגים)
            </span>

            <ToggleRow
              icon={<Timer className="w-4 h-4 text-slate-700" />}
              title="החזקה להפעלה (Hold Dwell)"
              subtitle="בחירת סמל רק לאחר החזקה רציפה למניעת לחיצות מקריות"
              checked={settings.holdDwellEnabled}
              onToggle={() => updateSettings({ holdDwellEnabled: !settings.holdDwellEnabled })}
            />

            {settings.holdDwellEnabled && (
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <label htmlFor="hold-ms-range">משך החזקה נדרש</label>
                  <span className="text-blue-700 font-bold" dir="ltr">
                    {settings.holdMs} ms
                  </span>
                </div>
                <input
                  id="hold-ms-range"
                  type="range"
                  min={HOLD_MS_MIN}
                  max={HOLD_MS_MAX}
                  step={25}
                  value={settings.holdMs}
                  onChange={(e) => updateSettings({ holdMs: Number(e.target.value) })}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400" dir="ltr">
                  <span>{HOLD_MS_MIN}ms</span>
                  <span>{HOLD_MS_MAX}ms</span>
                </div>
              </div>
            )}

            <ToggleRow
              icon={<MousePointerClick className="w-4 h-4 text-slate-700" />}
              title="בחירה בשחרור (Release-to-Commit)"
              subtitle="גרירה משמיעה תצוגה מקדימה; רק שחרור בתוך הכפתור בוחר"
              checked={settings.releaseToCommit}
              onToggle={() => updateSettings({ releaseToCommit: !settings.releaseToCommit })}
            />

            <div className="space-y-1.5 pt-1">
              <span className="text-xs font-semibold text-slate-700 block">
                סינון לחיצות כפולות (Debounce)
              </span>
              <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {DEBOUNCE_OPTIONS.map((opt) => {
                  const active = settings.debounceMs === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateSettings({ debounceMs: opt.value })}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Literacy, Phonetic & Dyslexia */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2571AD]" />
              שפה, אוריינות וניבוי פונטי
            </span>

            <ToggleRow
              icon={<Sparkles className="w-4 h-4 text-slate-700" />}
              title="ניבוי מילים פונטי"
              subtitle="מזהה התאמות צליל גם עם שגיאות כתיב (ט/ת, כ/ק, א/ע)"
              checked={settings.phoneticPrediction}
              onToggle={() => updateSettings({ phoneticPrediction: !settings.phoneticPrediction })}
            />

            <ToggleRow
              icon={<Volume2 className="w-4 h-4 text-slate-700" />}
              title="הקראה במעבר על הצעה"
              subtitle="מקריא הצעת מילה במעבר עכבר או מיקוד מקלדת"
              checked={settings.speakSuggestionOnFocus}
              onToggle={() =>
                updateSettings({ speakSuggestionOnFocus: !settings.speakSuggestionOnFocus })
              }
            />

            <ToggleRow
              icon={<Type className="w-4 h-4 text-slate-700" />}
              title="טיפוגרפיה מרווחת לתמיכה בקריאה"
              subtitle="ריווח אותיות ושורות משופר להקלה על קריאה ודיסלקציה"
              checked={settings.dyslexiaTypography}
              onToggle={() => updateSettings({ dyslexiaTypography: !settings.dyslexiaTypography })}
            />
          </div>

          {/* Visual & Attention toggles */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-sm font-bold text-slate-900 block">תצוגה וויסות קשב</span>

            <ToggleRow
              icon={<Contrast className="w-4 h-4 text-slate-700" />}
              title="ניגודיות גבוהה"
              subtitle="קווים וטקסט כהים וברורים יותר"
              checked={settings.highContrast}
              onToggle={() => updateSettings({ highContrast: !settings.highContrast })}
            />

            <ToggleRow
              icon={<Type className="w-4 h-4 text-slate-700" />}
              title="גופן מוגדל"
              subtitle="הגדלת הטקסט בכל מסכי האפליקציה"
              checked={settings.largeText}
              onToggle={() => updateSettings({ largeText: !settings.largeText })}
            />

            <ToggleRow
              icon={<Eye className="w-4 h-4 text-slate-700" />}
              title="מצב מיקוד פשוט לתלמיד"
              subtitle="הסתרת פקדים משניים להפחתת הסחות דעת"
              checked={settings.focusMode}
              onToggle={() => updateSettings({ focusMode: !settings.focusMode })}
            />

            <ToggleRow
              icon={<EyeOff className="w-4 h-4 text-slate-700" />}
              title="הפחתת תנועה ואנימציות"
              subtitle="ביטול מעברים ואנימציות אוטומטיות לשקט חזותי"
              checked={settings.disableAutoplayAnimations}
              onToggle={() =>
                updateSettings({ disableAutoplayAnimations: !settings.disableAutoplayAnimations })
              }
            />

            {settings.maskedWords.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <span className="text-xs font-semibold text-amber-900">
                  מוסתרים כעת {settings.maskedWords.length} סמלים במיסוך מרחבי
                </span>
                <button
                  type="button"
                  onClick={clearMaskedWords}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  הצג הכול
                </button>
              </div>
            )}
          </div>

          {/* Speech speed & voice */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-[#2B8255]" />
                הקראה קולית
              </span>
              <button
                type="button"
                onClick={() => speak('בוקר טוב לכולם', true)}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                נסה הקראה
              </button>
            </div>

            <ToggleRow
              icon={<Volume2 className="w-4 h-4 text-slate-700" />}
              title={speechEnabled ? 'הקראה פעילה' : 'כבוי'}
              subtitle={speechEnabled ? 'המערכת מקריאה סמלים ומשפטים' : 'ההקראה כבויה כרגע — לחץ להפעלה'}
              checked={speechEnabled}
              onToggle={() => setSpeechEnabled(!speechEnabled)}
            />

            {!supported && (
              <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                הדפדפן הנוכחי אינו תומך בהקראה קולית. נסו לפתוח בדפדפן Chrome, Edge או Safari עדכני.
              </p>
            )}

            {speechError && (
              <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {speechError}
              </p>
            )}

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 block">
                מקור קול להקראה
              </span>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setVoiceSource('studio')}
                  className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceSource === 'studio'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  קול איכותי שמור ({studioAudioCount})
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceSource('browser')}
                  className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    voiceSource === 'browser'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  קול הדפדפן בלבד
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {voiceSource === 'studio'
                  ? 'לכל מילות המילון, הקטגוריות ותבניות השיעור מושמעות הקלטות אולפן איכותיות בעברית (עובדות גם ללא חיבור וללא קול עברי בדפדפן). מילים חופשיות עוברות אוטומטית לקול הדפדפן.'
                  : 'משתמש בקול המובנה של הדפדפן והמערכת בלבד.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 block">
                מהירות הקראה (כולל איטי במיוחד)
              </span>
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {SPEECH_RATES.map((r) => {
                  const active = rate === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {RATE_LABELS[r]} ({r}×)
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="hebrew-voice-select" className="text-xs font-semibold text-slate-600 block">
                קול גיבוי בדפדפן (למילים חופשיות)
              </label>
              <select
                id="hebrew-voice-select"
                value={voiceURI}
                onChange={(e) => setVoiceURI(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
              >
                <option value="">קול עברי אוטומטי (ברירת מחדל)</option>
                {hebrewVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              {hebrewVoices.length === 0 && (
                <p className="text-[11px] text-slate-500">
                  המילון מושמע מההקלטות השמורות באיכות גבוהה. למילים חופשיות הדפדפן ישתמש בקול העברי המובנה במכשיר.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
          <button
            type="button"
            onClick={() => {
              resetSettings();
              deviceProfile.setDetailLevelOverride('auto');
              setRate(0.8);
              setVoiceSource('studio');
              setVoiceURI('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            איפוס לברירת מחדל
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl cursor-pointer transition-colors"
          >
            סיום
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  checked,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={checked}
      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
        checked
          ? 'bg-[#F0F7FC] border-[#99C2E6]'
          : 'bg-white border-slate-200 hover:bg-slate-50'
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="text-xs sm:text-sm font-semibold text-slate-900 block">{title}</span>
          <span className="text-[11px] text-slate-500 block">{subtitle}</span>
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-blue-600 justify-start' : 'bg-slate-300 justify-end'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
      </span>
    </button>
  );
}
