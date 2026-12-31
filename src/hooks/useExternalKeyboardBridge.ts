import { useCallback, useEffect, useRef, useState } from 'react';

export type ExternalInsertMode = 'replace' | 'append';
export type ExternalFloatingMode = 'pip' | 'in-page' | null;
export type ExternalDispatchStatus = 'idle' | 'copied' | 'extension' | 'error';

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

  targetDoc.title = 'חברימ.ות — מקלדת תת״ח ל-Meet / Docs';

  const styleNodes = sourceDoc.querySelectorAll('style, link[rel="stylesheet"]');
  styleNodes.forEach((node) => {
    try {
      targetDoc.head.appendChild(node.cloneNode(true));
    } catch {
      // Ignore cross-origin stylesheet cloning failures
    }
  });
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
  const [lastDispatchedText, setLastDispatchedText] = useState('');
  const [lastDispatchStatus, setLastDispatchStatus] = useState<ExternalDispatchStatus>('idle');
  const [lastTargetHost, setLastTargetHost] = useState<string>('');

  const pipWindowRef = useRef<Window | null>(null);
  pipWindowRef.current = pipWindow;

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

  // Handshake listener for the Chrome Extension (Side Panel or injected relay)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        ok?: boolean;
        target?: string;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (
        data.type === 'HAVERIMOT_AAC_EXTENSION_READY' ||
        data.type === 'HAVERIMOT_AAC_PONG'
      ) {
        setExtensionConnected(true);
      } else if (data.type === 'HAVERIMOT_AAC_ACK') {
        setExtensionConnected(true);
        if (data.ok) {
          setLastDispatchStatus('extension');
          if (data.target) setLastTargetHost(data.target);
        } else {
          setLastDispatchStatus('copied');
        }
      }
    };

    window.addEventListener('message', handleMessage);
    broadcastMessageToTargets({ type: 'HAVERIMOT_AAC_PING' }, pipWindowRef.current);

    return () => {
      window.removeEventListener('message', handleMessage);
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
    setPipWindow(null);
    setPipMountNode(null);
    setFloatingMode(null);
    setFloatingOpen(false);
  }, []);

  const openFloatingKeyboard = useCallback(async () => {
    broadcastMessageToTargets({ type: 'HAVERIMOT_AAC_PING' }, null);

    if (typeof window !== 'undefined' && 'documentPictureInPicture' in window) {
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

      // 2. Broadcast structured HAVERIMOT_AAC_INSERT event for Chrome Extension Side Panel / Content Script
      const payload: HaverimotInsertMessage = {
        type: 'HAVERIMOT_AAC_INSERT',
        text,
        mode: effectiveMode,
        autoSend: meetAutoSend,
      };
      broadcastMessageToTargets(payload, pipWindowRef.current);

      setLastDispatchedText(text);
      if (extensionConnected) {
        setLastDispatchStatus('extension');
      } else if (copied) {
        setLastDispatchStatus('copied');
      } else {
        setLastDispatchStatus('error');
      }

      return copied || extensionConnected;
    },
    [extensionConnected, insertMode, meetAutoSend],
  );

  const statusLabel = extensionConnected
    ? lastTargetHost === 'docs'
      ? 'מחובר לתוסף Chrome · הועתק ללוח (הדבק ב-Docs עם Ctrl+V)'
      : 'מחובר לתוסף Chrome'
    : lastDispatchStatus === 'copied'
      ? 'הועתק ללוח – הדבק עם Ctrl+V'
      : lastDispatchStatus === 'error'
        ? 'יש לאפשר גישה ללוח כדי להעתיק אוטומטית'
        : 'מוכן להעתקה ללוח (Ctrl+V)';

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
    lastDispatchedText,
    lastDispatchStatus,
    statusLabel,
    setAutoCopyOnSymbolSelect,
    setInsertMode,
    setMeetAutoSend,
    openFloatingKeyboard,
    closeFloatingKeyboard,
    toggleFloatingKeyboard,
    sendToKeyboard,
  };
}
