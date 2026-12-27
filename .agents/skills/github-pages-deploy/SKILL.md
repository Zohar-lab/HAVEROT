---
name: github-pages-deploy
description: Prepares, audits, and troubleshoots React + Vite + TypeScript + PWA + Firebase web apps for deployment to GitHub Pages (subpath hosting). Use whenever deploying to GitHub Pages, syncing an AI Studio project to GitHub, fixing white screens or 404 assets that work in dev/Studio but fail on GitHub Pages, configuring `.github/workflows/deploy.yml`, hardening `public/sw.js`, or verifying subpath-safe assets.
---

# GitHub Pages Deployment & Compatibility Checklist

Use this procedure when preparing a Vite + React SPA (especially with PWA support, static media, and Firebase) for **GitHub Pages** (`https://<user>.github.io/<repo>/`).

## 1. Vite Config (`vite.config.ts`)
- Set `base: './'` so built HTML, JS, CSS, and asset references use relative paths and work under any GitHub Pages repository subpath.
- Avoid `__dirname` in ESM projects (`"type": "module"`). Use:
  ```ts
  import path from 'path';
  import { fileURLToPath } from 'url';

  const rootDir = import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
  ```
  Use `rootDir` everywhere (`path.resolve(rootDir, ...)`), preventing Vite native config loader warnings and Node 22 ESM errors.
- Ensure any unbundled assets (e.g. `public/`, static audio clips, icons) are copied cleanly into `dist/`.

## 2. Relative Paths Everywhere
- In `index.html`, `public/manifest.webmanifest`, and app code, reference static files with `./` (never root-relative `/logo.png`, `/audio/...`, `/sw.js`, `/manifest.webmanifest`).
- Keep `public/.nojekyll` (empty file) so GitHub Pages serves dotfiles and folders cleanly without Jekyll processing.
- Verify **exact case sensitivity** on all relative imports across `src/` (Linux CI runners and GitHub Pages are strictly case-sensitive).
- Note: `<script type="module" src="/src/main.tsx"></script>` in source `index.html` is expected — Vite rewrites it to `./assets/index-*.js` during `npm run build`.

## 3. Safe Service Worker (`public/sw.js` & `src/main.tsx`)
A common cause of "works in AI Studio dev, blank white screen on GitHub Pages" is a Service Worker that only activates in production (`import.meta.env.PROD`) and breaks fetches via `event.respondWith(fetch(request))`.

- In `src/main.tsx`:
  - Only register `./sw.js` when `import.meta.env.PROD && window.location.protocol === 'https:'` with `{ scope: './' }`.
  - In dev mode, proactively unregister any stale workers on the preview origin.
  - Add safe top-level `error` and `unhandledrejection` handlers that render a readable fallback UI inside `#root` **only when `#root.childElementCount === 0`** (using safe DOM APIs, never `innerHTML`) so fatal boot errors never result in a silent white screen.
- In `public/sw.js`:
  - Call `self.skipWaiting()` on `install`.
  - On `activate`, clear any old caches (`caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))`) and call `self.clients.claim()`.
  - Keep a non-blocking `fetch` listener that passes requests through natively (do **not** intercept or cache Vite modules, JS/CSS bundles, or Firebase Auth/Firestore requests).

## 4. GitHub Actions Workflow (`.github/workflows/deploy.yml`)
Always deploy the built `./dist` folder using GitHub Actions rather than serving raw source files from `main`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: ['main']
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Install dependencies
        run: npm install --legacy-peer-deps
      - name: Build
        env:
          NODE_ENV: production
        run: npm run build
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

Key notes:
- Always set `NODE_ENV: production` on the build step so Vite never emits `jsxDEV` bundles or disables `import.meta.env.PROD` branches.
- Do not commit `dist/` or `node_modules/`; keep them in `.gitignore`.
- If the repo uses `bun.lock` without `package-lock.json`, use `npm install --legacy-peer-deps` (not `npm ci`).

## 5. GitHub Repository & Firebase Console Checks
1. **GitHub Settings → Pages → Build and deployment → Source**: must be set to **GitHub Actions** (if set to *Deploy from a branch*, GitHub serves raw `index.html` and `/src/main.tsx` returns 404).
2. **Firebase Authentication → Settings → Authorized domains**: add `<username>.github.io` (or custom domain) so popup sign-in works after the page loads.
3. **Hard refresh after deploy**: if a visitor had a previous broken Service Worker or cached HTML, instruct a hard refresh (`Ctrl+Shift+R`) once.

## 6. Pre-Push Verification
Before syncing/pushing to GitHub, verify:
1. Run `NODE_ENV=production npm run build` and confirm **0 errors** and **0 `jsxDEV` references** in `dist/assets/*.js`.
2. Confirm `dist/.nojekyll` exists and every `./...` reference in `dist/index.html`, `dist/manifest.webmanifest`, and static asset maps exists on disk in `dist/`.
3. Check all relative imports in `src/` match exact filename casing on disk.
4. Run `node --check` on the built JS bundle (copied to a temporary `.mjs` file) and test serving `dist/` under a nested subpath (e.g. `http://127.0.0.1:<port>/repo-name/`) confirming HTTP `200` and proper `Content-Type` headers for HTML, JS, CSS, manifest, icons, `sw.js`, and media files.
5. Check `dist/assets/*.js` contains no dev preview hostnames (`ais-dev`, `ais-pre`) or Node-only globals (`__dirname`, `__filename`, `process.env`).
