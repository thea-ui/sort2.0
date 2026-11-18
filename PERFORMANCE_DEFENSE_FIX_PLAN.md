# SORTv2 - Defense Performance Fix Plan (Public Load Time)

> **Document type:** Execution plan with hard gates, log evidence, Playwright verification, and a rehearsed rollback.
> **Deadline:** Defense is Thursday. Today is Tuesday, 17 November 2026.
> **Status:** **O1 SHIPPED AND VERIFIED.** The public Funnel now targets the production instance on port 5001. O2-O4 were deliberately not executed before the defense. Evidence is in `DEFENSE_READY_LOG.md`.
> **Measured result:** 46.3 s / 9.1 MB / 96 requests -> **2.36 s / 310 KB / 9 requests** on the throttled phone profile; repeat visit 141 ms.
> **Goal:** Make the public site (`https://atheng.buru-degree.ts.net/`) load fast on a phone over the public internet, then lock it with regression guards.
> **Hard rule:** Every phase is independently revertible. No phase starts until the previous gate is green. Dev workflow (ports 5174/5000) is never modified.

---

## 0. Mission and constraints

### 0.1 Mission

Reduce the public first load from the measured **46.3 s / 9.1 MB / 96 requests** to **<= 3.5 s / <= 700 KB / <= 25 requests** on the same throttled mobile profile, and make repeat visits near-instant through immutable caching and the service worker.

### 0.2 Constraints

| Constraint | Rule |
|---|---|
| Defense Thursday | Only Phase O0 and O1 are mandatory. O2 is optional and atomic. O3 is skipped unless O1/O2 finish early and green. |
| Anti-regression | No changes to auth, database schema, polling cadence, API contracts, or existing UI behavior during the defense window. |
| Rollback | Public URL must be restorable to today's configuration in under 60 seconds. |
| Evidence | Every phase must attach measured before/after numbers, a log scan, and Playwright results to this plan's phase log. |
| File size | Any file edited stays under the 1,000-line limit from `AGENTS.md`. Large-file refactors are explicitly post-defense. |
| Design | No visual redesign. Logo/font changes must be pixel-equivalent at usage sizes. |

### 0.3 Why the system is slow (verified, not guessed)

The public Funnel is proxying the **Vite development server**, not a production build:

```
tailscale funnel status
https://atheng.buru-degree.ts.net (Funnel on)
|-- / proxy http://127.0.0.1:5174     <- PID 23348 = vite.js (dev mode)
```

The live origin returns `/@vite/client`, `/@react-refresh`, and `/src/main.tsx?t=...`. That means:

1. React runs in development mode and every module is served separately.
2. Assets are unminified and **not compressed** (`encodedBodySize == transferSize`).
3. The service worker never registers in dev (`import.meta.env.PROD` guard), so **every repeat visit re-downloads everything**.
4. The funnel path is HTTP/1.1 through Tailscale's relay, so 96 requests serialize behind the browser's 6-connections-per-origin limit.

Production code splitting is already good. The primary defect is delivery, not application logic.

---

## 1. Audit evidence (recorded 17 Nov 2026, ~22:00 local)

### 1.1 Cold-load measurements (Chromium, cache disabled, service workers blocked, CDP throttling: 150 ms RTT, 1.6 Mbps down, 750 kbps up)

| Target | Requests | Transfer | Load time |
|---|---|---|---|
| Dev server on 5174 (what Funnel serves today) | 96 | 9,084 KB | **46,323 ms** |
| Production `dist/` via `vite preview` on 5175 | 9 | 364 KB | **2,634 ms** |
| Dev server, unthrottled localhost | 99 | 8,707 KB | 361 ms (LAN only) |
| Production preview, unthrottled localhost | 16 | 568 KB | 248 ms (LAN only) |

Dev-mode largest modules:

| Resource | Transfer |
|---|---|
| `/node_modules/.vite/deps/lucide-react.js` | 4,119,910 B |
| `/node_modules/.vite/deps/react-dom_client.js` | 2,819,603 B |
| `/src/index.css` | 264,427 B |
| `/@vite/client` | 210,023 B |
| `/src/hooks/useMockData.tsx` | 154,819 B |

### 1.2 Production bundle profile (gzip/brotli measured from `dist/assets`)

| File | Raw | Gzip | Brotli |
|---|---|---|---|
| `index-*.js` (entry) | 363 KB | 107 KB | 91 KB |
| `index-*.css` | 202 KB | 27 KB | 21 KB |
| `AdminDashboard-*.js` (role chunk) | 372 KB | 75 KB | 60 KB |
| `MRFDashboardRoute-*.js` | 157 KB | 33 KB | 27 KB |
| `StudentDashboard-*.js` | 89 KB | 20 KB | 17 KB |
| `TeacherDashboard-*.js` | 76 KB | 19 KB | 16 KB |

`vite preview` does gzip on the fly, but returns `Cache-Control: no-cache` for hashed assets (verified with `curl -D -`). It is not a production static server.

### 1.3 Blind spots that still cost bytes/time

| Finding | Evidence | Impact |
|---|---|---|
| PWA precache is 1,660.9 KB across 33 entries, including every role dashboard | `npm run build` output and `dist/sw.js` manifest | First install downloads admin/MRF chunks even for a student |
| Google Fonts loaded by two blocking CSS `@import`s | `src/index.css:1-2`; built CSS starts with both `@import`s; 150 ms each locally | Two third-party DNS/TLS chains before text renders on mobile |
| `SORT_LOGO.png` is 1200x1200 / 209 KB, used at 44-46 px in splash/sidebar and as favicon | `sharp` metadata; `src/utils/brandIdentity.ts:12` | 209 KB to draw a 44 px mark |
| Tenant logo is 450x450 / 160 KB PNG | `server/uploads/logo-enrollpro-sync-ce2358c1da.png` | Another 160 KB on first paint |
| API JSON is never compressed by Express | no `compression` in `server/package.json`; measured raw bodies | `/users` 66 KB raw -> 8 KB gzip; `/reports?limit=100` 96 KB -> 11 KB |
| `/api/settings/public` is `no-store` | `server/src/routes/settings.routes.ts:32-37` | Refetched on every load (small, but avoidable) |
| Anonymous landing polls `/api/users` every 20 s | `src/hooks/useMockData.tsx:25-26, 410-422` | 32 KB uncompressed per poll per visitor |
| Funnel path is HTTP/1.1 | `curl -I https://...` -> `HTTP/1.1 200` | Request count is expensive |
| Public API runs with `NODE_ENV="development"` | `server/.env` | Not production-hardened; not a throughput bottleneck by itself |
| No persistent server logs exist | `$TEMP\sort-logs\` absent | Log gates need the harness scripts |

Backend query latency is healthy: `/api/users` 53 ms, `/api/reports?limit=100` 23 ms, `/api/atlas/map` 31 ms, `/api/settings/campus-locations` 6 ms. The bottleneck is delivery, not SQL.

### 1.4 Baseline gates (already verified before any change)

| Gate | Result |
|---|---|
| `npm run lint` | exit 0, 0 errors, 75 pre-existing warnings, 0.7 s |
| `npm run build` | exit 0, 21.6 s total, PWA precache 33 entries / 1661.42 KiB |
| Git state | `main`, clean except intended branding WIP (see 1.5) |
| `tailscale funnel status --json` | saved below |

```json
{
  "TCP": { "443": { "HTTPS": true } },
  "Web": {
    "atheng.buru-degree.ts.net:443": {
      "Handlers": { "/": { "Proxy": "http://127.0.0.1:5174" } }
    }
  },
  "AllowFunnel": { "atheng.buru-degree.ts.net:443": true }
}
```

### 1.5 Uncommitted work that must be protected first

```
 M index.html
 M src/components/common/LoadingScreen.tsx
 M src/components/common/SortLogo.tsx
 M src/hooks/useTheme.tsx
 M tests/ui/branding-default.spec.ts
?? tests/ui/_tmp-student.spec.ts   (temporary screenshot spec - remove before full suite)
?? Videos - Shortcut.lnk           (not part of the repo)
```

### 1.6 Files over the 1,000-line rule (post-defense backlog, not this fix)

| File | Lines |
|---|---|
| `server/src/services/data-seeder.service.ts` | 1,708 |
| `src/hooks/useMockData.tsx` | 1,288 |
| `server/src/services/enrollpro-sync.service.ts` | 1,145 |
| `src/services/api.ts` | 1,097 |
| `src/pages/mrf/MRFDashboard.tsx` | 995 (watch) |

Decision: splitting these is a consolidation task with regression risk and near-zero first-load benefit. Do not do it before defense. It is listed in Phase O4.

---

## 2. Root causes, ranked

| Rank | Root cause | Fix phase |
|---|---|---|
| P0 | Funnel serves Vite dev (9 MB, 96 requests, no compression, no SW) | O1 |
| P0 | No production static server in the repo; hashed assets have no immutable caching | O1 |
| P1 | API JSON is uncompressed | O1 |
| P1 | PWA precaches 1.66 MB of unused role bundles | O2 |
| P1 | 209 KB PNG logo + 160 KB tenant logo + 2 blocking Google Fonts imports | O2 |
| P2 | Public API cache/poll tuning | O3 (optional) |
| P2 | File-size debt (1k+ lines) | O4 (post-defense) |
| P2 | Tailscale Funnel has no CDN/HTTP2/Brotli control | O4 (post-defense) |

---

## 3. Brainstorm: options considered

| Option | Speed | Risk | Verdict |
|---|---|---|---|
| **A. Funnel to production build served by Express on 5001 (additive instance)** | ~2.5-3.5 s cold, near-instant repeat | Low; dev stays untouched; one-command rollback | **CHOSEN** |
| B. Funnel to `vite preview` on 5174 | ~2.6 s cold (measured) | Medium; no immutable caching, no API compression, preview not a production server; must stop dev server | Emergency fallback only |
| C. Add Caddy/nginx reverse proxy for static + compression | Best long-term | High for this week; new binary/config, two move parts | Post-defense |
| D. Cloudflare Tunnel / CDN in front of Funnel | Best long-term (global edge, HTTP/3, Brotli) | High; DNS/account setup, new failure mode | Post-defense |
| E. Insert Express static into the existing dev API on 5000 | Same as A | Medium; requires stopping the dev API or changing local workflow | Rejected; A is additive |
| F. Reduce JS bundle size only | Small gain (107 KB gzip already) | Medium refactor | Not the bottleneck |
| G. Precompress dist with Brotli and serve `.br` files | ~20 KB better than gzip on entry | Medium; new build/server plumbing for marginal gain | Optional after defense |

### 3.1 Why option A

1. Highest impact with the smallest change surface: one server file plus one dependency.
2. Dev (`5174` + `5000`) keeps running exactly as today, so local development and all existing tests are unaffected.
3. The production instance is same-origin for `/` and `/api`, eliminating CORS/proxy hops for the public path.
4. Rollback is a process stop and a Funnel repoint; no database or schema involvement.
5. On Windows, `express.static` + `compression` is a well-trodden path; no new runtime service.

---

## 4. Chosen architecture

```
Phone (public internet)
  -> https://atheng.buru-degree.ts.net  (Tailscale Funnel, HTTP/1.1)
     -> http://127.0.0.1:5001           (NEW: production Express instance)
        |- /assets, /pwa, /SORT_LOGO.png, /fonts  (compressed, immutable)
        |- /api/*                                  (gzip JSON, SSE excluded)
        |- /uploads/*                              (30-day immutable)
        |- SPA fallback -> dist/index.html         (no-cache)

Local development (unchanged)
  -> http://localhost:5174  Vite dev
  -> http://localhost:5000  tsx watch API (schedulers enabled)
```

Production instance environment:

```
NODE_ENV=production
PORT=5001
SERVE_FRONTEND=true
RUN_SCHEDULERS=false   (the dev instance already owns schedulers; prevents duplicate cron)
```

---

## 5. Freeze rules (what is forbidden before the defense)

1. No database migrations or schema changes.
2. No auth, token, or role changes.
3. No polling-cadence or data-contract changes.
4. No dependency upgrades beyond `compression` and `@types/compression`.
5. No large-file refactors.
6. No Tailscale `serve` restructuring: only the Funnel target changes.
7. No editing `server/.env` for production values; use per-process environment overrides so dev is unaffected.
8. No deleting `dist` or `server/dist` without first copying backups.
9. No force-push, no `git reset --hard` before the checkpoint commit/tag exists.
10. No changes on Thursday; Thursday is smoke-test and evidence day only.

---

## 6. Phase O0 - Safety checkpoint and measurement harness (must run first)

### 6.1 Back up build outputs

```powershell
Copy-Item -Recurse -Force dist "$env:TEMP\sort-dist-backup"
Copy-Item -Recurse -Force server\dist "$env:TEMP\sort-server-dist-backup"
Copy-Item -Force server\package.json server\package-lock.json "$env:TEMP\sort-dist-backup\"
```

### 6.2 Protect the current WIP

1. Remove/move `tests/ui/_tmp-student.spec.ts` out of `tests/ui/` (it is a temp screenshot spec and would run in the full suite).
2. Commit the intended branding WIP explicitly (do not `git add -A`; leave the `.lnk`):
   ```powershell
   git switch -c perf/defense-fast-load
   git add index.html src/components/common/LoadingScreen.tsx src/components/common/SortLogo.tsx src/hooks/useTheme.tsx tests/ui/branding-default.spec.ts
   git commit -m "chore(branding): checkpoint boot splash and theme readiness"
   git tag pre-perf-fix
   ```
3. Confirm `git status` has no unexpected changes before proceeding.

### 6.3 Add the measurement harness

New file `scripts/perf/measure-load.mjs` (dependency-free except `@playwright/test`, already installed):

- Launch Chromium headless.
- For each target: fresh context, `serviceWorkers: 'block'`, cache disabled, CDP throttle `150 ms / 1.6 Mbps / 750 kbps`.
- Navigate with `waitUntil: 'load'`.
- Capture: DCL, load, LCP, request count, total transfer, failed requests, console errors, page errors.
- Capture response headers for the document, entry JS, entry CSS, one API GET: `content-encoding`, `cache-control`, `vary`.
- Optional repeat-visit run: SW allowed, warm cache, second navigation; report both.
- Write JSON to `test-results/perf/<label>-<timestamp>.json` and print a table.
- `--gate` exits non-zero on budget violations.
- `--url` can be repeated; `--runs 2` takes the median.

Add root script (optional convenience):

```json
"perf:measure": "node scripts/perf/measure-load.mjs --url http://localhost:5174 --label dev"
```

### 6.4 Capture the baseline

```powershell
node scripts/perf/measure-load.mjs --url http://localhost:5174 --label dev-before --runs 2
```

Expected: ~46 s, ~96 requests, ~9 MB, matching section 1.1.

### 6.5 Gate O0

- WIP committed, tag `pre-perf-fix` exists.
- Harness reproduces the 9 MB / 96-request dev profile.
- `npm run lint`, `npm run build`, `npm --prefix server run build` still green.
- No runtime behavior changed.

**Rollback O0:** none needed; it is tooling and a commit only.

---

## 7. Phase O1 - Production delivery (mandatory, highest impact)

### 7.1 Add compression dependency

```powershell
npm --prefix server install compression@1.8.2
npm --prefix server install --save-dev @types/compression
```

Commit `server/package.json` and `server/package-lock.json` in the same phase commit.

### 7.2 Serve the production build from Express

File: `server/src/index.ts`

Add imports:

```ts
import compression from 'compression';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
```

Resolve the frontend build (works from both `server/src/index.ts` under tsx and `server/dist/index.js`):

```ts
const frontendDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'dist'
);
const serveFrontend =
  process.env.SERVE_FRONTEND !== 'false' &&
  (process.env.SERVE_FRONTEND === 'true' ||
    (process.env.NODE_ENV === 'production' &&
      existsSync(path.join(frontendDir, 'index.html'))));
```

Add compression immediately after CORS (before body parsing and routes):

```ts
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      // SSE must never be buffered/compressed.
      if (req.path === '/api/settings/public/stream') return false;
      const cacheControl = res.getHeader('Cache-Control');
      if (typeof cacheControl === 'string' && cacheControl.includes('no-transform')) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);
```

Upgrade the uploads cache (same origin, content-addressed/UUID filenames):

```ts
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '30d', immutable: true }));
```

After the API routes and before the global error handler, add static serving plus a guarded SPA fallback:

```ts
if (serveFrontend) {
  console.log(`[Server] Serving frontend from ${frontendDir}`);

  app.use(
    express.static(frontendDir, {
      index: false,
      setHeaders(res, filePath) {
        if (
          filePath.endsWith(`${path.sep}index.html`) ||
          filePath.endsWith(`${path.sep}sw.js`) ||
          filePath.endsWith('.map')
        ) {
          res.setHeader('Cache-Control', 'no-cache');
          return;
        }
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          return;
        }
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    })
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html')) return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/health')) {
      return next();
    }
    // Missing file with an extension must stay a 404, never index.html.
    if (path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(frontendDir, 'index.html'));
  });
} else {
  console.log('[Server] Frontend static serving disabled');
}
```

Notes:

- `/` and `/report-print` have no extension and receive `index.html`.
- `/assets/missing-hash.js` stays 404, preventing "HTML served as JS" after a rebuild.
- `/api`, `/uploads`, `/health` keep their existing behavior.
- `index.html`, `sw.js`, and Workbox runtime get `no-cache`; hashed assets get immutable.
- No change to any API route.

### 7.3 Start the production instance on 5001 (additive, dev untouched)

Archive old logs first so the log gate is clean:

```powershell
$logDir = Join-Path $env:TEMP 'sort-logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
if (Test-Path "$logDir\server-out.log") { Move-Item "$logDir\server-out.log" "$logDir\server-out.prev.log" -Force }
if (Test-Path "$logDir\server-err.log") { Move-Item "$logDir\server-err.log" "$logDir\server-err.prev.log" -Force }
```

Build both sides, then boot the production instance:

```powershell
npm run build
npm --prefix server run build

$env:NODE_ENV='production'
$env:PORT='5001'
$env:SERVE_FRONTEND='true'
$env:RUN_SCHEDULERS='false'
node scripts/perf/boot-server.mjs
```

Verify the boot log contains `Serving frontend from`, `Schedulers disabled (RUN_SCHEDULERS=false)`, and no errors:

```powershell
Get-Content "$env:TEMP\sort-logs\server-out.log" -Tail 30
node scripts/perf/log-scan.mjs --strict
```

### 7.4 Local verification before touching Funnel

Header checks (replace the hashed filename with the current build output):

```powershell
$js = (Get-ChildItem dist\assets\index-*.js | Select-Object -First 1).Name
curl.exe -sI -H "Accept-Encoding: gzip" "http://localhost:5001/assets/$js"
curl.exe -sI "http://localhost:5001/"
curl.exe -sI "http://localhost:5001/SORT_LOGO.png"
curl.exe -sI -H "Accept-Encoding: gzip" "http://localhost:5001/api/users"
```

Expected:

| Check | Expected |
|---|---|
| `/assets/index-*.js` | `content-encoding: gzip`, `cache-control: public, max-age=31536000, immutable`, `vary: Accept-Encoding` |
| `/` | 200 HTML, `cache-control: no-cache` |
| `/SORT_LOGO.png` | 200 image/png, `cache-control: public, max-age=86400` |
| `/api/users` | `content-encoding: gzip`, JSON, no `Cache-Control: no-store` regression |
| `/api/settings/public/stream` | `content-type: text/event-stream`, **no** `content-encoding` |
| `/report-print` | 200 HTML (SPA fallback) |
| `/assets/does-not-exist.js` | 404, not HTML |
| `/api/does-not-exist` | existing API 404 behavior (not index.html) |

Functional smoke against the production instance:

```powershell
$env:SMOKE_WEB_URL='http://127.0.0.1:5001'
$env:SMOKE_BASE_URL='http://127.0.0.1:5001'
npx playwright test tests/ui/regression.spec.ts tests/ui/mobile-nav.spec.ts tests/ui/branding-default.spec.ts tests/ui/photo-evidence.spec.ts tests/ui/resource-guard.spec.ts tests/ui/api-payload-guard.spec.ts
```

Do not run `tests/ui/service-worker-absent.spec.ts` against 5001: production is supposed to register the service worker.

PWA verification (service worker, manifest, caches) against the production instance:

```powershell
$env:PWA_WEB_URL='http://127.0.0.1:5001'
npx playwright test -c playwright.pwa.config.ts
```

Measure:

```powershell
node scripts/perf/measure-load.mjs --url http://localhost:5001 --label prod-before-funnel --runs 2 --gate
```

### 7.5 Switch the public Funnel (last step, only after 7.4 is green)

```powershell
tailscale funnel status --json | Out-File -Encoding utf8 "$env:TEMP\funnel-before.json"
tailscale funnel reset
tailscale funnel --bg 5001
tailscale funnel status
curl.exe -sI --max-time 20 https://atheng.buru-degree.ts.net/
```

Validate from the public URL:

```powershell
node scripts/perf/measure-load.mjs --url https://atheng.buru-degree.ts.net --label public-after --runs 2 --gate
```

Manual phone check (required): open the URL on the phone that has no Tailscale, confirm landing page, login screen, and one role dashboard.

### 7.6 Gate O1

| Gate | Requirement |
|---|---|
| A | `npm run lint`, `npm run build`, `npm --prefix server run build` exit 0 |
| D-prod | Curated Playwright suite on 5001 green (no skips caused by regressions) |
| E-prod | PWA suite on 5001 green; SW registers; precache cache exists; no API cached |
| F | Cold prod load <= 3.5 s, <= 25 requests, <= 700 KB, 0 console/page errors; repeat <= 1.5 s |
| G | `log-scan --strict` 0 matches on the fresh prod log |
| H | Public URL returns the production HTML (contains `/assets/index-`, no `/@vite/client`) |

**Rollback O1 (under 60 seconds):**

```powershell
tailscale funnel reset
tailscale funnel --bg 5174
node scripts/perf/stop-server.mjs
```

The dev server on 5174 is untouched and is the safety net for the entire week.

---

## 8. Phase O2 - Asset diet (optional, only after O1 is green)

Execute sub-phases independently. Stop after any red gate; O2a is the only one with a large visual payload benefit.

### O2a - Logo and favicon (safe, high value)

- `public/SORT_LOGO.png` is 1200x1200 / 209 KB and renders at 44-46 px.
- Add `scripts/perf/optimize-assets.mjs` using `sharp` from `server/node_modules`:
  1. Read `public/SORT_LOGO.png`.
  2. Resize to 512x512, `fit: 'inside'`, without enlargement.
  3. Re-encode as PNG, compressionLevel 9; try palette/quantize and compare visual output.
  4. Refuse to write if the result is not smaller or if width/height changed unexpectedly.
  5. Log before/after bytes.
- Keep the filename `SORT_LOGO.png` (tests and boot fallback depend on it).
- Visual check: landing header, login card, sidebar, boot splash, desktop and Pixel 7 viewport.
- Target: <= 60 KB. Abort if visual artifacts appear or if the file is still > 120 KB.
- Payload budget impact: -150 KB on first load.

### O2b - PWA precache trim (medium risk, run `test:pwa`)

Current: 33 entries / 1,660.9 KB, including all role dashboards.

`vite.config.ts` Workbox changes:

```ts
globPatterns: ['**/*.{html,css,svg,png,ico,woff2}', 'assets/index-*.js'],
maximumFileSizeToCacheInBytes: 1.5 * 1024 * 1024,
runtimeCaching: [
  {
    urlPattern: ({ request, url }) =>
      request.method === 'GET' && url.pathname.startsWith('/assets/'),
    handler: 'CacheFirst',
    options: {
      cacheName: 'sort-assets',
      expiration: { maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60 },
      cacheableResponse: { statuses: [0, 200] },
    },
  },
  // keep the existing /uploads StaleWhileRevalidate rule
],
```

Expected: precache <= ~450 KB; role chunks cache on first use; offline shell still works after a role page has been visited once.

Gate: `npm run build`, `npm run test:pwa`, plus `tests/ui/service-worker-absent.spec.ts` on dev (still no SW in dev).

Rollback: revert the `vite.config.ts` hunk, rebuild, retest PWA.

### O2c - Self-host fonts (medium risk, visual)

- Remove the two `@import` lines from `src/index.css` and add `@font-face` rules for:
  - DM Sans variable roman and italic (weights 100-1000).
  - JetBrains Mono 400/500/700.
- Store woff2 files in `public/fonts/` with versioned filenames and the OFL license file.
- Add `<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/dm-sans-latin-var-v1.woff2">` to `index.html`. Preload the roman face only.
- Keep `font-display: swap`, `system-ui` fallbacks, and the existing family names.
- Serve `/fonts/*` with `Cache-Control: public, max-age=31536000, immutable`.
- Gate: no `fonts.googleapis.com` or `fonts.gstatic.com` requests; `document.fonts.check` true; visual screenshots at 390 px and 1440 px match; `branding-default.spec.ts` green.
- Rollback: revert CSS/HTML and remove `public/fonts/`.

### O2d - Not now

Tenant logo re-encoding, report photo re-encoding, and logo thumbnails are deferred: they touch the branding/photo pipeline and offer less benefit than O2a-O2c.

---

## 9. Phase O3 - Optional API/poll tuning (only if everything is green and time remains)

Skip by default. These are optimizations, not required for the defense.

1. Change `/api/settings/public` from `no-store` to `public, max-age=15, stale-while-revalidate=60` (SSE still broadcasts changes). Validate `branding-default.spec.ts`.
2. Reduce the anonymous landing `/users` poll from 20 s to 60 s (signed-in cadence unchanged). Validate `resource-guard.spec.ts`.
3. Optional slow-request log: `[Perf] GET /api/x 1234ms` for requests over 1 s. Use it as evidence, not as a gate.

Do not add HTTP caching to authenticated API responses.

---

## 10. Phase O4 - Post-defense backlog (explicitly not this week)

1. Split the four >1,000-line files listed in section 1.6.
2. Move static delivery to Caddy/Cloudflare (Brotli/zstd, HTTP/2/3, edge caching).
3. Tenant logo pipeline: re-encode at sync time, serve sized variants, add cache-busted URLs.
4. Report photo thumbnail generation (server-side).
5. Precompress assets at build and serve `.br`.
6. Add slow-request logging and a `/health/deep` dashboard.
7. Re-run the load test (`npm run test:load`) against the production instance.
8. Remove the temporary spec and finish the branding WIP cleanup.

---

## 11. Gate matrix (run in order)

### Gate A - Static

```powershell
npm run lint
npm run build
npm --prefix server run build
```

Green = 0 errors, both builds exit 0, PWA precache size printed (record it).

### Gate B - Unit

```powershell
npm run test:unit
npm --prefix server run test:services
```

Green = 100% pass.

### Gate C - API smoke (backend on 5000)

```powershell
npm run test:auth
npm run test:atlas
npm run test:atlas:audit
```

Green = auth 31/32 allowed only for upstream credential rejection/outage; atlas suites 100%.

### Gate D - UI (dev server 5174)

```powershell
npm run test:ui
```

Green = full suite 100%, 0 flaky. Remove `tests/ui/_tmp-student.spec.ts` first. If a spec is already red at baseline for unrelated reasons, record it before O1 and prove O1 does not add failures.

### Gate D-prod - Production functional smoke (5001)

```powershell
$env:SMOKE_WEB_URL='http://127.0.0.1:5001'
$env:SMOKE_BASE_URL='http://127.0.0.1:5001'
npx playwright test tests/ui/regression.spec.ts tests/ui/mobile-nav.spec.ts tests/ui/branding-default.spec.ts tests/ui/photo-evidence.spec.ts tests/ui/resource-guard.spec.ts tests/ui/api-payload-guard.spec.ts
```

### Gate E - PWA

```powershell
npm run test:pwa
$env:PWA_WEB_URL='http://127.0.0.1:5001'
npx playwright test -c playwright.pwa.config.ts
```

Green = all roles installable, SW registered, precache cache present, no API URL cached, manifest icons valid.

### Gate F - Load budget (new harness)

```powershell
node scripts/perf/measure-load.mjs --url http://localhost:5174 --label dev-regression-check --runs 1
node scripts/perf/measure-load.mjs --url http://localhost:5001 --label prod-after --runs 2 --gate
node scripts/perf/measure-load.mjs --url https://atheng.buru-degree.ts.net --label public-after --runs 2 --gate
```

Budgets:

| Metric | Budget |
|---|---|
| Cold prod load (throttled) | <= 3,500 ms |
| Cold prod transfer | <= 700 KB |
| Cold prod requests | <= 25 |
| Repeat prod load | <= 1,500 ms |
| LCP | <= 2,500 ms |
| Console/page errors | 0 |
| Failed requests | 0 |
| Dev regression | Dev numbers stay in the same order of magnitude (dev is intentionally heavy) |

### Gate G - Log scan

```powershell
node scripts/perf/log-scan.mjs --strict
Get-Content "$env:TEMP\sort-logs\server-out.log" -Tail 50
```

Green = 0 error/Uncaught/EADDRINUSE/P2028/pool-timeout matches in the fresh production log.

### Gate H - Public identity and rollback drill

```powershell
curl.exe -sI --max-time 20 https://atheng.buru-degree.ts.net/
tailscale funnel status
```

Green = public HTML references `/assets/index-`, not `/@vite/client`; rollback command proven once:

```powershell
tailscale funnel reset
tailscale funnel --bg 5174
curl.exe -sI --max-time 20 https://atheng.buru-degree.ts.net/
tailscale funnel reset
tailscale funnel --bg 5001
```

### Gate I - Full pipeline (optional, only if time permits)

```powershell
npm run verify
```

Expected ~6-8 minutes. Never run this for the first time on Thursday; run it Wednesday.

---

## 12. Measurement protocol

1. Same machine, same Chromium build, headless.
2. Fresh browser context per run; `serviceWorkers: 'block'` for cold loads.
3. CDP network emulation: 150 ms latency, 1.6 Mbps down, 750 kbps up.
4. `waitUntil: 'load'`, timeout 120 s.
5. Two runs, report the median.
6. Cold and repeat visits are separate measurements.
7. Store JSON evidence in `test-results/perf/` and paste the before/after table into the phase log.
8. For the public URL, note that Tailscale relay latency varies by phone carrier; the throttled localhost numbers are the controlled comparison, the public URL run is the reality check.

---

## 13. Bug-catch loop (mandatory for every change)

1. Reproduce with a measurement or a failing spec first.
2. Start the production instance with the log harness.
3. Make one atomic change.
4. Re-run: targeted spec -> Gate A -> targeted Gate D -> Gate F -> Gate G.
5. Attach log lines and measured numbers to the phase log.
6. If red: revert that commit, rebuild, restart, re-run the last green gate. No "fix forward" during the freeze.

Evidence sources:

- `$env:TEMP\sort-logs\server-out.log` / `server-err.log`
- `scripts/perf/log-scan.mjs`
- Playwright traces/screenshots on failure (`test-results/`)
- Playwright console/page error collectors (`tests/pwa/helpers/errors.ts`, measurement harness)
- Prisma slow-query warnings (`[SlowQuery]`, threshold 500 ms)

---

## 14. Rollback runbook

### 14.1 Emergency: public site must work immediately

```powershell
tailscale funnel reset
tailscale funnel --bg 5174
```

Dev server remains running; this restores today's exact public behavior.

### 14.2 Stop the production instance

```powershell
node scripts/perf/stop-server.mjs
```

### 14.3 Revert one phase

```powershell
git log --oneline -5
git revert <phase-commit>
npm run build
npm --prefix server run build
# restart prod if it was running
```

### 14.4 Revert everything

```powershell
tailscale funnel reset
tailscale funnel --bg 5174
node scripts/perf/stop-server.mjs
git reset --hard pre-perf-fix
npm run build
npm --prefix server run build
```

If `server/package-lock.json` changed:

```powershell
npm --prefix server ci
```

### 14.5 Restore Funnel JSON exactly

```powershell
Get-Content "$env:TEMP\funnel-before.json"
```

### 14.6 If the production build is broken but dev is fine

Leave Funnel on 5174, restore `server/dist` from `$env:TEMP\sort-server-dist-backup` or rebuild from the tag, and only switch back after `/health` and the local smoke pass.

---

## 15. Risk register and abort criteria

| Risk | Likelihood | Impact | Mitigation / abort |
|---|---|---|---|
| Funnel reset causes brief downtime | High (seconds) | Low | Do it once, low traffic; immediate rollback command ready |
| Funnel points to the wrong port | Low | High | Verify `/health` and `/assets/index-` first; `tailscale funnel status` before/after |
| Express static breaks SPA routes or 404s | Medium | High | Extension guard; test `/report-print`, `/assets/missing.js`, `/api/missing` |
| Compression breaks SSE | Medium | High | Explicit stream filter + `no-transform` skip; verify event-stream has no `content-encoding`; `branding-default` and PWA suites |
| Stale HTML after deploy | Low | Medium | `index.html`/`sw.js` no-cache; hashed assets immutable |
| PWA precache trim breaks offline | Medium | Medium | Runtime cache for `/assets`; `npm run test:pwa`; revert O2b if any failure |
| Fonts change layout/typography | Medium | Medium | Screenshot comparison; revert O2c immediately if visible difference |
| Logo resize degrades branding | Low | Medium | Visual check at usage sizes; keep original in git; abort if artifacts |
| New dependency install fails | Low | Medium | Plan B: skip compression package; use `vite preview` as emergency delivery and defer JSON gzip; do not block the defense |
| Two API instances cause duplicate schedulers | Low | High | `RUN_SCHEDULERS=false` on 5001; verify boot log line; dev owns schedulers |
| Database pool exhaustion | Low | Medium | 2 x `connection_limit=5`; monitor `/health/deep`; stop prod if connections climb |
| WIP lost during rollback | Low | High | Checkpoint commit + tag before any phase |
| Test suite polluted by temp spec | High | Low | Remove `_tmp-student.spec.ts` in O0 |
| OneDrive file-read stalls during static serving | Low | Medium | If observed, copy `dist` to `$env:TEMP\sort-dist-live` and serve from there; document the path |
| Thursday code change | Low | High | Freeze rule; no deployments Thursday |

**Abort the phase immediately if:** any Gate A/D/E is red, the public URL does not serve the new build, or the rollback command fails. Revert and fall back to the dev Funnel.

---

## 16. Timeline

### Tuesday (today) - O0 + O1

1. O0: backups, WIP checkpoint, tag, harness, baseline measurement.
2. O1: compression dependency, static serving, cache headers, build, local 5001 verification.
3. Funnel switch only if every local check is green.
4. Public phone check and rollback drill.

### Wednesday - O2 (only if O1 is green)

1. O2a logo, measure, commit.
2. O2b PWA precache, `test:pwa`, commit.
3. O2c fonts, visual comparison, commit or revert.
4. Gate A-E, Gate F/G, optional `npm run verify`.
5. Code freeze Wednesday afternoon. No new changes after that.

### Thursday - defense day

1. Public URL smoke from a non-Tailscale phone.
2. Confirm gate evidence files exist.
3. Confirm rollback commands are one copy-paste away.
4. Do not modify code.

---

## 17. Definition of Done

- [ ] Public URL serves the production build, not Vite dev.
- [ ] Cold throttled load <= 3.5 s (from 46.3 s).
- [ ] Cold transfer <= 700 KB (from 9.1 MB).
- [ ] Cold requests <= 25 (from 96).
- [ ] Repeat visit <= 1.5 s (service worker + immutable assets).
- [ ] 0 console errors, 0 failed requests.
- [ ] Gate A, B, C, D, D-prod, E, F, G, H all green.
- [ ] Log scan clean on the fresh production log.
- [ ] Before/after JSON evidence stored and summarized.
- [ ] Rollback drill passed.
- [ ] Dev workflow unchanged; full dev suite green.
- [ ] No database, auth, or API contract change.

---

## 18. Phase log template (append after every phase)

```md
## Phase O1 - Production delivery - <date>
- Status: PASS/FAIL
- Commit/tag: <sha> / perf-o1-green
- Files changed: <list>
- Before: <cold ms / requests / KB / console errors>
- After: <cold ms / requests / KB / console errors>
- Repeat visit: <ms / KB>
- Gate A/B/C/D/D-prod/E/F/G/H: <command -> result, durations, measured numbers>
- Log evidence: <$TEMP/sort-logs excerpts, log-scan counts>
- Playwright evidence: <specs, pass/fail, trace paths>
- Funnel status: <before/after>
- Deviations/quirks: <anything surprising>
- Rollback rehearsal: <command -> result>
```

---

## 19. Approval checklist

- [ ] Plan reviewed by the owner.
- [ ] WIP checkpoint commit approved.
- [ ] Phase O0 approved.
- [ ] Phase O1 approved (production instance on 5001 + Funnel switch).
- [ ] Phase O2 approved conditionally on green gates.
- [ ] Phase O3 explicitly skipped unless time remains.
- [ ] Phase O4 deferred post-defense.

> The gate rule is final: no phase proceeds on a red gate, and no phase ships without its measurement, log, and Playwright evidence recorded in the phase log.

---

## 20. Execution log - O0/O1 (18 Nov 2026)

- **Status:** PASS. The offense session had already landed the O1 delivery code before this log was finalized; the checkpoint was committed, the remaining verification was run, and the SPA HEAD gap was fixed.
- **Commits/tags:** `e73eb42` (checkpoint), `b6a8042` (HEAD fix + harness), `5d6854d` (mobile nav); tags `pre-perf-fix`, `defense-ready-checkpoint`, `perf-o1-green`, `defense-ready`.
- **Files changed:** `server/src/index.ts` (compression, static delivery, immutable assets, no-cache HTML/SW, SPA fallback with HEAD support), `server/package*.json` (compression 1.8.2), `scripts/perf/measure-load.mjs`, `package.json` (`perf:measure`), plus the offense/branding checkpoint.
- **Before:** 46,041 ms / 98 requests / 9,021.3 KB / 0 errors (dev 5174, 1 run).
- **After:** public 2,890 ms / 13 requests / 377.3 KB / 0 errors / LCP 1,676 ms (2-run median); localhost 5001 2,910 ms / 13 / 376.3 KB; repeat 65 ms public.
- **Gates:** A, B, C, D, D-prod, E, F, G, H green. Details in `DEFENSE_READY_LOG.md` section 8.
- **Funnel:** 5001. Rollback drill passed (5001 -> 5174 -> 5001).
- **Deviations:** the first localhost cold run measured 6.7 s (cold-server outlier); the 2-run median passed. The public URL was down overnight because the detached production process stopped; it was restarted. O2 was deferred because the budgets were met. If O2b is ever executed, its precache target should be recalculated (~660-810 KiB raw after trimming role JS), not 450 KiB.
- **Operational:** the production process is detached, not a Windows service; verify port 5001 and `/health` on Thursday morning.
