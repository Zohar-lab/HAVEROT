(() => {
  if (window.__HAVERIMOT_CONTENT_SCRIPT_READY__) {
    return;
  }
  window.__HAVERIMOT_CONTENT_SCRIPT_READY__ = true;

  let lastFocusedEditable = null;
  let pinnedEditable = null;
  let lastFocusTs = 0;
  let lastSelectionRange = null;
  let pickerActive = false;
  let pickerHighlightBox = null;
  let pickerBanner = null;
  let currentPickerCandidate = null;

  function getDeepActiveElement(root = document) {
    let active = root.activeElement || null;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active;
  }

  function isEditableElement(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    if (!el.isConnected) return false;
    if (el.closest?.('#haverimot-aac-picker-banner')) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;

    if (el.isContentEditable) {
      return el.getAttribute('contenteditable') !== 'false';
    }

    const tag = el.tagName;
    if (tag === 'TEXTAREA') {
      return !el.disabled && !el.readOnly;
    }
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      const textTypes = ['text', 'search', 'url', 'email', 'tel', 'number', ''];
      return textTypes.includes(type) && !el.disabled && !el.readOnly;
    }
    if (el.getAttribute('role') === 'textbox') {
      return el.getAttribute('aria-readonly') !== 'true';
    }
    return false;
  }

  function isVisibleElement(el) {
    if (!el || !(el instanceof HTMLElement) || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findClosestEditable(startNode) {
    let cur = startNode instanceof Element ? startNode : startNode?.parentElement || null;
    while (cur && cur instanceof HTMLElement) {
      if (isEditableElement(cur)) {
        // For contenteditable sub-elements, walk up to the root contenteditable host
        let host = cur;
        while (
          host.parentElement instanceof HTMLElement &&
          host.parentElement.isContentEditable &&
          host.parentElement.getAttribute('contenteditable') !== 'false'
        ) {
          host = host.parentElement;
        }
        return host;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function describeEditable(el) {
    if (!el || !(el instanceof HTMLElement)) return '';
    const candidates = [
      el.getAttribute('aria-label'),
      el.getAttribute('placeholder'),
      el.getAttribute('title'),
      el.getAttribute('name'),
      el.id && !/^\d+$/.test(el.id) ? el.id : '',
    ];
    for (const raw of candidates) {
      const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
      if (cleaned) return cleaned.slice(0, 48);
    }
    if (el.tagName === 'TEXTAREA') return 'תיבת טקסט';
    if (el.tagName === 'INPUT') return 'שדה טקסט';
    return 'עורך טקסט';
  }

  function saveSelectionIfInside(el) {
    if (!el || !el.isContentEditable) return;
    try {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        lastSelectionRange = range.cloneRange();
      }
    } catch {
      // Ignore cross-root selection errors
    }
  }

  function rememberFocusedEditable(target) {
    const editable = findClosestEditable(target);
    if (editable && isEditableElement(editable)) {
      lastFocusedEditable = editable;
      lastFocusTs = Date.now();
      saveSelectionIfInside(editable);
    }
  }

  document.addEventListener(
    'focusin',
    (e) => {
      rememberFocusedEditable(e.target);
    },
    true,
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (pickerActive) return;
      rememberFocusedEditable(e.target);
    },
    true,
  );

  document.addEventListener(
    'selectionchange',
    () => {
      const active = getDeepActiveElement();
      const editable = findClosestEditable(active);
      if (editable) {
        lastFocusedEditable = editable;
        lastFocusTs = Date.now();
        saveSelectionIfInside(editable);
      }
    },
    true,
  );

  function showPageToast(message, tone = 'info') {
    if (window !== window.top) return;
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

    try {
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          data: nextValue,
          inputType: 'insertText',
        }),
      );
    } catch {
      // Ignore synthetic beforeinput failure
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
        data: nextValue,
        inputType: 'insertText',
      }),
    );
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function insertIntoContentEditable(el, text, mode) {
    el.focus();

    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      if (mode === 'replace') {
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
      } else if (
        lastSelectionRange &&
        el.contains(lastSelectionRange.commonAncestorContainer)
      ) {
        sel.removeAllRanges();
        sel.addRange(lastSelectionRange);
      } else {
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    let textToInsert = text;
    if (mode === 'append') {
      const existing = el.textContent || '';
      if (existing.length > 0 && !/\s$/.test(existing)) {
        textToInsert = ` ${text}`;
      }
    }

    const prevText = el.textContent || '';
    let insertedByCommand = false;
    try {
      insertedByCommand = document.execCommand('insertText', false, textToInsert);
    } catch {
      insertedByCommand = false;
    }

    if (insertedByCommand) {
      const afterText = el.textContent || '';
      if (
        (mode === 'replace' && afterText.trim() === text.trim()) ||
        (mode === 'append' && afterText !== prevText)
      ) {
        saveSelectionIfInside(el);
        return true;
      }
    }

    // Fallback when execCommand does not update custom editors
    try {
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          data: textToInsert,
          inputType: 'insertText',
        }),
      );
    } catch {
      // Ignore synthetic beforeinput failure
    }

    if (mode === 'replace') {
      el.textContent = text;
    } else if (sel && sel.rangeCount > 0) {
      const activeRange = sel.getRangeAt(0);
      if (el.contains(activeRange.commonAncestorContainer)) {
        activeRange.deleteContents();
        const node = document.createTextNode(textToInsert);
        activeRange.insertNode(node);
        activeRange.setStartAfter(node);
        activeRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(activeRange);
      } else {
        el.textContent = `${prevText}${textToInsert}`;
      }
    } else {
      el.textContent = `${prevText}${textToInsert}`;
    }

    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        data: textToInsert,
        inputType: 'insertText',
      }),
    );
    el.dispatchEvent(new Event('change', { bubbles: true }));
    saveSelectionIfInside(el);
    return true;
  }

  function insertIntoInputOrTextarea(el, text, mode) {
    el.focus();

    if (mode === 'replace') {
      setNativeTextValue(el, text);
      try {
        el.setSelectionRange?.(text.length, text.length);
      } catch {
        // Ignore selection errors on unsupported input types (e.g., email/number)
      }
      return true;
    }

    const current = el.value || '';
    let start = current.length;
    let end = current.length;
    try {
      if (typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
        start = el.selectionStart;
        end = el.selectionEnd;
      }
    } catch {
      // Fallback to end of input
    }

    const before = current.slice(0, start);
    const after = current.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);
    const chunk = `${needsLeadingSpace ? ' ' : ''}${text}${needsTrailingSpace ? ' ' : ''}`;
    const nextValue = `${before}${chunk}${after}`;
    const nextCaret = before.length + chunk.length - (needsTrailingSpace ? 1 : 0);

    setNativeTextValue(el, nextValue);
    try {
      el.setSelectionRange?.(nextCaret, nextCaret);
    } catch {
      // Ignore selection errors on unsupported input types
    }
    return true;
  }

  function insertIntoEditable(el, text, mode) {
    if (!el || !el.isConnected) return false;

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      return insertIntoInputOrTextarea(el, text, mode);
    }

    if (el.isContentEditable || el.getAttribute('role') === 'textbox') {
      return insertIntoContentEditable(el, text, mode);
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
        if (el instanceof HTMLElement && isVisibleElement(el) && isEditableElement(el)) {
          return el;
        }
      }
    }
    return null;
  }

  function findGenericVisibleEditable() {
    const candidates = document.querySelectorAll(
      'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="email"], input[type="tel"], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]',
    );
    let fallback = null;
    for (const raw of candidates) {
      const el = findClosestEditable(raw);
      if (!el || !isEditableElement(el) || !isVisibleElement(el)) continue;
      if (el === getDeepActiveElement()) return el;
      if (!fallback) fallback = el;
    }
    return fallback;
  }

  function resolveBestEditable() {
    if (pinnedEditable && isEditableElement(pinnedEditable) && isVisibleElement(pinnedEditable)) {
      return pinnedEditable;
    }
    const active = findClosestEditable(getDeepActiveElement());
    if (active && isEditableElement(active) && isVisibleElement(active)) {
      return active;
    }
    if (
      lastFocusedEditable &&
      isEditableElement(lastFocusedEditable) &&
      isVisibleElement(lastFocusedEditable)
    ) {
      return lastFocusedEditable;
    }
    if (location.hostname.includes('meet.google.com')) {
      const meetBox = findGoogleMeetChatBox();
      if (meetBox) return meetBox;
    }
    return findGenericVisibleEditable();
  }

  function trySubmitGoogleMeetOrEnter(inputEl) {
    if (location.hostname.includes('meet.google.com')) {
      const sendSelectors = [
        'button[aria-label*="שליחת הודעה"]',
        'button[aria-label*="שלח"]',
        'button[aria-label*="Send a message"]',
        'button[data-tooltip*="Send"]',
      ];
      for (const sel of sendSelectors) {
        const btn = document.querySelector(sel);
        if (btn instanceof HTMLButtonElement && !btn.disabled && isVisibleElement(btn)) {
          btn.click();
          return true;
        }
      }
    }

    if (inputEl) {
      for (const eventName of ['keydown', 'keypress', 'keyup']) {
        inputEl.dispatchEvent(
          new KeyboardEvent(eventName, {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
      return true;
    }
    return false;
  }

  function cleanupFieldPicker() {
    pickerActive = false;
    currentPickerCandidate = null;
    if (pickerHighlightBox) {
      pickerHighlightBox.remove();
      pickerHighlightBox = null;
    }
    if (pickerBanner) {
      pickerBanner.remove();
      pickerBanner = null;
    }
    document.removeEventListener('pointermove', onPickerPointerMove, true);
    document.removeEventListener('click', onPickerClick, true);
    document.removeEventListener('keydown', onPickerKeyDown, true);
  }

  function updatePickerHighlight(el) {
    if (!pickerHighlightBox) {
      pickerHighlightBox = document.createElement('div');
      pickerHighlightBox.id = 'haverimot-aac-picker-box';
      Object.assign(pickerHighlightBox.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483646',
        border: '3px solid #2563eb',
        borderRadius: '8px',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        transition: 'all 60ms ease',
      });
      document.documentElement.appendChild(pickerHighlightBox);
    }
    if (!el || !isVisibleElement(el)) {
      pickerHighlightBox.style.display = 'none';
      return;
    }
    const rect = el.getBoundingClientRect();
    pickerHighlightBox.style.display = 'block';
    pickerHighlightBox.style.top = `${Math.max(0, rect.top - 2)}px`;
    pickerHighlightBox.style.left = `${Math.max(0, rect.left - 2)}px`;
    pickerHighlightBox.style.width = `${rect.width + 4}px`;
    pickerHighlightBox.style.height = `${rect.height + 4}px`;
  }

  function findEditableAtPoint(clientX, clientY, fallbackTarget) {
    const fromTarget = findClosestEditable(fallbackTarget);
    if (fromTarget && isEditableElement(fromTarget) && isVisibleElement(fromTarget)) {
      return fromTarget;
    }
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const item of elements) {
      const editable = findClosestEditable(item);
      if (editable && isEditableElement(editable) && isVisibleElement(editable)) {
        return editable;
      }
    }
    return null;
  }

  function onPickerPointerMove(e) {
    if (!pickerActive) return;
    const candidate = findEditableAtPoint(e.clientX, e.clientY, e.target);
    currentPickerCandidate = candidate;
    updatePickerHighlight(candidate);
  }

  function onPickerClick(e) {
    if (!pickerActive) return;
    if (e.target instanceof Element && e.target.closest('#haverimot-aac-picker-banner')) {
      cleanupFieldPicker();
      return;
    }
    const candidate =
      findEditableAtPoint(e.clientX, e.clientY, e.target) || currentPickerCandidate;
    if (!candidate) {
      showPageToast('יש ללחוץ ישירות על תיבת טקסט או אזור כתיבה', 'warn');
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    pinnedEditable = candidate;
    lastFocusedEditable = candidate;
    lastFocusTs = Date.now();
    candidate.focus();
    saveSelectionIfInside(candidate);

    const fieldLabel = describeEditable(candidate);
    cleanupFieldPicker();
    showPageToast(`המקלדת חוברה אל: ${fieldLabel}`);

    try {
      chrome.runtime.sendMessage({
        action: 'AAC_TARGET_PICKED',
        label: fieldLabel,
        host: location.hostname,
      });
    } catch {
      // Ignore runtime messaging failure
    }
  }

  function onPickerKeyDown(e) {
    if (!pickerActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanupFieldPicker();
    }
  }

  function startFieldPicker() {
    cleanupFieldPicker();
    pickerActive = true;

    if (window === window.top) {
      pickerBanner = document.createElement('div');
      pickerBanner.id = 'haverimot-aac-picker-banner';
      pickerBanner.dir = 'rtl';
      pickerBanner.textContent = 'לחצו על כל חלון או שדה טקסט בדף לחיבור המקלדת (Esc לביטול)';
      Object.assign(pickerBanner.style, {
        position: 'fixed',
        top: '14px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: '2147483647',
        padding: '9px 16px',
        borderRadius: '12px',
        fontFamily: 'Assistant, Heebo, system-ui, sans-serif',
        fontSize: '13px',
        fontWeight: '700',
        color: '#ffffff',
        backgroundColor: '#1d4ed8',
        boxShadow: '0 10px 28px rgba(15, 23, 42, 0.3)',
        cursor: 'pointer',
      });
      document.documentElement.appendChild(pickerBanner);
    }

    document.addEventListener('pointermove', onPickerPointerMove, true);
    document.addEventListener('click', onPickerClick, true);
    document.addEventListener('keydown', onPickerKeyDown, true);
  }

  async function handleInsert(text, mode, autoSend) {
    const host = location.hostname;

    // 1. Google Docs (Canvas document surface)
    if (host.includes('docs.google.com')) {
      await writeClipboard(text);
      let pasted = false;
      try {
        pasted = document.execCommand('paste');
      } catch {
        pasted = false;
      }
      if (!pasted) {
        showPageToast('הועתק ללוח — הדבק ב-Docs עם Ctrl+V', 'warn');
      }
      return { ok: true, target: 'docs', fieldLabel: 'Google Docs', host };
    }

    // 2. Google Meet or any website editable text window (input / textarea / contenteditable)
    const targetEl = resolveBestEditable();
    if (targetEl && insertIntoEditable(targetEl, text, mode)) {
      const fieldLabel = describeEditable(targetEl);
      if (autoSend) {
        window.setTimeout(() => {
          trySubmitGoogleMeetOrEnter(targetEl);
        }, 50);
      }
      return {
        ok: true,
        target: host.includes('meet.google.com') ? 'meet' : 'generic',
        fieldLabel,
        host,
      };
    }

    await writeClipboard(text);
    showPageToast('לא סומן שדה טקסט — הטקסט הועתק ללוח (Ctrl+V)', 'warn');
    return { ok: false, target: 'clipboard', fieldLabel: '', host };
  }

  function getTargetInfo() {
    const active = findClosestEditable(getDeepActiveElement());
    const hasPinned = Boolean(
      pinnedEditable && isEditableElement(pinnedEditable) && isVisibleElement(pinnedEditable),
    );
    const hasActive = Boolean(active && isEditableElement(active) && isVisibleElement(active));
    const hasRecent = Boolean(
      lastFocusedEditable &&
        isEditableElement(lastFocusedEditable) &&
        isVisibleElement(lastFocusedEditable),
    );
    const best = hasPinned
      ? pinnedEditable
      : hasActive
        ? active
        : hasRecent
          ? lastFocusedEditable
          : findGenericVisibleEditable();

    return {
      isTop: window === window.top,
      hasFocus: document.hasFocus(),
      isPinned: hasPinned,
      hasDirectFocus: hasActive,
      hasEditable: Boolean(best) || location.hostname.includes('docs.google.com'),
      timestamp: lastFocusTs,
      fieldLabel: location.hostname.includes('docs.google.com')
        ? 'Google Docs'
        : best
          ? describeEditable(best)
          : '',
      host: location.hostname,
    };
  }

  window.__HAVERIMOT_AAC_API__ = {
    getTargetInfo,
    startFieldPicker,
    stopFieldPicker: cleanupFieldPicker,
    clearPinnedTarget: () => {
      pinnedEditable = null;
    },
  };

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.action === 'PING_AAC_TARGET') {
      sendResponse(getTargetInfo());
      return false;
    }

    if (message.action === 'START_AAC_FIELD_PICKER') {
      startFieldPicker();
      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'STOP_AAC_FIELD_PICKER') {
      cleanupFieldPicker();
      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'CLEAR_AAC_PINNED_TARGET') {
      pinnedEditable = null;
      sendResponse({ ok: true });
      return false;
    }

    if (message.action === 'INSERT_AAC_TEXT') {
      void handleInsert(
        message.text || '',
        message.mode || 'replace',
        Boolean(message.autoSend),
      )
        .then((res) => sendResponse(res))
        .catch(() => sendResponse({ ok: false, target: 'clipboard', host: location.hostname }));
      return true;
    }

    return false;
  });
})();
