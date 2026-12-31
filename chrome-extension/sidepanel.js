const CONFIGURED_DEFAULT_URL = '__DEFAULT_APP_URL__';
const LOCAL_URL = 'http://localhost:3000/?embed=keyboard';
const STORAGE_KEY = 'haverimot_sidepanel_app_url';

const frame = document.getElementById('aac-frame');
const statusEl = document.getElementById('ext-status');
const targetSelect = document.getElementById('target-tab-select');
const pickFieldBtn = document.getElementById('pick-field-btn');
const settingsBtn = document.getElementById('toggle-settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const emptyState = document.getElementById('empty-state');
const urlInput = document.getElementById('app-url-input');
const saveUrlBtn = document.getElementById('save-url-btn');
const useActiveTabBtn = document.getElementById('use-active-tab-btn');
const emptyDetectBtn = document.getElementById('empty-detect-btn');
const presetLocalBtn = document.getElementById('preset-local');

let lockedTabId = null;
let lastTargetLabel = '';
let lastTargetHost = '';

function setStatus(text, tone = '') {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.className = `status ${tone}`.trim();
}

function getBakedDefaultUrl() {
  if (
    CONFIGURED_DEFAULT_URL &&
    !CONFIGURED_DEFAULT_URL.includes('__DEFAULT_APP_URL') &&
    /^https?:\/\//i.test(CONFIGURED_DEFAULT_URL)
  ) {
    return CONFIGURED_DEFAULT_URL;
  }
  return '';
}

function isStudioPreviewHost(urlStr) {
  try {
    const u = new URL(urlStr);
    return /^ais-(dev|pre)-/i.test(u.hostname);
  } catch {
    return false;
  }
}

function normalizeEmbedUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    parsed.searchParams.set('embed', 'keyboard');
    return parsed.toString();
  } catch {
    return '';
  }
}

function getFrameTargetOrigin() {
  const src = frame ? frame.getAttribute('src') : '';
  if (!src) return '*';
  try {
    return new URL(src).origin;
  } catch {
    return '*';
  }
}

function postToFrame(payload) {
  if (!frame || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage(payload, getFrameTargetOrigin());
  } catch {
    // Ignore cross-origin frame post errors
  }
}

function notifyFrameReady() {
  postToFrame({
    type: 'HAVERIMOT_AAC_EXTENSION_READY',
    targetHost: lastTargetHost,
    fieldLabel: lastTargetLabel,
  });
}

function loadFrameUrl(targetUrl) {
  const normalized = normalizeEmbedUrl(targetUrl);
  if (urlInput && normalized) urlInput.value = normalized;

  if (!normalized) {
    if (frame) {
      frame.classList.remove('ready');
      frame.removeAttribute('src');
    }
    if (emptyState) emptyState.classList.add('open');
    if (settingsPanel) settingsPanel.classList.add('open');
    setStatus('נדרשת כתובת האתר', 'warn');
    return;
  }

  if (emptyState) emptyState.classList.remove('open');
  if (frame) {
    frame.classList.add('ready');
    frame.src = normalized;
  }
  setStatus('');
}

function saveAndLoadUrl(rawUrl) {
  const nextUrl = normalizeEmbedUrl(rawUrl);
  if (!nextUrl) {
    setStatus('כתובת לא תקינה', 'warn');
    return;
  }
  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ [STORAGE_KEY]: nextUrl });
  }
  loadFrameUrl(nextUrl);
  if (settingsPanel) settingsPanel.classList.remove('open');
}

function safeHostFromUrl(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatTabOptionLabel(tab) {
  const title = (tab.title || '').replace(/\s+/g, ' ').trim();
  const host = safeHostFromUrl(tab.url || '');
  const shortTitle = title.length > 32 ? `${title.slice(0, 30)}…` : title;
  if (shortTitle && host) return `${shortTitle} (${host})`;
  return shortTitle || host || `חלון ${tab.id}`;
}

async function resolveTargetTab() {
  if (!chrome.tabs) return null;

  if (typeof lockedTabId === 'number') {
    try {
      const tab = await chrome.tabs.get(lockedTabId);
      if (tab && typeof tab.id === 'number' && /^https?:\/\//i.test(tab.url || '')) {
        return tab;
      }
    } catch {
      lockedTabId = null;
      if (targetSelect) targetSelect.value = 'auto';
    }
  }

  const activeCurrent = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = activeCurrent && activeCurrent[0];
  if (tab && typeof tab.id === 'number') {
    return tab;
  }

  const activeLast = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return (activeLast && activeLast[0]) || null;
}

async function refreshTabSelector() {
  if (!targetSelect || !chrome.tabs || !chrome.tabs.query) return;
  try {
    const allTabs = await chrome.tabs.query({ windowType: 'normal' });
    const webTabs = allTabs.filter(
      (t) => typeof t.id === 'number' && /^https?:\/\//i.test(t.url || ''),
    );

    const prevValue = lockedTabId !== null ? String(lockedTabId) : 'auto';
    targetSelect.innerHTML = '';

    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'אוטומטי (החלון הפעיל)';
    targetSelect.appendChild(autoOpt);

    for (const tab of webTabs) {
      const opt = document.createElement('option');
      opt.value = String(tab.id);
      opt.textContent = formatTabOptionLabel(tab);
      targetSelect.appendChild(opt);
    }

    const stillExists =
      prevValue === 'auto' || webTabs.some((t) => String(t.id) === prevValue);
    if (!stillExists) {
      lockedTabId = null;
      targetSelect.value = 'auto';
    } else {
      targetSelect.value = prevValue;
    }
  } catch {
    // Ignore tab query errors on restricted windows
  }
}

async function queryBestTargetFrame(tabId) {
  if (!chrome.scripting || !chrome.scripting.executeScript) {
    return { frameId: 0, info: null };
  }

  const readFrames = async () => {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        if (
          window.__HAVERIMOT_AAC_API__ &&
          typeof window.__HAVERIMOT_AAC_API__.getTargetInfo === 'function'
        ) {
          return window.__HAVERIMOT_AAC_API__.getTargetInfo();
        }
        return null;
      },
    });
    return Array.isArray(results) ? results : [];
  };

  let results = [];
  try {
    results = await readFrames();
  } catch {
    return { frameId: 0, info: null };
  }

  const needsInjection = results.length === 0 || results.every((r) => !r || !r.result);
  if (needsInjection) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['content-script.js'],
      });
      results = await readFrames();
    } catch {
      return { frameId: 0, info: null };
    }
  }

  let best = null;
  let bestScore = -1;

  for (const item of results) {
    const info = item && item.result;
    if (!info) continue;
    let score = 0;
    if (info.isPinned) score += 100000;
    if (info.hasDirectFocus) score += 10000;
    if (info.hasEditable) score += 1000;
    if (info.hasFocus) score += 100;
    if (info.isTop) score += 10;
    const recency = typeof info.timestamp === 'number' ? info.timestamp % 10000000 : 0;
    const total = score * 10000000 + recency;
    if (total > bestScore) {
      bestScore = total;
      best = { frameId: item.frameId, info };
    }
  }

  return best || { frameId: 0, info: null };
}

async function syncTargetStatus() {
  const tab = await resolveTargetTab();
  if (!tab || typeof tab.id !== 'number' || !/^https?:\/\//i.test(tab.url || '')) {
    lastTargetHost = '';
    lastTargetLabel = '';
    setStatus('בחרו חלון דפדפן רגיל או הדביקו עם Ctrl+V', 'warn');
    notifyFrameReady();
    return;
  }

  const host = safeHostFromUrl(tab.url || '');
  const best = await queryBestTargetFrame(tab.id);
  lastTargetHost = (best.info && best.info.host) || host;
  lastTargetLabel = (best.info && best.info.fieldLabel) || (tab.title || host);

  if (best.info && best.info.isPinned && best.info.fieldLabel) {
    setStatus(`מוצמד לשדה: ${best.info.fieldLabel} (${lastTargetHost})`, 'ok');
  } else if (best.info && best.info.hasEditable) {
    setStatus(`מחובר אל: ${lastTargetLabel || lastTargetHost}`, 'ok');
  } else {
    setStatus(`חלון: ${host} · לחצו "בחר שדה בדף"`, '');
  }

  postToFrame({
    type: 'HAVERIMOT_AAC_TARGET_INFO',
    targetHost: lastTargetHost,
    fieldLabel: lastTargetLabel,
    isPinned: Boolean(best.info && best.info.isPinned),
  });
}

async function triggerFieldPickerOnTargetTab() {
  const tab = await resolveTargetTab();
  if (!tab || typeof tab.id !== 'number' || !/^https?:\/\//i.test(tab.url || '')) {
    setStatus('לא נמצא חלון אינטרנט לחיבור (עברו ללשונית אתר)', 'warn');
    return;
  }

  if (chrome.scripting && chrome.scripting.executeScript) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['content-script.js'],
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: () => {
          window.__HAVERIMOT_AAC_API__?.startFieldPicker?.();
        },
      });
      setStatus('לחצו בדף על תיבת הטקסט הרצויה...', '');
    } catch {
      setStatus('לא ניתן לסמן שדה בדף מוגן זה — הטקסט יועתק ללוח', 'warn');
    }
  }
}

async function detectUrlFromActiveTab() {
  if (!chrome.tabs || !chrome.tabs.query) return;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = tabs && tabs[0];
  const tabUrl = activeTab && activeTab.url ? activeTab.url : '';
  if (!tabUrl || !/^https?:\/\//i.test(tabUrl)) {
    setStatus('עברו ללשונית של האפליקציה', 'warn');
    return;
  }
  if (isStudioPreviewHost(tabUrl)) {
    setStatus('נדרשת כתובת האתר הקבוע (לא תצוגה זמנית)', 'warn');
    if (settingsPanel) settingsPanel.classList.add('open');
    return;
  }
  try {
    const parsed = new URL(tabUrl);
    const cleanBase = `${parsed.origin}${parsed.pathname}`;
    if (urlInput) urlInput.value = normalizeEmbedUrl(cleanBase);
    saveAndLoadUrl(cleanBase);
  } catch {
    setStatus('לא ניתן לקרוא כתובת', 'warn');
  }
}

if (chrome.storage && chrome.storage.local) {
  chrome.storage.local.get([STORAGE_KEY], (res) => {
    const rawSaved = res && typeof res[STORAGE_KEY] === 'string' ? res[STORAGE_KEY] : '';
    const saved = rawSaved && !isStudioPreviewHost(rawSaved) ? rawSaved : '';
    const initial = saved || getBakedDefaultUrl();
    loadFrameUrl(initial);
  });
} else {
  loadFrameUrl(getBakedDefaultUrl());
}

void refreshTabSelector().then(() => syncTargetStatus());

if (chrome.tabs) {
  chrome.tabs.onActivated?.addListener(() => {
    void refreshTabSelector().then(() => syncTargetStatus());
  });
  chrome.tabs.onUpdated?.addListener((_tabId, changeInfo) => {
    if (changeInfo.status === 'complete' || changeInfo.title) {
      void refreshTabSelector().then(() => syncTargetStatus());
    }
  });
  chrome.tabs.onRemoved?.addListener((removedId) => {
    if (lockedTabId === removedId) {
      lockedTabId = null;
    }
    void refreshTabSelector().then(() => syncTargetStatus());
  });
}

if (chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.action === 'AAC_TARGET_PICKED') {
      lastTargetLabel = message.label || lastTargetLabel;
      lastTargetHost = message.host || lastTargetHost;
      setStatus(`חובר לשדה: ${lastTargetLabel}`, 'ok');
      postToFrame({
        type: 'HAVERIMOT_AAC_TARGET_INFO',
        targetHost: lastTargetHost,
        fieldLabel: lastTargetLabel,
        isPinned: true,
      });
    }
  });
}

if (frame) {
  frame.addEventListener('load', () => {
    if (!frame.getAttribute('src')) return;
    notifyFrameReady();
    void syncTargetStatus();
  });
}

if (targetSelect) {
  targetSelect.addEventListener('change', () => {
    const val = targetSelect.value;
    lockedTabId = val === 'auto' ? null : Number(val);
    if (Number.isNaN(lockedTabId)) lockedTabId = null;
    void syncTargetStatus();
  });
}

if (pickFieldBtn) {
  pickFieldBtn.addEventListener('click', () => {
    void triggerFieldPickerOnTargetTab();
  });
}

if (settingsBtn && settingsPanel) {
  settingsBtn.addEventListener('click', () => {
    settingsPanel.classList.toggle('open');
  });
}

if (useActiveTabBtn) {
  useActiveTabBtn.addEventListener('click', () => {
    void detectUrlFromActiveTab();
  });
}

if (emptyDetectBtn) {
  emptyDetectBtn.addEventListener('click', () => {
    void detectUrlFromActiveTab();
  });
}

if (presetLocalBtn && urlInput) {
  presetLocalBtn.addEventListener('click', () => {
    urlInput.value = LOCAL_URL;
  });
}

if (saveUrlBtn && urlInput) {
  saveUrlBtn.addEventListener('click', () => {
    saveAndLoadUrl(urlInput.value);
  });
}

async function copyClipboardBackup(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Ignore clipboard failure from extension sidepanel
  }
  return false;
}

async function dispatchInsertToTargetTab(payload) {
  const targetTab = await resolveTargetTab();
  if (!targetTab || typeof targetTab.id !== 'number') {
    return { ok: false, target: 'clipboard' };
  }

  const best = await queryBestTargetFrame(targetTab.id);

  const sendToFrame = (frameId) =>
    new Promise((resolve) => {
      const options = typeof frameId === 'number' ? { frameId } : {};
      chrome.tabs.sendMessage(
        targetTab.id,
        {
          action: 'INSERT_AAC_TEXT',
          text: payload.text,
          mode: payload.mode === 'append' ? 'append' : 'replace',
          autoSend: Boolean(payload.autoSend),
        },
        options,
        (response) => {
          if (chrome.runtime.lastError) {
            resolve({ missingReceiver: true, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response || { ok: false, target: 'clipboard' });
        },
      );
    });

  let result = await sendToFrame(best.frameId);

  if (result && result.missingReceiver && chrome.scripting) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: targetTab.id, allFrames: true },
        files: ['content-script.js'],
      });
      const retriedBest = await queryBestTargetFrame(targetTab.id);
      result = await sendToFrame(retriedBest.frameId);
    } catch {
      return { ok: false, target: 'clipboard' };
    }
  }

  return result || { ok: false, target: 'clipboard' };
}

window.addEventListener('message', async (event) => {
  if (!frame || event.source !== frame.contentWindow) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'HAVERIMOT_AAC_PING') {
    notifyFrameReady();
    void syncTargetStatus();
    return;
  }

  if (data.type === 'HAVERIMOT_AAC_PICK_TARGET') {
    void triggerFieldPickerOnTargetTab();
    return;
  }

  if (data.type === 'HAVERIMOT_AAC_COPY' && typeof data.text === 'string') {
    const text = data.text.trim();
    if (!text) return;
    const copied = await copyClipboardBackup(text);
    setStatus(copied ? 'הטקסט הועתק ללוח' : 'לא ניתן להעתיק ללוח', copied ? 'ok' : 'warn');
    return;
  }

  if (data.type === 'HAVERIMOT_AAC_INSERT' && typeof data.text === 'string') {
    const text = data.text.trim();
    if (!text) return;

    await copyClipboardBackup(text);
    const result = await dispatchInsertToTargetTab(data);

    if (result && result.ok) {
      lastTargetLabel = result.fieldLabel || lastTargetLabel;
      lastTargetHost = result.host || lastTargetHost;
      setStatus(`נשלח אל: ${lastTargetLabel || lastTargetHost || 'החלון הפעיל'}`, 'ok');
    } else {
      setStatus('הועתק ללוח — הדביקו עם Ctrl+V', 'warn');
    }

    postToFrame({
      type: 'HAVERIMOT_AAC_ACK',
      ok: Boolean(result && result.ok),
      target: (result && result.target) || 'clipboard',
      targetHost: (result && result.host) || lastTargetHost,
      fieldLabel: (result && result.fieldLabel) || lastTargetLabel,
    });
  }
});
