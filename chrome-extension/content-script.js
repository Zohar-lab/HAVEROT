(() => {
  if (window.__HAVERIMOT_CONTENT_SCRIPT_READY__) {
    return;
  }
  window.__HAVERIMOT_CONTENT_SCRIPT_READY__ = true;

  let lastFocusedEditable = null;

  function isEditableElement(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      const textTypes = ['text', 'search', 'url', 'email', 'tel', ''];
      return textTypes.includes(type) && !el.disabled && !el.readOnly;
    }
    return false;
  }

  document.addEventListener(
    'focusin',
    (e) => {
      if (isEditableElement(e.target)) {
        lastFocusedEditable = e.target;
      }
    },
    true,
  );

  function showPageToast(message, tone = 'info') {
    const existing = document.getElementById('haverimot-aac-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'haverimot-aac-toast';
    toast.dir = 'rtl';
    toast.textContent = message;
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '24px',
      left: '24px',
      zIndex: '2147483647',
      maxWidth: '340px',
      padding: '10px 14px',
      borderRadius: '12px',
      fontFamily: 'Assistant, Heebo, system-ui, sans-serif',
      fontSize: '13px',
      fontWeight: '700',
      lineHeight: '1.4',
      color: '#ffffff',
      backgroundColor: tone === 'warn' ? '#1e293b' : '#0f172a',
      border: '1px solid rgba(255,255,255,0.18)',
      boxShadow: '0 10px 30px rgba(15, 23, 42, 0.28)',
      pointerEvents: 'none',
    });

    document.body.appendChild(toast);
    window.setTimeout(() => {
      toast.remove();
    }, 3400);
  }

  async function writeClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function setNativeTextValue(el, nextValue) {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }

    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        data: nextValue,
        inputType: 'insertText',
      }),
    );
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function insertIntoEditable(el, text, mode) {
    if (!el) return false;
    el.focus();

    if (el.isContentEditable) {
      if (mode === 'replace') {
        el.textContent = text;
      } else {
        const current = el.textContent || '';
        const sep = current && !current.endsWith(' ') ? ' ' : '';
        el.textContent = `${current}${sep}${text}`;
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

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const current = el.value || '';
      let nextValue = text;
      if (mode === 'append' && current) {
        const sep = current.endsWith(' ') ? '' : ' ';
        nextValue = `${current}${sep}${text}`;
      }
      setNativeTextValue(el, nextValue);
      try {
        el.setSelectionRange?.(nextValue.length, nextValue.length);
      } catch {
        // Ignore selection errors on unsupported input types
      }
      return true;
    }

    return false;
  }

  function findGoogleMeetChatBox() {
    const selectors = [
      'textarea[name="chatTextInput"]',
      'textarea[aria-label*="צ\'אט"]',
      'textarea[aria-label*="הודעה"]',
      'textarea[aria-label*="Send a message"]',
      'textarea[aria-label*="Chat"]',
      '[contenteditable="true"][role="textbox"]',
      'textarea',
    ];
    for (const sel of selectors) {
      const candidates = document.querySelectorAll(sel);
      for (const el of candidates) {
        if (el instanceof HTMLElement && el.offsetParent !== null && isEditableElement(el)) {
          return el;
        }
      }
    }
    if (isEditableElement(document.activeElement)) return document.activeElement;
    if (isEditableElement(lastFocusedEditable)) return lastFocusedEditable;
    return null;
  }

  function trySubmitGoogleMeetChat(inputEl) {
    const sendSelectors = [
      'button[aria-label*="שליחת הודעה"]',
      'button[aria-label*="שלח"]',
      'button[aria-label*="Send a message"]',
      'button[data-tooltip*="Send"]',
    ];
    for (const sel of sendSelectors) {
      const btn = document.querySelector(sel);
      if (btn instanceof HTMLButtonElement && !btn.disabled && btn.offsetParent !== null) {
        btn.click();
        return true;
      }
    }
    if (inputEl) {
      inputEl.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
        }),
      );
      return true;
    }
    return false;
  }

  async function handleInsert(text, mode, autoSend) {
    const host = location.hostname;

    // 1. Google Meet
    if (host.includes('meet.google.com')) {
      const chatBox = findGoogleMeetChatBox();
      if (!chatBox) {
        await writeClipboard(text);
        showPageToast(
          'הטקסט הועתק ללוח — פתחו את חלונית הצ׳אט ב-Meet והדביקו (Ctrl+V)',
          'warn',
        );
        return { ok: false, target: 'meet' };
      }

      const inserted = insertIntoEditable(chatBox, text, mode);
      if (inserted && autoSend) {
        window.setTimeout(() => {
          trySubmitGoogleMeetChat(chatBox);
        }, 50);
      }
      if (inserted) {
        showPageToast(
          autoSend ? 'הטקסט הוכנס ונשלח בצ׳אט' : 'הטקסט הוכנס לתיבת הצ׳אט ב-Meet',
        );
      }
      return { ok: inserted, target: 'meet' };
    }

    // 2. Google Docs (Canvas document surface)
    if (host.includes('docs.google.com')) {
      await writeClipboard(text);
      let pasted = false;
      try {
        // Attempt native paste where permitted; Docs normally restricts synthetic paste to clipboard + Ctrl+V
        pasted = document.execCommand('paste');
      } catch {
        pasted = false;
      }
      showPageToast(
        pasted
          ? 'הטקסט הודבק למסמך Google Docs'
          : 'הועתק ללוח — הדבק ב-Google Docs עם Ctrl+V',
        pasted ? 'info' : 'warn',
      );
      return { ok: true, target: 'docs' };
    }

    // 3. Generic websites (active input / textarea / contenteditable)
    const targetEl = isEditableElement(document.activeElement)
      ? document.activeElement
      : isEditableElement(lastFocusedEditable)
        ? lastFocusedEditable
        : null;

    if (targetEl && insertIntoEditable(targetEl, text, mode)) {
      showPageToast('הטקסט הוכנס לשדה הפעיל');
      return { ok: true, target: 'generic' };
    }

    await writeClipboard(text);
    showPageToast('סמנו שדה כתיבה והדביקו עם Ctrl+V (הטקסט הועתק)', 'warn');
    return { ok: false, target: 'clipboard' };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.action !== 'INSERT_AAC_TEXT') return false;
    void handleInsert(message.text || '', message.mode || 'replace', Boolean(message.autoSend))
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false, target: 'clipboard' }));
    return true;
  });
})();
