import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ClipboardCheck,
  Delete,
  Download,
  Keyboard,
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
  lastDispatchedText: string;
  lastDispatchStatus: ExternalDispatchStatus;
  statusLabel: string;
  setAutoCopyOnSymbolSelect: (next: boolean) => void;
  setInsertMode: (next: ExternalInsertMode) => void;
  setMeetAutoSend: (next: boolean) => void;
  closeFloatingKeyboard: () => void;
  sendToKeyboard: (rawText: string, overrideMode?: ExternalInsertMode) => Promise<boolean>;
}

interface ExternalKeyboardOverlayProps {
  embedMode?: boolean;
  bridge: ExternalKeyboardBridgeController;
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
  onSendCurrentPhrase: () => void;
  onOpenAccessibility?: () => void;
}

export function ExternalKeyboardOverlay({
  embedMode = false,
  bridge,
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
  onSendCurrentPhrase,
  onOpenAccessibility,
}: ExternalKeyboardOverlayProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const hasDraft = composerTokens.length > 0 || manualText.trim().length > 0;
  const activeOwnerDoc = bridge.pipWindow?.document ?? (typeof document !== 'undefined' ? document : null);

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

  const content = (
    <div
      dir="rtl"
      className={`${
        embedMode || bridge.floatingMode === 'pip'
          ? 'h-full w-full flex flex-col bg-[#f6f8fb] overflow-hidden'
          : 'fixed bottom-3 left-3 z-[65] w-[min(36rem,calc(100vw-1.5rem))] h-[min(78dvh,38rem)] rounded-2xl border border-slate-300 bg-[#f6f8fb] shadow-[0_18px_48px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden'
      }`}
    >
      {/* Slim Top Control Header */}
      <header className="px-2.5 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              bridge.extensionConnected
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : bridge.lastDispatchStatus === 'copied'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-100 text-slate-700'
            }`}
            aria-hidden="true"
          >
            {bridge.extensionConnected ? (
              <PlugZap className="w-4 h-4" />
            ) : bridge.lastDispatchStatus === 'copied' ? (
              <ClipboardCheck className="w-4 h-4" />
            ) : (
              <Keyboard className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">
              מקלדת ל-Meet / Docs
            </div>
            <div
              className={`text-[11px] font-semibold truncate ${
                bridge.extensionConnected
                  ? 'text-emerald-700'
                  : bridge.lastDispatchStatus === 'copied'
                    ? 'text-blue-700'
                    : 'text-slate-500'
              }`}
            >
              {bridge.statusLabel}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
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
            <span className="hidden min-[380px]:inline">
              {speechEnabled ? 'הקראה' : 'מושתק'}
            </span>
          </button>

          {!embedMode && !bridge.extensionConnected && (
            <button
              type="button"
              onClick={downloadConfiguredExtensionZip}
              title="הורד תוסף Chrome ל-Meet ו-Docs"
              className="min-h-[34px] px-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[420px]:inline">תוסף Chrome</span>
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
                className="absolute left-0 top-[calc(100%+6px)] w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2.5 z-50 text-right"
              >
                <div className="text-xs font-bold text-slate-900">הגדרות הכנסה ל-Meet / Docs</div>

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
                    שליחה אוטומטית בצ&apos;אט של Google Meet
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
                    אופן הכנסת טקסט לשדה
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
                      הוסף לקיים
                    </button>
                  </div>
                </div>

                {!embedMode && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <button
                      type="button"
                      onClick={downloadConfiguredExtensionZip}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>הורד תוסף Chrome (.zip)</span>
                    </button>
                    <p className="text-[10px] text-slate-500 leading-snug">
                      חלצו את הקובץ, פתחו ב-Chrome את <code dir="ltr">chrome://extensions</code>,
                      הפעילו <strong>Developer mode</strong> ולחצו <strong>Load unpacked</strong>.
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

      {/* Compact Composer Strip + "שלח למקלדת" */}
      <form
        onSubmit={handleFormSubmit}
        className="p-2 bg-white border-b border-slate-200 space-y-1.5 shrink-0"
      >
        <ComposerSentenceTray
          compact
          tokens={composerTokens}
          useNiqqud={effectiveNiqqud}
          niqqudLookup={niqqudLookup}
          emptyPlaceholder="בחרו סמלים או הקלידו לשידור ל-Meet / Docs..."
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
            ariaLabel: 'משפט לשליחה למקלדת החיצונית',
            onChange: onSyncedInputChange,
            onKeyDown: handleInputKeyDown,
          }}
        />

        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            disabled={!hasDraft}
            className="flex-1 min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>שלח למקלדת</span>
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
