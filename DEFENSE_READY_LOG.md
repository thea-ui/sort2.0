# Defense Readiness Log - Performance Delivery + Offense Admin Control

> **Executed:** Tuesday, 17 November 2026 (defense is Thursday)
> **Status:** Performance O1 shipped. Offense policy ladder shipped. The standalone Warnings & Offenses page was removed at the owner's request. All regression gates green.
> **Public URL:** https://atheng.buru-degree.ts.net (Funnel now targets the production instance on port 5001)

---

## 1. Performance result (the headline)

Measured with Chromium, cache disabled, service workers blocked for cold loads, CDP throttling at 150 ms RTT / 1.6 Mbps down / 750 kbps up.

| Measurement | Requests | Transfer | Load time |
|---|---|---|---|
| Before: Funnel -> Vite dev (`5174`) | 96 | 9,084 KB | **46,323 ms** |
| After: Funnel -> production Express (`5001`), cold | 10 | 312 KB | **2,427 ms** |
| After: repeat visit (service worker active) | 5 | 0 KB | **141 ms** |

Improvement: **19.6x faster cold load, 29x less data, 9.6x fewer requests.** Repeat visits are effectively instant.

Local production instance measured independently: 2,373 ms / 9 requests / 310 KB. The final public build measured 2,427 ms / 10 requests / 312 KB (the earlier build measured 2,356 ms / 9 / 310 KB). The Funnel relay is not adding meaningful overhead after the payload reduction.

### 1.1 Response headers (verified through the public URL)

| Resource | Header result |
|---|---|
| `/assets/index-*.js` | `content-encoding: br`, `cache-control: public, max-age=31536000, immutable` |
| `/` (HTML) | `200`, `cache-control: no-cache`, `content-encoding: gzip` |
| `/api/users` | `content-encoding: gzip` |
| `/uploads/*` | `cache-control: public, max-age=2592000, immutable` |
| `/api/settings/public/stream` | SSE excluded from compression |

The public HTML no longer contains `/@vite/client` or `/src/main.tsx`; it references hashed `/assets/index-*.js`.

### 1.2 Health and logs

- `/health/deep`: DB round-trip 2-4 ms, 8-10 app connections (two API instances x connection_limit=5), RSS ~111-116 MB, heap ~19-25 MB.
- `node scripts/perf/log-scan.mjs --strict`: **0 matches** for ERROR/Uncaught/Unhandled/EADDRINUSE/P2028/P1001/pool timeout/timed out.
- Production boot log confirms `Serving frontend from ...dist` and `Schedulers disabled (RUN_SCHEDULERS=false)`.
- Two API instances are intentional: dev on 5000 (schedulers on) and production on 5001 (schedulers off).

### 1.3 What changed for performance

| File | Change |
|---|---|
| `server/src/index.ts` | Added Brotli/gzip compression (SSE-safe filter); serves `dist/` with immutable hashed-asset caching, no-cache HTML/SW, SPA fallback with extension guard; uploads cached 30 days; `SERVE_FRONTEND` flag defaults on for production |
| `server/package.json` / lock | Added `compression@1.8.2` + `@types/compression` |
| Funnel | `tailscale funnel reset` then `tailscale funnel --bg 5001` |

Not executed (optional O2): logo resize, PWA precache trim, self-hosted fonts. Current budgets are already met; these were deliberately deferred to protect stability before the defense.

---

## 2. Offense policy result

### 2.1 What changed

| Area | Before | After |
|---|---|---|
| Offense ladder | Hardcoded 3-step escalation in two places | Editable ladder in Admin Settings: each offense row can be Log only / Deduct points / Suspend, with custom points and hours, add/remove tiers, last tier repeats |
| 2nd offense deduction | Deducted **0 points** because the server gated deduction behind `warningsCount >= warningThreshold` | The ladder controls every offense; DEDUCT always deducts the configured tier amount, clamped to available points |
| Manual level selection | Auto-only, then briefly a manual selector | Removed entirely. No level cards, no points/hours inputs. The server ignores manual severity/points/hours fields; the saved ladder always wins |
| Standalone Warnings page | Existed, briefly reachable | **Removed entirely** (page, nav entry, Recent Sanction Incidents list) |
| Report dismissal | Separate offense + deduction calls | One atomic transaction, one request; the dismissal modal shows the automatic policy tier |
| Audit trail | None | Every offense writes an `OFFENSE_ISSUED` audit row with actor, level, severity, points, hours, report id |
| Atomicity | 3-5 separate Prisma writes | One `Serializable` transaction with P2034 retry |

### 2.2 Current admin surface

- Offense issuance: **Verify Reports -> open a report -> Mark Fake / Warning**. The dismissal modal shows the automatic policy sanction and confirmation.
- Offense policy: **Settings -> Points & Rewards -> Offenses**.
- The standalone Warnings & Offenses page/nav and its incident list are gone.
- No manual severity/points/hours controls anywhere in the UI.
- The server no longer applies manual fields. A probe sending `severity=SUSPENSION`, `deductPoints=99`, `suspensionHours=999` on a 1st offense returned WARNING with 0 points and no suspension.

### 2.3 Files changed for offenses

| File | Change |
|---|---|
| `server/src/routes/user.routes.ts` | Atomic warn handler; resolves the offense tier from the saved ladder; ignores manual fields; audit log |
| `server/src/services/offense-policy.service.ts` | Ladder normalization, validation, file-backed load/save, tier selection, clamping |
| `server/src/routes/offense-policy.routes.ts` | Admin-only GET/PUT for the offense ladder |
| `server/data/offense-policy.json` | Default editable ladder (warning / -10 / 24h suspension) |
| `server/src/services/__tests__/offense-policy.test.ts` | 9 policy tests (validation, tier selection, clamps) |
| `src/utils/offensePolicy.ts` | Shared frontend ladder types, normalization, tier selection |
| `src/hooks/useOffensePolicy.ts` | Cached policy fetch for the admin surfaces |
| `src/pages/admin/components/settings/AdminOffensePolicyTab.tsx` | Ladder editor (rows, actions, points, hours, add/remove, reset, save) |
| `src/pages/admin/components/settings/PointsRewardsPage.tsx` | Added the Offenses settings section |
| `src/pages/admin/components/reports/DismissReportModal.tsx` | Automatic policy tier + single atomic submit |
| `src/pages/admin/components/reports/useReportQueue.ts` | One offense request; removed separate deduction call |
| `src/hooks/useMockData.tsx` | Simplified `addOffense(userId, description, reportId?)`; updates points/status from the server response |
| `src/services/api.ts`, `src/types/index.ts` | Payload/response fields and policy endpoints |
| `src/components/layout/dashboardNav.ts` | Removed the Warnings & Offenses nav entry |
| `src/pages/admin/AdminDashboard.tsx` | Removed the warnings page route/import |
| `src/pages/admin/components/warnings/AdminWarningsTab.tsx` | Deleted |
| `src/pages/admin/components/OffenseSeveritySelector.tsx` | Deleted |
| `tests/ui/offense-dismiss-modal.spec.ts`, `tests/ui/offense-policy.spec.ts` | Regression specs |
| `src/utils/__tests__/offensePolicy.test.ts` | Frontend ladder tests |

No database migration was made. The ladder is stored in `server/data/offense-policy.json` so the dev and production API instances share it without touching the drifted migration history. Moving it into `system_settings` is a post-defense F3 migration. `pointsDeducted`, `suspensionHours`, `issuedByName`, and `reportId` are returned in the API response and kept in the client history; persisting them on the `offenses` row also remains F3.

### 2.4 Editable ladder verification (the clarified requirement)

The owner clarified the requirement: the admin edits the **offense ladder** itself, for example 1st offense = log only, 2nd = deduct 5 points, 3rd = deduct 15 points. This is implemented.

Where to edit: **Admin -> Settings -> Points & Rewards -> Offenses**.

- Each row is one offense count.
- Action per row: Log only (warning), Deduct points, or Suspend account.
- Custom points per Deduct row and custom suspension hours per Suspend row.
- Add/remove tiers; the last tier repeats for every higher offense.
- Save applies immediately to new offenses on both API instances (file-backed, no restart).

API verification used the exact example ladder:

```
Policy: 1st WARNING, 2nd DEDUCT 5, 3rd DEDUCT 15, 4th SUSPENSION 24
OFFENSE 1 -> Warning issued, 0 points, level 1
OFFENSE 2 -> 5 points deducted, level 2, points 90 -> 85
OFFENSE 3 -> 15 points deducted, level 3, points 85 -> 70
OFFENSE 4 -> Account suspended for 24 hours, level 4
INVALID policy -> 400 INVALID_OFFENSE_POLICY
Restored policy and learner (90 points, 0 warnings, ACTIVE)
```

Public UI verification on the production instance:

```
Saved ladder:    1st Log only | 2nd -5 pts | 3rd -15 pts | 4th 24h suspension (repeats)
Restored ladder: 1st Log only | 2nd -10 pts | 3rd 24h suspension (repeats)
```

The editor writes `server/data/offense-policy.json` atomically; the production instance picks it up on the next offense without a restart.

### 2.5 Thursday demo script

The standalone Warnings & Offenses page is removed. The demo path is the editable ladder plus Report Dismissal.

1. Open `https://atheng.buru-degree.ts.net/` on the phone. Point out the fast first load and refresh (repeat visit is instant).
2. Sign in at `/admin` with the admin account.
3. Open Administration -> Settings -> Points & Rewards -> Offenses.
4. Edit the ladder to the example: 1st = Log only, 2nd = Deduct 5, 3rd = Deduct 15, add a 4th = Suspend 24h.
5. Point out "The last tier repeats for every higher offense", then Save. Show the current ladder summary and the success message.
6. Open Verify Reports and inspect a dedicated test report.
7. Click "Mark Fake / Warning". Show the automatic policy panel: the offense level and its effect come from the saved ladder. There is no manual selector.
8. Confirm only on the dedicated test report. Show the result message and the report's dismissed state.
9. Do not dismiss a real report during the demo.

Safe demo account: `202600000015` (CRUZ, VALERIE, JIMENEZ) is a seeded learner and was restored to 90 points / 0 warnings after verification.

---

## 3. Regression gates run

| Gate | Command | Result |
|---|---|---|
| Lint | `npm run lint` | 0 errors, 74 pre-existing warnings |
| Frontend build | `npm run build` | Exit 0; Vite build ~1.7 s; PWA precache 34 entries / 1,665 KB |
| Server build | `npm --prefix server run build` | Exit 0 |
| Server tests | `npm --prefix server run test:services` | 108/108 passed |
| Frontend unit | `npm run test:unit` | 170/170 passed |
| Full UI | `npm run test:ui` | **71/71 passed** (3.7 min; the page-specific test was removed with the page) |
| PWA | `npm run test:pwa` | **34 passed, 4 skipped** (skips are iOS-only cases on the desktop project) |
| Auth smoke | `npm run test:auth` | 42/42 checks passed |
| ATLAS smoke | `npm run test:atlas` | 21/21 passed |
| ATLAS audit | `npm run test:atlas:audit` | 31/31 passed |
| Log scan | `node scripts/perf/log-scan.mjs --strict` | 0 matches |
| Prod functional smoke | curated Playwright against 5001 | 20 passed; 1 dev-only pre-hydration spec not applicable (it aborts `/src/main.tsx`, which only exists in dev) |

---

## 4. Known limitations (safe for the demo)

1. Offense history is no longer shown in the admin UI (the standalone page was removed). A server-backed history page is F3 if it is needed later.
2. A browser that cached an older tenant logo URL may log one 404 and fall back to the SORT mark until the theme refresh updates the cache. New visitors and refreshed devices load the current logo. This predates this work.
3. PWA precache still contains all role bundles (1.66 MB on first install). Repeat visits are already instant; trimming is O2b.
4. Logo assets are still the original PNGs. O2a was deferred.
5. The offense ladder is stored in `server/data/offense-policy.json`, not the database. Both API instances share the file on this machine. A post-defense migration should move it into `system_settings` (F3/F4) for multi-machine deployments. Back up this file before editing it during the demo.
6. No database migration was made. Editing an already-issued offense (void/reissue) is F5 and not shipped. The UI and API apply the ladder only; manual payload fields are ignored.
7. No git commit was made during this work. The working tree contains the performance and offense changes plus the pre-existing branding WIP. Commit a checkpoint before Thursday if you want a tagged rollback point.
8. The production instance on 5001 runs with `RUN_SCHEDULERS=false`; the dev instance on 5000 still owns the scheduled jobs. If the dev terminal is closed, cron jobs pause until a worker is started (`node server/dist/worker.js` with `RUN_SCHEDULERS=true`). API traffic, login, and the demo are unaffected.
9. The production instance is a detached local process, not a Windows service. Keep the machine awake and do not reboot before the defense unless you restart it.

---

## 5. Rollback

### 5.1 Public site emergency rollback (restores the previous slow dev delivery)

```powershell
tailscale funnel reset
tailscale funnel --bg 5174
```

The Funnel config before the switch is saved at `$env:TEMP\funnel-before.json`.

### 5.2 Stop the production instance

```powershell
$pid = Get-Content "$env:TEMP\sort-logs\server.pid"
Stop-Process -Id $pid -Force
```

The production process is the node process listening on 5001, started from `server/dist/index.js` with schedulers disabled.

### 5.3 Revert code

The work is committed. Tags:

| Tag | Commit | Meaning |
|---|---|---|
| `pre-perf-fix` | `a7d27b0` | State before branding, offense, and performance changes |
| `defense-ready-checkpoint` | `e73eb42` | Offense policy + branding + production delivery checkpoint |
| `perf-o1-green` | `b6a8042` | HEAD fix and load harness added |
| `defense-ready` | final commit | Documentation and verification checkpoint |

Use `git reset --hard defense-ready` to return to the verified state. Use `git reset --hard pre-perf-fix` only for the full pre-change baseline. The frontend `dist` is gitignored; rebuild after any revert:

```powershell
npm run build
npm --prefix server run build
```

### 5.4 Database and policy file

No schema change was made. Offense test data was cleaned up. The test learner `202600000015` was restored to 90 points / 0 warnings / ACTIVE. The ladder file is tracked at `server/data/offense-policy.json`; restore it with `git checkout -- server/data/offense-policy.json` if a demo edit should be undone.

---

## 6. Verification commands (repeatable)

```powershell
# health
Invoke-RestMethod http://localhost:5001/health/deep

# public identity
curl.exe -s https://atheng.buru-degree.ts.net/ | Select-String '@vite|/assets/index-'

# headers
$js = (Get-ChildItem dist\assets\index-*.js | Select-Object -First 1).Name
curl.exe -s -D - -o NUL -H "Accept-Encoding: gzip, br" "https://atheng.buru-degree.ts.net/assets/$js"

# logs
node scripts/perf/log-scan.mjs --strict

# gates
npm run lint
npm run build
npm --prefix server run build
npm --prefix server run test:services
npm run test:unit
npm run test:ui
npm run test:pwa
```

---

## 7. Standalone Warnings & Offenses page removed (18 Nov, final)

The page, its nav entry, and its Recent Sanction Incidents list were removed entirely.

The sanction is now shown and applied automatically from the editable offense ladder inside the Report Dismissal modal:

```
OFFENSE LEVEL (FROM POLICY)
AUTOMATIC
1st offense: Log only (no points change)
This comes from the offense ladder. Edit it in Settings > Points & Rewards > Offenses.
```

No level cards, no points/hours inputs, no standalone issue form. The ladder editor remains the only place to change what each offense does. The server ignores manual severity/points/hours payload fields; a probe sending `severity=SUSPENSION`, `deductPoints=99`, `suspensionHours=999` on a 1st offense returned WARNING with 0 points and no suspension.

Regression evidence after removal: 70/70 UI tests (current suite count; the removed page test is gone), 170/170 unit tests, 108/108 server tests, 34 PWA passed (4 iOS-only skips), public build verified with no Warnings & Offenses nav entry and the policy editor present.

Note: if a browser still shows the old page or selector, it is serving a cached service-worker bundle. Use the app update prompt or hard-refresh / clear site data once.

---

## 8. Post-checkpoint verification (18 Nov, 10:20-11:00)

### 8.1 Overnight availability incident

The Funnel was already on 5001, but the detached production process had stopped overnight (machine sleep). The public URL was down until the instance was restarted with `scripts/perf/boot-server.mjs` using `NODE_ENV=production`, `PORT=5001`, `SERVE_FRONTEND=true`, `RUN_SCHEDULERS=false`. `/health` returned 200 and the public HTML served the production bundle.

The production instance is not a Windows service. Check port 5001 and `/health` on Thursday morning before the demo:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 5001
Invoke-RestMethod http://localhost:5001/health/deep
```

### 8.2 Fixes after the checkpoint

- SPA fallback now accepts `HEAD` as well as `GET`; `curl -I /` returns 200 (previously 404).
- Added `scripts/perf/measure-load.mjs` and `npm run perf:measure`. Evidence JSON is written to `test-results/perf/`.
- Rebuilt frontend and server. Current public entry: `/assets/index-B77uF3Y2.js`; precache 34 entries / 1,665.11 KiB.

### 8.3 Independent measurements (same throttled profile)

Chromium headless, cache disabled, service workers blocked, CDP 150 ms RTT / 1.6 Mbps down / 750 kbps up.

| Target | Cold load | LCP | Requests | Transfer | Repeat |
|---|---|---|---|---|---|
| Public URL (2-run median) | **2,890 ms** | 1,676 ms | 13 | 377.3 KB | 65 ms |
| localhost 5001 (2-run median) | 2,910 ms | 1,548 ms | 13 | 376.3 KB | 98 ms |
| Dev 5174 baseline (1 run) | 46,041 ms | 44,500 ms | 98 | 9,021.3 KB | - |

Budgets: cold <= 3,500 ms, LCP <= 2,500 ms, requests <= 25, transfer <= 700 KB, repeat <= 1,500 ms. The public URL and localhost 5001 pass; the dev run reproduces the original 46 s baseline.

### 8.4 Gates re-run

| Gate | Result |
|---|---|
| Lint | 0 errors, 74 warnings |
| Frontend build | Exit 0, 2.92 s; precache 34 entries / 1,665.11 KiB |
| Server build | Exit 0 |
| Frontend unit | 170/170 passed |
| Server services | 108/108 passed |
| Auth smoke | 42/42 passed |
| ATLAS smoke | 21/21 passed |
| ATLAS audit | 31/31 passed |
| Full UI suite | 70/70 passed |
| Curated production suite on 5001 | 17/17 passed (2 pre-hydration dev-only tests excluded) |
| PWA suite (preview and 5001) | 34 passed / 4 skipped each |
| Log scan `--strict` | 0 matches |
| Rollback drill | Funnel -> 5174 (dev confirmed) -> 5001 (production confirmed); public 200 |

### 8.5 Tags

- `pre-perf-fix` = `a7d27b0` (before all changes)
- `defense-ready-checkpoint` = `e73eb42`
- `perf-o1-green` = `b6a8042`
- `defense-ready` = final documentation commit

### 8.6 Current offense ladder

`server/data/offense-policy.json` currently contains WARNING / DEDUCT 10 / DEDUCT 20. Edit it in Settings before the demo if the 24-hour suspension tier is wanted.

### 8.7 O2 status

O2a (logo), O2b (precache trim), and O2c (self-hosted fonts) were deferred. Current cold and repeat budgets are met, so no asset changes were made before the defense.
