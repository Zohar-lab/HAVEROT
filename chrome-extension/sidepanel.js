const CONFIGURED_DEFAULT_URL = '__DEFAULT_APP_URL__';
const LOCAL_URL = 'http://localhost:3000/?embed=keyboard';
const STORAGE_KEY = 'haverimot_sidepanel_app_url';

const frame = document.getElementById('aac-frame');
const statusEl = document.getElementById('ext-status');
const settingsBtn = document.getElementById('toggle-settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const emptyState = document.getElementById('empty-state');
const urlInput = document.getElementById('app-url-input');
const saveUrlBtn = document.getElementById('save-url-btn');
const useActiveTabBtn = document.getElementById('use-active-tab-btn');
const emptyDetectBtn = document.getElementById('empty-detect-btn');
const presetLocalBtn = document.getElementById('preset-local');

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
    setStatus('נדרשת כתובת האפליקציה (GitHub Pages)', 'warn');
    return;
  }

  if (emptyState) emptyState.classList.remove('open');
  if (frame) {
    frame.classList.add('ready');
    frame.src = normalized;
  }
  setStatus('טוען לוח מקלדת...');
}

function saveAndLoadUrl(rawUrl) {
  const nextUrl = normalizeEmbedUrl(rawUrl);
  if (!nextUrl) {
    setStatus('כתובת לא תקינה — נדרשת כתובת http/https מלאה', 'warn');
    return;
  }
  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ [STORAGE_KEY]: nextUrl });
  }
  loadFrameUrl(nextUrl);
  if (settingsPanel) settingsPanel.classList.remove('open');
}

function notifyFrameReady() {
  if (!frame || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage({ type: 'HAVERIMOT_AAC_EXTENSION_READY' }, '*');
  } catch {
    // Ignore cross-origin frame post errors
  }
}

async function detectUrlFromActiveTab() {
  if (!chrome.tabs || !chrome.tabs.query) return;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = tabs && tabs[0];
  const tabUrl = activeTab && activeTab.url ? activeTab.url : '';
  if (!tabUrl || !/^https?:\/\//i.test(tabUrl)) {
    setStatus('עברו ללשונית שבה פתוח האתר חברימ.ות ונסו שוב', 'warn');
    return;
  }
  if (isStudioPreviewHost(tabUrl)) {
    setStatus('זו כתובת תצוגה זמנית של AI Studio — פתחו את האתר ב-GitHub Pages או הזינו את כתובתו למעלה', 'warn');
    if (settingsPanel) settingsPanel.classList.add('open');
    return;
  }
  if (
    tabUrl.includes('meet.google.com') ||
    tabUrl.includes('docs.google.com')
  ) {
    setStatus('הלשונית הנוכחית היא Meet/Docs — עברו ללשונית של האפליקציה או הדביקו כתובת', 'warn');
    return;
  }
  try {
    const parsed = new URL(tabUrl);
    const cleanBase = `${parsed.origin}${parsed.pathname}`;
    if (urlInput) urlInput.value = normalizeEmbedUrl(cleanBase);
    saveAndLoadUrl(cleanBase);
  } catch {
    setStatus('לא ניתן היה לקרוא את כתובת הלשונית', 'warn');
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

if (frame) {
  frame.addEventListener('load', () => {
    if (!frame.getAttribute('src')) return;
    notifyFrameReady();
    setStatus('מחובר לתוסף Chrome', 'ok');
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

async function dispatchInsertToActiveTab(payload) {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = tabs && tabs[0];
  if (!activeTab || typeof activeTab.id !== 'number') {
    return { ok: false, target: 'clipboard' };
  }

  const sendMessage = () =>
    new Promise((resolve) => {
      chrome.tabs.sendMessage(
        activeTab.id,
        {
          action: 'INSERT_AAC_TEXT',
          text: payload.text,
          mode: payload.mode === 'append' ? 'append' : 'replace',
          autoSend: Boolean(payload.autoSend),
        },
        (response) => {
          if (chrome.runtime.lastError) {
            resolve({ missingReceiver: true, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(response || { ok: false, target: 'clipboard' });
        },
      );
    });

  let result = await sendMessage();

  // Inject content-script dynamically on demand for generic websites using activeTab + scripting
  if (result && result.missingReceiver && chrome.scripting) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['content-script.js'],
      });
      result = await sendMessage();
    } catch {
      return { ok: false, target: 'clipboard' };
    }
  }

  return result || { ok: false, target: 'clipboard' };
}

window.addEventListener('message', async (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'HAVERIMOT_AAC_PING') {
    notifyFrameReady();
    return;
  }

  if (data.type === 'HAVERIMOT_AAC_INSERT' && typeof data.text === 'string') {
    const text = data.text.trim();
    if (!text) return;

    await copyClipboardBackup(text);
    const result = await dispatchInsertToActiveTab(data);

    if (result && result.ok) {
      setStatus(
        result.target === 'meet'
          ? 'הוזרק לצ׳אט ב-Google Meet'
          : result.target === 'docs'
            ? 'הועתק ללוח – הדבק ב-Docs עם Ctrl+V'
            : 'הוזרק לשדה הפעיל בדף',
        result.target === 'docs' ? 'warn' : 'ok',
      );
    } else {
      setStatus('הועתק ללוח – הדבק עם Ctrl+V', 'warn');
    }

    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          {
            type: 'HAVERIMOT_AAC_ACK',
            ok: Boolean(result && result.ok),
            target: (result && result.target) || 'clipboard',
          },
          '*',
        );
      } catch {
        // Ignore postMessage errors
      }
    }
  }
});
