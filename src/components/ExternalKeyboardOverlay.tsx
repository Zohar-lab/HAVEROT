import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ClipboardCheck,
  Copy,
  Crosshair,
  Delete,
  Download,
  Keyboard,
  Mic,
  MicOff,
  PlugZap,
  Send,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ExternalDispatchStatus,
  ExternalFloatingMode,
  ExternalInsertMode,
} from '../hooks/useExternalKeyboardBridge';
import { reorderComposerTokens } from '../lib/composerSync';
import { downloadConfiguredExtensionZip } from '../lib/extensionZipBuilder';
import { LIMITS } from '../lib/validation';
import type { CustomSymbolDoc, SymbolToken } from '../types';
import { ComposerSentenceTray } from './ComposerSentenceTray';
import { SymbolBoard } from './SymbolBoard';

export interface ExternalKeyboardBridgeController {
  floatingOpen: boolean;
  floatingMode: ExternalFloatingMode;
  pipWindow: Window | null;
  pipMountNode: HTMLElement | null;
  autoCopyOnSymbolSelect: boolean;
  insertMode: ExternalInsertMode;
  meetAutoSend: boolean;
  extensionConnected: boolean;
  externalHostConnected: boolean;
  inPageTargetLabel: string;
  pickingInPageTarget: boolean;
  lastDispatchedText: string;
  lastDispatchStatus: ExternalDispatchStatus;
  statusLabel: string;
  setAutoCopyOnSymbolSelect: (next: boolean) => void;
  setInsertMode: (next: ExternalInsertMode) => void;
  setMeetAutoSend: (next: boolean) => void;
  requestFieldPicker: () => void;
  clearInPageTarget: () => void;
  closeFloatingKeyboard: () => void;
  sendToKeyboard: (rawText: string, overrideMode?: ExternalInsertMode) => Promise<boolean>;
}

export interface VoiceTypingController {
  supported: boolean;
  listening: boolean;
  interimText: string;
  voiceError: string | null;
  toggleListening: () => void;
  clearVoiceError: () => void;
}

interface ExternalKeyboardOverlayProps {
  embedMode?: boolean;
  bridge: ExternalKeyboardBridgeController;
  voiceTyping?: VoiceTypingController;
  composerTokens: SymbolToken[];
  manualText: string;
  syncedTextInputValue: string;
  effectiveNiqqud: boolean;
  niqqudLookup: Map<string, string>;
  customSymbols: CustomSymbolDoc[];
  speechEnabled: boolean;
  onToggleSpeech: () => void;
  onSelectSymbol: (token: SymbolToken) => void;
  onPreviewSpeak: (word: string) => void;
  onSelectFamily: (label: string) => void;
  onSyncedInputChange: (nextVal: string) => void;
  onUndoLast: () => void;
  onClearDraft: () => void;
  onReorderTokens: (nextTokens: SymbolToken[]) => void;
  onRemoveToken: (index: number) => void;
  onCopyCurrentPhrase: () => Promise<boolean> | boolean;
  onSendCurrentPhrase: () => void;
  onOpenAccessibility?: () => void;
}

export function ExternalKeyboardOverlay({
  embedMode = false,
  bridge,
  voiceTyping,
  composerTokens,
  manualText,
  syncedTextInputValue,
  effectiveNiqqud,
  niqqudLookup,
  customSymbols,
  speechEnabled,
  onToggleSpeech,
  onSelectSymbol,
  onPreviewSpeak,
  onSelectFamily,
  onSyncedInputChange,
  onUndoLast,
  onClearDraft,
  onReorderTokens,
  onRemoveToken,
  onCopyCurrentPhrase,
  onSendCurrentPhrase,
  onOpenAccessibility,
}: ExternalKeyboardOverlayProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickCopied, setQuickCopied] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const copyFeedbackTimerRef = useRef<number | null>(null);

  const hasDraft = composerTokens.length > 0 || manualText.trim().length > 0;
  const activeOwnerDoc =
    bridge.pipWindow?.document ?? (typeof document !== 'undefined' ? document : null);
  const isConnectedTarget =
    bridge.extensionConnected ||
    bridge.externalHostConnected ||
    (bridge.floatingMode === 'in-page' && Boolean(bridge.inPageTargetLabel));
  const showFieldPickerBtn =
    bridge.extensionConnected || (!embedMode && bridge.floatingMode === 'in-page');

  useEffect(() => {
    if (!bridge.floatingOpen) {
      setDragOffset({ x: 0, y: 0 });
    }
  }, [bridge.floatingOpen]);

  useEffect(() => {
    return () => {
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!settingsOpen || !activeOwnerDoc) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    activeOwnerDoc.addEventListener('mousedown', handleOutside);
    activeOwnerDoc.addEventListener('keydown', handleKey);
    return () => {
      activeOwnerDoc.removeEventListener('mousedown', handleOutside);
      activeOwnerDoc.removeEventListener('keydown', handleKey);
    };
  }, [activeOwnerDoc, settingsOpen]);

  if (!embedMode && !bridge.floatingOpen) {
    return null;
  }

  const handleHeaderPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (embedMode || bridge.floatingMode !== 'in-page') return;
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: dragOffset.x,
      originY: dragOffset.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handleHeaderPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setDragOffset({
      x: dragStateRef.current.originX + dx,
      y: dragStateRef.current.originY + dy,
    });
  };

  const handleHeaderPointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSendCurrentPhrase();
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSendCurrentPhrase();
    }
  };

  const handleQuickCopyClick = async () => {
    const ok = await onCopyCurrentPhrase();
    if (!ok) return;
    setQuickCopied(true);
    if (copyFeedbackTimerRef.current !== null) {
      window.clearTimeout(copyFeedbackTimerRef.current);
    }
    copyFeedbackTimerRef.current = window.setTimeout(() => {
      setQuickCopied(false);
    }, 1800);
  };

  const content = (
    <div
      dir="rtl"
      data-haverimot-keyboard-overlay="true"
      style={
        !embedMode && bridge.floatingMode === 'in-page'
          ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }
          : undefined
      }
      className={`${
        embedMode || bridge.floatingMode === 'pip'
          ? 'h-full w-full flex flex-col bg-[#f6f8fb] overflow-hidden'
          : 'fixed bottom-3 left-3 z-[65] w-[min(36rem,calc(100vw-1.5rem))] h-[min(78dvh,38rem)] rounded-2xl border border-slate-300 bg-[#f6f8fb] shadow-[0_18px_48px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden'
      }`}
    >
      {/* Slim Top Control Header */}
      <header
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        className={`px-2.5 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 ${
          !embedMode && bridge.floatingMode === 'in-page' ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              isConnectedTarget
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : bridge.lastDispatchStatus === 'copied' || bridge.lastDispatchStatus === 'injected'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-100 text-slate-700'
            }`}
            aria-hidden="true"
          >
            {isConnectedTarget ? (
              <PlugZap className="w-4 h-4" />
            ) : bridge.lastDispatchStatus === 'copied' ||
              bridge.lastDispatchStatus === 'injected' ? (
              <ClipboardCheck className="w-4 h-4" />
            ) : (
              <Keyboard className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">
              מקלדת לכל חלון טקסט
            </div>
            <div
              className={`text-[11px] font-semibold truncate ${
                isConnectedTarget
                  ? 'text-emerald-700'
                  : bridge.lastDispatchStatus === 'copied' ||
                      bridge.lastDispatchStatus === 'injected'
                    ? 'text-blue-700'
                    : 'text-slate-500'
              }`}
              title={bridge.statusLabel}
            >
              {bridge.statusLabel}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {showFieldPickerBtn && (
            <button
              type="button"
              onClick={bridge.requestFieldPicker}
              aria-pressed={bridge.pickingInPageTarget}
              title="בחר חלון או שדה טקסט בדף"
              className={`min-h-[34px] px-2 rounded-lg border inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                bridge.pickingInPageTarget
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-800'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[440px]:inline">בחר שדה</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSpeech}
            aria-pressed={!speechEnabled}
            aria-label={speechEnabled ? 'השתק הקראה במקביל' : 'הפעל הקראה במקביל'}
            title={speechEnabled ? 'הקראה פעילה (לחץ להשתקה)' : 'מושתק (לחץ להפעלה)'}
            className={`min-h-[34px] px-2 rounded-lg border inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
              speechEnabled
                ? 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D] hover:bg-[#dff2e7]'
                : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
            }`}
          >
            {speechEnabled ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden min-[420px]:inline">
              {speechEnabled ? 'הקראה' : 'מושתק'}
            </span>
          </button>

          {!embedMode && !bridge.extensionConnected && (
            <button
              type="button"
              onClick={downloadConfiguredExtensionZip}
              title="הורד תוסף Chrome לחיבור ישיר לכל חלון טקסט בדפדפן"
              className="min-h-[34px] px-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[460px]:inline">תוסף לכל אתר</span>
            </button>
          )}

          {onOpenAccessibility && (
            <button
              type="button"
              onClick={onOpenAccessibility}
              aria-label="הגדרות נגישות"
              title="נגישות וניקוד"
              className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}

          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-label="הגדרות שליחה למקלדת"
              title="הגדרות מקלדת"
              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                settingsOpen
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>

            {settingsOpen && (
              <div
                dir="rtl"
                role="dialog"
                aria-label="הגדרות מקלדת חיצונית"
                className="absolute left-0 top-[calc(100%+6px)] w-68 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2.5 z-50 text-right"
              >
                <div className="text-xs font-bold text-slate-900">הגדרות הכנסה לכל חלון טקסט</div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={bridge.autoCopyOnSymbolSelect}
                  onClick={() =>
                    bridge.setAutoCopyOnSymbolSelect(!bridge.autoCopyOnSymbolSelect)
                  }
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-right cursor-pointer"
                >
                  <span className="text-[11px] font-semibold text-slate-800">
                    העתק ושלח אוטומטית בכל בחירת סמל
                  </span>
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                      bridge.autoCopyOnSymbolSelect
                        ? 'bg-blue-600 justify-start'
                        : 'bg-slate-300 justify-end'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white" />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={bridge.meetAutoSend}
                  onClick={() => bridge.setMeetAutoSend(!bridge.meetAutoSend)}
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-right cursor-pointer"
                >
                  <span className="text-[11px] font-semibold text-slate-800">
                    שליחה אוטומטית עם Enter בסיום (צ&apos;אטים / Meet)
                  </span>
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                      bridge.meetAutoSend
                        ? 'bg-blue-600 justify-start'
                        : 'bg-slate-300 justify-end'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white" />
                  </span>
                </button>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 block">
                    אופן הכנסת טקסט לשדה היעד
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => bridge.setInsertMode('replace')}
                      className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        bridge.insertMode === 'replace'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      החלף שדה
                    </button>
                    <button
                      type="button"
                      onClick={() => bridge.setInsertMode('append')}
                      className={`py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        bridge.insertMode === 'append'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      הוסף לסמן / לקיים
                    </button>
                  </div>
                </div>

                {!embedMode && bridge.floatingMode === 'in-page' && bridge.inPageTargetLabel && (
                  <button
                    type="button"
                    onClick={bridge.clearInPageTarget}
                    className="w-full py-1.5 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    נתק הצמדה מהשדה הנוכחי ({bridge.inPageTargetLabel})
                  </button>
                )}

                {!embedMode && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <button
                      type="button"
                      onClick={downloadConfiguredExtensionZip}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>הורד תוסף Chrome לכל אתר (.zip)</span>
                    </button>
                    <p className="text-[10px] text-slate-500 leading-snug">
                      מתחבר ישירות לכל חלון טקסט בכל אתר (Gmail, WhatsApp Web, Meet, Docs, טפסים ועוד).
                      חלצו וטענו ב-<code dir="ltr">chrome://extensions</code> עם <strong>Load unpacked</strong>.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {!embedMode && (
            <button
              type="button"
              onClick={bridge.closeFloatingKeyboard}
              aria-label="סגור חלון מקלדת צף"
              title="סגור"
              className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {bridge.pickingInPageTarget && (
        <div className="px-3 py-1.5 bg-blue-600 text-white text-[11px] font-bold flex items-center justify-between gap-2 shrink-0">
          <span>לחצו כעת על כל שדה או תיבת טקסט בדף כדי לחבר אליו את המקלדת</span>
          <button
            type="button"
            onClick={bridge.requestFieldPicker}
            className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white text-[10px] cursor-pointer"
          >
            ביטול
          </button>
        </div>
      )}

      {/* Compact Composer Strip + Quick Copy + Optional Voice Typing Mic */}
      <form
        onSubmit={handleFormSubmit}
        className="p-2 bg-white border-b border-slate-200 space-y-1.5 shrink-0"
      >
        <div className="flex items-stretch gap-1.5">
          <div className="flex-1 min-w-0">
            <ComposerSentenceTray
              compact
              tokens={composerTokens}
              useNiqqud={effectiveNiqqud}
              niqqudLookup={niqqudLookup}
              emptyPlaceholder="בחרו סמלים או הקלידו לשידור לכל חלון טקסט..."
              onReorder={(from, to) =>
                onReorderTokens(reorderComposerTokens(composerTokens, from, to))
              }
              onRemove={onRemoveToken}
              onSpeakToken={(word) => onPreviewSpeak(word)}
              inlineInput={{
                id: embedMode ? 'embed-kb-input' : 'floating-kb-input',
                inputRef,
                value: syncedTextInputValue,
                maxLength: LIMITS.MESSAGE_TEXT_MAX,
                placeholder: 'הקלידו מילה חופשית...',
                ariaLabel: 'משפט לשליחה לחלון הטקסט החיצוני',
                onChange: onSyncedInputChange,
                onKeyDown: handleInputKeyDown,
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => void handleQuickCopyClick()}
            disabled={!hasDraft}
            aria-label="העתק טקסט מהחלון ללוח"
            title="העתק טקסט במהירות"
            className={`min-h-[46px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
              quickCopied
                ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                : 'bg-slate-50 hover:bg-blue-50 border-slate-300/90 hover:border-blue-300 text-slate-800'
            }`}
          >
            {quickCopied ? (
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden min-[340px]:inline">
              {quickCopied ? 'הועתק' : 'העתק'}
            </span>
          </button>

          {voiceTyping?.supported && (
            <button
              type="button"
              onClick={voiceTyping.toggleListening}
              aria-pressed={voiceTyping.listening}
              aria-label={voiceTyping.listening ? 'עצור הקלדה קולית' : 'התחל הקלדה קולית'}
              title={voiceTyping.listening ? 'עצור הקלדה קולית' : 'הקלדה קולית במיקרופון'}
              className={`min-h-[46px] w-[46px] rounded-xl border inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                voiceTyping.listening
                  ? 'bg-rose-600 border-rose-600 text-white animate-pulse shadow-xs'
                  : 'bg-slate-50 hover:bg-blue-50 border-slate-300/90 hover:border-blue-300 text-slate-700 hover:text-blue-700'
              }`}
            >
              {voiceTyping.listening ? (
                <MicOff className="w-4 h-4 shrink-0" />
              ) : (
                <Mic className="w-4 h-4 shrink-0" />
              )}
            </button>
          )}
        </div>

        {voiceTyping?.listening && (
          <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping shrink-0" />
              <span className="truncate">
                {voiceTyping.interimText
                  ? `מזהה דיבור: ${voiceTyping.interimText}`
                  : 'מאזין בעברית... דברו כעת'}
              </span>
            </div>
            <button
              type="button"
              onClick={voiceTyping.toggleListening}
              className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 text-[10px] font-bold shrink-0 cursor-pointer"
            >
              עצור
            </button>
          </div>
        )}

        {voiceTyping?.voiceError && (
          <div
            role="alert"
            className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-semibold flex items-center justify-between gap-2"
          >
            <span className="leading-snug">{voiceTyping.voiceError}</span>
            <button
              type="button"
              onClick={voiceTyping.clearVoiceError}
              aria-label="סגור התראת הקלדה קולית"
              className="text-amber-700 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            disabled={!hasDraft}
            className="flex-1 min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>
              {bridge.extensionConnected
                ? 'הכנס לחלון הטקסט'
                : bridge.floatingMode === 'in-page' && bridge.inPageTargetLabel
                  ? `הכנס אל ${bridge.inPageTargetLabel}`
                  : 'שלח / העתק לחלון טקסט'}
            </span>
          </button>

          <button
            type="button"
            onClick={onUndoLast}
            disabled={!hasDraft}
            aria-label="מחק מילה אחרונה"
            title="מחק אחרון"
            className="w-9 h-[38px] rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <Delete className="w-4 h-4 -scale-x-100" />
          </button>

          <button
            type="button"
            onClick={onClearDraft}
            disabled={!hasDraft}
            aria-label="נקה משפט"
            title="נקה הכל"
            className="w-9 h-[38px] rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>

      {/* Main Accessible SymbolBoard */}
      <div className="flex-1 min-h-0 flex flex-col p-1.5">
        <SymbolBoard
          boardMode="training"
          compactFloating
          portalWindow={bridge.pipWindow}
          onSelectSymbol={onSelectSymbol}
          onPreviewSpeak={onPreviewSpeak}
          onSelectFamily={onSelectFamily}
          customSymbols={customSymbols}
          useNiqqud={effectiveNiqqud}
        />
      </div>
    </div>
  );

  if (!embedMode && bridge.floatingMode === 'pip' && bridge.pipMountNode) {
    return createPortal(content, bridge.pipMountNode);
  }

  return content;
}
