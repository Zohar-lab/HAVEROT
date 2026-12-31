const DEFAULT_SHARED_URL =
  'https://ais-pre-ppk2owenrj4rbvbwtdxzrr-6430820713.europe-west2.run.app/?embed=keyboard';
const DEV_URL =
  'https://ais-dev-ppk2owenrj4rbvbwtdxzrr-6430820713.europe-west2.run.app/?embed=keyboard';
const LOCAL_URL = 'http://localhost:3000/?embed=keyboard';
const STORAGE_KEY = 'haverimot_sidepanel_app_url';

const frame = document.getElementById('aac-frame');
const statusEl = document.getElementById('ext-status');
const settingsBtn = document.getElementById('toggle-settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const urlInput = document.getElementById('app-url-input');
const saveUrlBtn = document.getElementById('save-url-btn');
const presetProdBtn = document.getElementById('preset-prod');
const presetDevBtn = document.getElementById('preset-dev');
const presetLocalBtn = document.getElementById('preset-local');

function setStatus(text, tone = '') {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.className = `status ${tone}`.trim();
}

function normalizeEmbedUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_SHARED_URL;
  try {
    const parsed = new URL(trimmed);
    if (!parsed.searchParams.has('embed')) {
      parsed.searchParams.set('embed', 'keyboard');
    }
    return parsed.toString();
  } catch {
    return DEFAULT_SHARED_URL;
  }
}

function loadFrameUrl(targetUrl) {
  const normalized = normalizeEmbedUrl(targetUrl);
  if (urlInput) urlInput.value = normalized;
  if (frame) {
    frame.src = normalized;
  }
  setStatus('טוען לוח מקלדת...');
}

function notifyFrameReady() {
  if (!frame || !frame.contentWindow) return;
  try {
    frame.contentWindow.postMessage({ type: 'HAVERIMOT_AAC_EXTENSION_READY' }, '*');
  } catch {
    // Ignore cross-origin frame post errors
  }
}

if (chrome.storage && chrome.storage.local) {
  chrome.storage.local.get([STORAGE_KEY], (res) => {
    const saved = res && res[STORAGE_KEY] ? res[STORAGE_KEY] : DEFAULT_SHARED_URL;
    loadFrameUrl(saved);
  });
} else {
  loadFrameUrl(DEFAULT_SHARED_URL);
}

if (frame) {
  frame.addEventListener('load', () => {
    notifyFrameReady();
    setStatus('מחובר לתוסף Chrome', 'ok');
  });
}

if (settingsBtn && settingsPanel) {
  settingsBtn.addEventListener('click', () => {
    settingsPanel.classList.toggle('open');
  });
}

if (presetProdBtn && urlInput) {
  presetProdBtn.addEventListener('click', () => {
    urlInput.value = DEFAULT_SHARED_URL;
  });
}
if (presetDevBtn && urlInput) {
  presetDevBtn.addEventListener('click', () => {
    urlInput.value = DEV_URL;
  });
}
if (presetLocalBtn && urlInput) {
  presetLocalBtn.addEventListener('click', () => {
    urlInput.value = LOCAL_URL;
  });
}

if (saveUrlBtn && urlInput) {
  saveUrlBtn.addEventListener('click', () => {
    const nextUrl = normalizeEmbedUrl(urlInput.value);
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [STORAGE_KEY]: nextUrl });
    }
    loadFrameUrl(nextUrl);
    if (settingsPanel) settingsPanel.classList.remove('open');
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
