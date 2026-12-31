import { useCallback, useEffect, useRef, useState } from 'react';

export type ExternalInsertMode = 'replace' | 'append';
export type ExternalFloatingMode = 'pip' | 'in-page' | null;
export type ExternalDispatchStatus = 'idle' | 'copied' | 'injected' | 'extension' | 'error';

export interface HaverimotInsertMessage {
  type: 'HAVERIMOT_AAC_INSERT';
  text: string;
  mode: ExternalInsertMode;
  autoSend?: boolean;
}

interface DocumentPictureInPictureApi {
  window: Window | null;
  requestWindow: (options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
  }) => Promise<Window>;
}

const AUTO_COPY_STORAGE_KEY = 'kesher_haifa_ext_kb_auto_copy';
const INSERT_MODE_STORAGE_KEY = 'kesher_haifa_ext_kb_insert_mode';
const MEET_AUTO_SEND_STORAGE_KEY = 'kesher_haifa_ext_kb_meet_autosend';
const BROADCAST_CHANNEL_NAME = 'haverimot_aac_keyboard';

function loadBoolPref(key: string, fallback: boolean): boolean {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function loadInsertModePref(): ExternalInsertMode {
  try {
    if (typeof localStorage === 'undefined') return 'replace';
    const raw = localStorage.getItem(INSERT_MODE_STORAGE_KEY);
    return raw === 'append' ? 'append' : 'replace';
  } catch {
    return 'replace';
  }
}

function cloneDocumentStylesIntoPip(sourceDoc: Document, targetDoc: Document) {
  targetDoc.documentElement.lang = sourceDoc.documentElement.lang || 'he';
  targetDoc.documentElement.dir = sourceDoc.documentElement.dir || 'rtl';
  targetDoc.documentElement.className = sourceDoc.documentElement.className;

  for (const attr of ['data-os', 'data-input-mode', 'data-detail-level']) {
    const val = sourceDoc.documentElement.getAttribute(attr);
    if (val) targetDoc.documentElement.setAttribute(attr, val);
  }

  targetDoc.title = 'חברימ.ות — מקלדת וירטואלית לכל חלון טקסט';

  const styleNodes = sourceDoc.querySelectorAll('style, link[rel="stylesheet"]');
  styleNodes.forEach((node) => {
    try {
      targetDoc.head.appendChild(node.cloneNode(true));
    } catch {
      // Ignore cross-origin stylesheet cloning failures
    }
  });
}

function isEligiblePageEditable(el: EventTarget | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (!el.isConnected) return false;
  if (el.closest('[data-haverimot-keyboard-overlay="true"]')) return false;
  if (el.id === 'practice-manual-input') return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;

  if (el.isContentEditable) {
    return el.getAttribute('contenteditable') !== 'false';
  }
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled && !el.readOnly;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    const textTypes = ['text', 'search', 'url', 'email', 'tel', 'number', ''];
    return textTypes.includes(type) && !el.disabled && !el.readOnly;
  }
  return false;
}

function describeInPageElement(el: HTMLElement): string {
  const candidates = [
    el.getAttribute('aria-label'),
    el.getAttribute('placeholder'),
    el.getAttribute('title'),
    el.getAttribute('name'),
  ];
  for (const raw of candidates) {
    const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
    if (cleaned) return cleaned.slice(0, 36);
  }
  if (el.tagName === 'TEXTAREA') return 'תיבת טקסט בדף';
  if (el.tagName === 'INPUT') return 'שדה טקסט בדף';
  return 'עורך טקסט בדף';
}

function insertIntoPageElement(
  el: HTMLElement,
  text: string,
  mode: ExternalInsertMode,
): boolean {
  if (!el.isConnected) return false;
  try {
    el.focus();

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');

      let nextValue = text;
      let nextCaret = text.length;
      if (mode === 'append') {
        const current = el.value || '';
        let start = current.length;
        let end = current.length;
        try {
          if (typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
            start = el.selectionStart;
            end = el.selectionEnd;
          }
        } catch {
          // Ignore selection read errors
        }
        const before = current.slice(0, start);
        const after = current.slice(end);
        const needLeftSpace = before.length > 0 && !/\s$/.test(before);
        const needRightSpace = after.length > 0 && !/^\s/.test(after);
        const chunk = `${needLeftSpace ? ' ' : ''}${text}${needRightSpace ? ' ' : ''}`;
        nextValue = `${before}${chunk}${after}`;
        nextCaret = before.length + chunk.length - (needRightSpace ? 1 : 0);
      }

      if (descriptor && typeof descriptor.set === 'function') {
        descriptor.set.call(el, nextValue);
      } else {
        el.value = nextValue;
      }

      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          data: text,
          inputType: 'insertText',
        }),
      );
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try {
        el.setSelectionRange?.(nextCaret, nextCaret);
      } catch {
        // Ignore selection errors on email/number inputs
      }
      return true;
    }

    if (el.isContentEditable) {
      if (mode === 'replace') {
        el.textContent = text;
      } else {
        const prev = el.textContent || '';
        const sep = prev && !/\s$/.test(prev) ? ' ' : '';
        el.textContent = `${prev}${sep}${text}`;
      }
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          data: text,
          inputType: 'insertText',
        }),
      );
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function copyTextWithFallback(
  text: string,
  targetDoc: Document = document,
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (common inside PiP or unfocussed windows)
    }
  }

  try {
    const ta = targetDoc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    targetDoc.body.appendChild(ta);
    ta.select();
    const ok = targetDoc.execCommand('copy');
    targetDoc.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function broadcastMessageToTargets(
  payload: unknown,
  pipWin: Window | null,
  channel: BroadcastChannel | null,
) {
  if (typeof window === 'undefined') return;
  try {
    window.postMessage(payload, '*');
  } catch {
    // Ignore local postMessage errors
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*');
    }
  } catch {
    // Ignore cross-origin parent postMessage errors
  }
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, '*');
    }
  } catch {
    // Ignore cross-origin opener errors
  }
  try {
    if (pipWin && !pipWin.closed) {
      pipWin.postMessage(payload, '*');
    }
  } catch {
    // Ignore PiP postMessage errors
  }
  try {
    channel?.postMessage(payload);
  } catch {
    // Ignore BroadcastChannel post errors
  }
}

export function isDocumentPipSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'documentPictureInPicture' in window;
}

export function useExternalKeyboardBridge() {
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [floatingMode, setFloatingMode] = useState<ExternalFloatingMode>(null);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipMountNode, setPipMountNode] = useState<HTMLElement | null>(null);

  const [autoCopyOnSymbolSelect, setAutoCopyOnSymbolSelectState] = useState<boolean>(() =>
    loadBoolPref(AUTO_COPY_STORAGE_KEY, false),
  );
  const [insertMode, setInsertModeState] = useState<ExternalInsertMode>(() =>
    loadInsertModePref(),
  );
  const [meetAutoSend, setMeetAutoSendState] = useState<boolean>(() =>
    loadBoolPref(MEET_AUTO_SEND_STORAGE_KEY, false),
  );

  const [extensionConnected, setExtensionConnected] = useState(false);
  const [externalHostConnected, setExternalHostConnected] = useState(false);
  const [lastDispatchedText, setLastDispatchedText] = useState('');
  const [lastDispatchStatus, setLastDispatchStatus] = useState<ExternalDispatchStatus>('idle');
  const [lastTargetHost, setLastTargetHost] = useState<string>('');
  const [targetFieldLabel, setTargetFieldLabel] = useState<string>('');
  const [inPageTargetLabel, setInPageTargetLabel] = useState<string>('');
  const [pickingInPageTarget, setPickingInPageTarget] = useState(false);

  const pipWindowRef = useRef<Window | null>(null);
  pipWindowRef.current = pipWindow;

  const inPageTargetRef = useRef<HTMLElement | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);

  const setAutoCopyOnSymbolSelect = useCallback((next: boolean) => {
    setAutoCopyOnSymbolSelectState(next);
    try {
      localStorage.setItem(AUTO_COPY_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const setInsertMode = useCallback((next: ExternalInsertMode) => {
    setInsertModeState(next);
    try {
      localStorage.setItem(INSERT_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
  }, []);

  const setMeetAutoSend = useCallback((next: boolean) => {
    setMeetAutoSendState(next);
    try {
      localStorage.setItem(MEET_AUTO_SEND_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  // Track external text fields inside the current page whenever user focuses them
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const handleFocusIn = (e: FocusEvent) => {
      if (isEligiblePageEditable(e.target)) {
        inPageTargetRef.current = e.target;
        setInPageTargetLabel(describeInPageElement(e.target));
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);
    return () => {
      document.removeEventListener('focusin', handleFocusIn, true);
    };
  }, []);

  // Interactive click-to-pick mode for in-page text boxes (without extension)
  useEffect(() => {
    if (!pickingInPageTarget || typeof document === 'undefined') return undefined;

    const handlePickClick = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof HTMLElement && target.closest('[data-haverimot-keyboard-overlay="true"]')) {
        return;
      }
      if (isEligiblePageEditable(target)) {
        e.preventDefault();
        e.stopPropagation();
        inPageTargetRef.current = target;
        setInPageTargetLabel(describeInPageElement(target));
        setPickingInPageTarget(false);
        target.focus();
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickingInPageTarget(false);
      }
    };

    document.addEventListener('click', handlePickClick, true);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('click', handlePickClick, true);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [pickingInPageTarget]);

  // Handshake listener for Chrome Extension, Opener/Parent window, and BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      try {
        channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        broadcastRef.current = channel;
      } catch {
        channel = null;
      }
    }

    const handlePayload = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const msg = data as {
        type?: string;
        ok?: boolean;
        target?: string;
        targetHost?: string;
        fieldLabel?: string;
      };

      if (msg.type === 'HAVERIMOT_AAC_EXTENSION_READY') {
        setExtensionConnected(true);
        if (typeof msg.targetHost === 'string') setLastTargetHost(msg.targetHost);
        if (typeof msg.fieldLabel === 'string') setTargetFieldLabel(msg.fieldLabel);
      } else if (msg.type === 'HAVERIMOT_AAC_TARGET_INFO') {
        setExtensionConnected(true);
        if (typeof msg.targetHost === 'string') setLastTargetHost(msg.targetHost);
        if (typeof msg.fieldLabel === 'string') setTargetFieldLabel(msg.fieldLabel);
      } else if (msg.type === 'HAVERIMOT_AAC_PONG') {
        setExternalHostConnected(true);
        if (typeof msg.targetHost === 'string') setLastTargetHost(msg.targetHost);
        if (typeof msg.fieldLabel === 'string') setTargetFieldLabel(msg.fieldLabel);
      } else if (msg.type === 'HAVERIMOT_AAC_ACK') {
        setExtensionConnected(true);
        if (typeof msg.targetHost === 'string') {
          setLastTargetHost(msg.targetHost);
        } else if (typeof msg.target === 'string') {
          setLastTargetHost(msg.target);
        }
        if (typeof msg.fieldLabel === 'string') {
          setTargetFieldLabel(msg.fieldLabel);
        }
        if (msg.ok) {
          setLastDispatchStatus('extension');
        } else {
          setLastDispatchStatus('copied');
        }
      }
    };

    const handleWindowMessage = (event: MessageEvent) => {
      handlePayload(event.data);
    };

    const handleChannelMessage = (event: MessageEvent) => {
      handlePayload(event.data);
    };

    window.addEventListener('message', handleWindowMessage);
    channel?.addEventListener('message', handleChannelMessage);
    broadcastMessageToTargets({ type: 'HAVERIMOT_AAC_PING' }, pipWindowRef.current, channel);

    return () => {
      window.removeEventListener('message', handleWindowMessage);
      channel?.removeEventListener('message', handleChannelMessage);
      channel?.close();
      broadcastRef.current = null;
    };
  }, []);

  const closeFloatingKeyboard = useCallback(() => {
    const activePip = pipWindowRef.current;
    if (activePip && !activePip.closed) {
      try {
        activePip.close();
      } catch {
        // Ignore close errors
      }
    }
    setPickingInPageTarget(false);
    setPipWindow(null);
    setPipMountNode(null);
    setFloatingMode(null);
    setFloatingOpen(false);
  }, []);

  const openFloatingKeyboard = useCallback(async (preferInPage = false) => {
    broadcastMessageToTargets(
      { type: 'HAVERIMOT_AAC_PING' },
      null,
      broadcastRef.current,
    );

    if (!preferInPage && typeof window !== 'undefined' && 'documentPictureInPicture' in window) {
      const docPip = (
        window as Window & { documentPictureInPicture?: DocumentPictureInPictureApi }
      ).documentPictureInPicture;

      if (docPip) {
        try {
          if (docPip.window && !docPip.window.closed) {
            docPip.window.focus();
            setFloatingOpen(true);
            setFloatingMode('pip');
            return;
          }

          const newPipWin = await docPip.requestWindow({
            width: 560,
            height: 640,
          });
          cloneDocumentStylesIntoPip(document, newPipWin.document);
          newPipWin.document.body.className =
            'bg-[#f6f8fb] text-slate-900 antialiased overflow-hidden m-0 p-0';

          const mountEl = newPipWin.document.createElement('div');
          mountEl.id = 'haverimot-pip-keyboard-root';
          mountEl.className = 'h-screen w-screen flex flex-col overflow-hidden';
          newPipWin.document.body.appendChild(mountEl);

          newPipWin.addEventListener('pagehide', () => {
            setPipWindow(null);
            setPipMountNode(null);
            setFloatingMode(null);
            setFloatingOpen(false);
          });

          setPipWindow(newPipWin);
          setPipMountNode(mountEl);
          setFloatingMode('pip');
          setFloatingOpen(true);
          return;
        } catch {
          // Fall back cleanly to compact in-page floating panel if PiP is blocked/unsupported
        }
      }
    }

    setPipWindow(null);
    setPipMountNode(null);
    setFloatingMode('in-page');
    setFloatingOpen(true);
  }, []);

  const toggleFloatingKeyboard = useCallback(() => {
    if (floatingOpen) {
      closeFloatingKeyboard();
    } else {
      void openFloatingKeyboard();
    }
  }, [closeFloatingKeyboard, floatingOpen, openFloatingKeyboard]);

  const requestFieldPicker = useCallback(() => {
    if (extensionConnected) {
      broadcastMessageToTargets(
        { type: 'HAVERIMOT_AAC_PICK_TARGET' },
        pipWindowRef.current,
        broadcastRef.current,
      );
      return;
    }
    setPickingInPageTarget((prev) => !prev);
  }, [extensionConnected]);

  const clearInPageTarget = useCallback(() => {
    inPageTargetRef.current = null;
    setInPageTargetLabel('');
    setPickingInPageTarget(false);
  }, []);

  useEffect(() => {
    return () => {
      const activePip = pipWindowRef.current;
      if (activePip && !activePip.closed) {
        try {
          activePip.close();
        } catch {
          // Ignore unmount close errors
        }
      }
    };
  }, []);

  const copyTextToClipboard = useCallback(async (rawText: string): Promise<boolean> => {
    const text = rawText.trim();
    if (!text) return false;

    const targetDoc = pipWindowRef.current?.document ?? document;
    let copied = await copyTextWithFallback(text, targetDoc);
    if (!copied && targetDoc !== document) {
      copied = await copyTextWithFallback(text, document);
    }

    broadcastMessageToTargets(
      { type: 'HAVERIMOT_AAC_COPY', text },
      pipWindowRef.current,
      broadcastRef.current,
    );

    setLastDispatchedText(text);
    setLastDispatchStatus(copied || extensionConnected ? 'copied' : 'error');
    return copied || extensionConnected;
  }, [extensionConnected]);

  const sendToKeyboard = useCallback(
    async (rawText: string, overrideMode?: ExternalInsertMode): Promise<boolean> => {
      const text = rawText.trim();
      if (!text) return false;

      const effectiveMode = overrideMode ?? insertMode;
      const targetDoc = pipWindowRef.current?.document ?? document;

      // 1. Copy to clipboard (trying both active PiP doc and main doc if needed)
      let copied = await copyTextWithFallback(text, targetDoc);
      if (!copied && targetDoc !== document) {
        copied = await copyTextWithFallback(text, document);
      }

      // 2. If user is targeting an in-page text field outside the keyboard overlay, inject directly
      let injectedInPage = false;
      const candidateEl = inPageTargetRef.current;
      if (
        floatingMode === 'in-page' &&
        candidateEl &&
        candidateEl.isConnected &&
        insertIntoPageElement(candidateEl, text, effectiveMode)
      ) {
        injectedInPage = true;
      }

      // 3. Broadcast structured HAVERIMOT_AAC_INSERT event for Chrome Extension, iframe parent, opener, & BroadcastChannel
      const payload: HaverimotInsertMessage = {
        type: 'HAVERIMOT_AAC_INSERT',
        text,
        mode: effectiveMode,
        autoSend: meetAutoSend,
      };
      broadcastMessageToTargets(payload, pipWindowRef.current, broadcastRef.current);

      setLastDispatchedText(text);
      if (extensionConnected) {
        setLastDispatchStatus('extension');
      } else if (injectedInPage) {
        setLastDispatchStatus('injected');
      } else if (copied) {
        setLastDispatchStatus('copied');
      } else {
        setLastDispatchStatus('error');
      }

      return copied || injectedInPage || extensionConnected || externalHostConnected;
    },
    [extensionConnected, externalHostConnected, floatingMode, insertMode, meetAutoSend],
  );

  const statusLabel = extensionConnected
    ? lastTargetHost === 'docs' || lastTargetHost.includes('docs.google.com')
      ? 'מחובר אל: Google Docs · הועתק ללוח (הדבק עם Ctrl+V)'
      : targetFieldLabel && lastTargetHost
        ? `מחובר אל: ${targetFieldLabel} (${lastTargetHost})`
        : lastTargetHost
          ? `מחובר אל: ${lastTargetHost}`
          : 'מחובר לתוסף Chrome · מוכן לכל חלון טקסט'
    : floatingMode === 'in-page' && inPageTargetLabel
      ? `מחובר לשדה בדף: ${inPageTargetLabel}`
      : externalHostConnected
        ? 'מחובר לחלון טקסט חיצוני'
        : lastDispatchStatus === 'injected'
          ? `הוכנס אל: ${inPageTargetLabel || 'שדה הטקסט'}`
          : lastDispatchStatus === 'copied'
            ? 'הועתק ללוח – הדבק בכל חלון טקסט (Ctrl+V)'
            : lastDispatchStatus === 'error'
              ? 'יש לאפשר גישה ללוח כדי להעתיק אוטומטית'
              : floatingMode === 'pip'
                ? 'חלון צף מעל כל תוכנה · הדבקה אוטומטית ללוח (Ctrl+V)'
                : 'מוכן לחיבור לכל חלון טקסט (Ctrl+V או תוסף Chrome)';

  return {
    floatingOpen,
    floatingMode,
    pipWindow,
    pipMountNode,
    pipSupported: isDocumentPipSupported(),
    autoCopyOnSymbolSelect,
    insertMode,
    meetAutoSend,
    extensionConnected,
    externalHostConnected,
    inPageTargetLabel,
    pickingInPageTarget,
    lastDispatchedText,
    lastDispatchStatus,
    targetFieldLabel,
    lastTargetHost,
    statusLabel,
    setAutoCopyOnSymbolSelect,
    setInsertMode,
    setMeetAutoSend,
    openFloatingKeyboard,
    closeFloatingKeyboard,
    toggleFloatingKeyboard,
    requestFieldPicker,
    clearInPageTarget,
    copyTextToClipboard,
    sendToKeyboard,
  };
}
