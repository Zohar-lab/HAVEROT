import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');

function renderFatalFallback(detail?: string) {
  if (!rootEl || rootEl.childElementCount > 0) return;

  const wrapper = document.createElement('div');
  wrapper.dir = 'rtl';
  wrapper.className = 'min-h-screen bg-slate-50 flex items-center justify-center p-6';

  const card = document.createElement('div');
  card.className = 'max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm';

  const title = document.createElement('h1');
  title.className = 'text-lg font-bold text-slate-900';
  title.textContent = 'תקלה זמנית בטעינת המערכת';

  const desc = document.createElement('p');
  desc.className = 'text-sm text-slate-600 leading-relaxed';
  desc.textContent = detail
    ? `אירעה שגיאה בטעינת הדף: ${detail}`
    : 'לא ניתן היה לטעון את המסך כרגע. נסו לטעון מחדש.';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl cursor-pointer';
  btn.textContent = 'טען מחדש';
  btn.addEventListener('click', () => {
    window.location.reload();
  });

  card.append(title, desc, btn);
  wrapper.append(card);
  rootEl.append(wrapper);
}

window.addEventListener('error', (event) => {
  if (rootEl && rootEl.childElementCount === 0) {
    renderFatalFallback(event.message || undefined);
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (rootEl && rootEl.childElementCount === 0) {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : undefined;
    renderFatalFallback(msg);
  }
});

if (rootEl) {
  try {
    createRoot(rootEl).render(<App />);
  } catch (err) {
    renderFatalFallback(err instanceof Error ? err.message : undefined);
  }
}

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD && window.location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Ignore registration failures in sandboxed preview iframes.
      });
    });
  } else {
    // Clear any stale service worker registered on HTTPS dev preview origins
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const registration of registrations) {
          void registration.unregister();
        }
      })
      .catch(() => {
        // Ignore in sandboxed iframes
      });
  }
}
