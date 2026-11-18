# SORTv2 - Offense Admin Control Plan

> **Document type:** Feature plan with current-state audit, design options, gates, and rollback.
> **Scope:** Let admins choose/modify the offense level applied to a user, see consistent offense history, and configure what each level does.
> **Status:** **Editable offense ladder SHIPPED AND VERIFIED for the Thursday demo.** The admin edits the ladder in Settings > Points & Rewards > Offenses (1st log only, 2nd -5, 3rd -15, etc.); the server applies it automatically. Atomic deduction/suspension and audit logging are live. The standalone Warnings & Offenses page, its nav entry, and the manual level selector were removed. Offenses are issued from Report Dismissal. F3 (server-backed history), F5 (void/reissue), and F6 (catalog) remain planned. Evidence is in `DEFENSE_READY_LOG.md`.
> **No database migration was made.** The ladder is file-backed at `server/data/offense-policy.json` for the defense; moving it into the database is a post-defense task.
> **Owner decision (17-18 Nov):** manual offense-level selection was removed end-to-end. The sanction is always the editable policy ladder. The server ignores manual severity/points/hours payload fields. Any "manual override" references below are historical design notes, superseded by the ladder editor and the page removal.
> **Constraint:** Performance fix (`PERFORMANCE_DEFENSE_FIX_PLAN.md`) is priority before the Thursday defense. Do not mix the two workstreams.

---

## 0. direct answer: is the offenses feature working?

**Partially. It is not reliable as an admin feature today.**

| Flow | Status | Evidence |
|---|---|---|
| Issue a warning from Admin > Offenses & Warnings | Persists to DB and shows locally | `src/hooks/useMockData.tsx:895-945` calls `POST /users/:id/warn`, appends to local state |
| Choose the offense level manually | **Missing** | UI only shows "auto-determined"; `AdminWarningsTab.tsx:111-142` has no selector |
| 2nd offense deducts points from the Warnings tab | **Broken (deducts 0)** | Server gates deduction behind `warningsCount >= warningThreshold`; level 2 is below 3, so 0 points. `server/src/routes/user.routes.ts:148-166` |
| Dismiss report deducts points | Works by a separate call, but fragile | `useReportQueue.ts:165-200` calls `addOffense` then `deductPoints` separately; no single transaction |
| Suspension works | Works | Server sets `SUSPENDED` + `suspendedUntil`, deletes sessions; auth blocks login (`auth.routes.ts:122-142, 422-435`) |
| Offense history across devices | **Broken** | No `GET /api/offenses`; offenses are loaded only from `localStorage` (`useMockData.tsx:258,268,579`) |
| Seeded offenses visible in admin | **Broken** | Seeder writes DB rows; UI never fetches them |
| Configure what each level does | **Missing UI** | Settings fields exist (`warningAutoDeductAmount`, `suspensionDurationHours`, `dismissPointPenalty`) but no admin screen |
| Audit trail (who issued, points, report link) | **Missing** | `Offense` model has no actor/points/report columns; no audit log write |
| Offense records editable/voidable | **Missing** | No endpoint or UI |

### 0.1 Root causes

1. **Two sources of truth.** The server writes offenses; the client reads its own `localStorage` copy and never hydrates from the server.
2. **Hardcoded escalation duplicated in two places.** `src/utils/reportQueueUtils.ts:167` and `src/hooks/useMockData.tsx:895` both compute 1=WARNING, 2=DEDUCT, 3+=SUSPENSION.
3. **Deduction semantics are inconsistent.** The server gates deduction on `warningThreshold`; the Warnings tab sends no deduction; the Dismiss flow deducts separately with `dismissPointPenalty`. Result: 0 in one path, 10 in another, and a double-deduct risk if the server gate ever passes.
4. **Non-atomic writes.** `POST /users/:id/warn` performs 3-5 separate Prisma writes with no transaction; a failure midway leaves points/warnings/suspension inconsistent.
5. **No offense API surface beyond create.** No list, no filter, no detail, no correction.
6. **No policy UI.** The fields are editable through `PATCH /api/settings` but absent from the admin screens.

---

## 1. Goal and recommended behavior

### 1.1 Goal

An admin can decide the sanction level for each offense, with the system suggesting a sensible default, and every applied sanction is recorded once, enforced by the server, and visible to every admin/device.

### 1.2 Recommended default policy

| Offense count | Suggested level | Effect |
|---|---|---|
| 1st | WARNING | Record only; offense count +1 |
| 2nd | DEDUCT | Record + deduct configured points (default 10) |
| 3rd+ | SUSPENSION | Record + suspend configured hours (default 24) + invalidate sessions |

Rules:

- The suggestion is computed from the user's offense count and `warningThreshold` (default 3).
- The admin can override any suggestion at issue time.
- Manual override must preview the exact effect before confirmation.
- The server is authoritative: if the client sends no severity, the server computes the default; if the client sends one, the server validates and applies it.
- Deduction is clamped to the user's available points and the actual deducted amount is recorded.
- Suspension duration is clamped to a safe range (for example 1-168 hours).
- All effects happen in one database transaction.

### 1.3 What "modify" can mean (choose scope)

| Option | Meaning | Recommendation |
|---|---|---|
| A | Choose the level when issuing the sanction | **Ship first** |
| B | Configure what each level does (points/hours/escalation) | Ship second |
| C | Edit or void an already-issued offense | Ship last; use void + reissue, never silent in-place edits |

This plan includes all three, phased.

---

## 2. Proposed API contract

### 2.1 Issue an offense (extend the existing endpoint)

`POST /api/users/:id/warn` (admin only)

```jsonc
{
  "description": "Mixed food scraps in plastic sorting bin",
  "severity": "DEDUCT",            // optional; server computes default when omitted
  "deductPoints": 10,             // optional; defaults to settings.warningAutoDeductAmount
  "suspensionHours": 24,         // optional; defaults to settings.suspensionDurationHours
  "reportId": "<uuid>",          // optional; links a dismissed-report offense
  "justification": "..."         // optional; required by policy when configured
}
```

Response:

```jsonc
{
  "message": "10 points deducted",
  "offense": {
    "id": "...",
    "userId": "...",
    "description": "...",
    "severity": "DEDUCT",
    "pointsDeducted": 10,
    "suspensionHours": 0,
    "reportId": null,
    "createdAt": "2026-11-17T..."
  },
  "user": { "id": "...", "warningsCount": 2, "points": 90, "accountStatus": "ACTIVE" },
  "warningsCount": 2,
  "pointsDeducted": 10
}
```

Server rules:

1. Validate `severity` against the enum.
2. Compute the default severity when omitted:
   `level = user.warningsCount + 1; level === 1 ? WARNING : level === 2 ? DEDUCT : SUSPENSION`
   (replace the magic "3" with `settings.warningThreshold` clamped to >= 3).
3. WARNING: increment offense count only.
4. DEDUCT: increment count, deduct `deductPoints ?? settings.warningAutoDeductAmount`, always, not only at the threshold. Write one `PointHistory` row with a stable reason. Do not set `PointHistory.reportId` (it is unique and may already belong to an award).
5. SUSPENSION: increment count, set `accountStatus`, `suspendedUntil`, delete sessions. No point deduction unless explicitly requested.
6. Wrap all reads/writes in `prisma.$transaction` with `isolationLevel: 'Serializable'` and retry on `P2034` (2 attempts). This prevents concurrent warnings from losing increments or double-deducting.
7. Write an `AuditLog` row (`OFFENSE_ISSUED`) with actor id/name/role, target, severity, points, hours, report id, school year.
8. Return the updated user projection so the client does not need a second fetch.

### 2.2 List offenses (new)

`GET /api/offenses?limit=100&cursor=<id>&userId=<id>&severity=DEDUCT&schoolYearId=<id|active|all>`

- Auth required.
- ADMIN: all offenses.
- STUDENT/TEACHER/MRF: only their own (`userId` forced to the session user).
- Bound default 100, max 500.
- Newest first, cursor pagination by `createdAt` + `id`.
- Response includes `userName`, `issuedByName`, `pointsDeducted`, `suspensionHours`, `reportId`, `createdAt`, `expiresAt`.
- Never returns passwords or unrelated user fields.

### 2.3 Void an offense (phase F5, post-defense)

`POST /api/offenses/:id/void` (admin only)

```jsonc
{ "reason": "Issued to the wrong student" }
```

- Mark `voidedAt`, `voidedByName`, `voidReason`.
- Decrement offense count only if the offense is the latest active one? Simpler and safer: do not decrement counts automatically; record the correction and let a future recount job reconcile. Or decrement and restore points in the same transaction with an audit trail. Pick one and test it. Recommendation: reverse the recorded effects atomically (restore points via a positive adjustment, decrement count if not below zero, clear suspension only if this offense created the active suspension).
- Never delete rows; history must remain auditable.

---

## 3. Schema changes (additive only)

`server/prisma/schema.prisma` - `Offense`:

```prisma
model Offense {
  id              String   @id @default(uuid())
  userId          String   @map("user_id")
  description     String
  severity        Severity @default(WARNING)
  pointsDeducted  Int      @default(0) @map("points_deducted")
  suspensionHours Int?     @map("suspension_hours")
  issuedById      String?  @map("issued_by_id")
  issuedByName    String?  @map("issued_by_name")
  reportId        String?  @map("report_id")
  expiresAt       DateTime? @map("expires_at")
  voidedAt        DateTime? @map("voided_at")
  voidedByName    String?  @map("voided_by_name")
  voidReason      String?  @map("void_reason")
  schoolYearId    String?  @map("school_year_id")
  schoolYear      SchoolYear? @relation(fields: [schoolYearId], references: [id], onDelete: SetNull)
  createdAt       DateTime @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
  @@index([schoolYearId])
  @@index([severity])
  @@index([createdAt])
  @@map("offenses")
}
```

Notes:

- Columns are nullable or defaulted, so the migration is safe and backward compatible.
- Do not add a relation to `Report` yet; store `reportId` as a plain indexed string to avoid migration ordering complexity. Add the relation after the defense.
- `issuedById` is a plain ID (no FK) so deleted admins do not break history.
- Reuse `Severity`; do not rename it.

System settings (only if phase F4 is approved):

```prisma
offenseAutoEscalate        Boolean @default(true)  @map("offense_auto_escalate")
offenseAllowManualOverride Boolean @default(true)  @map("offense_allow_manual_override")
offenseRequireReason       Boolean @default(true)  @map("offense_require_reason")
```

Reuse existing fields for the effects:

- Deduct points: `warningAutoDeductAmount` (default 10).
- Suspension hours: `suspensionDurationHours` (default 24).
- Auto-suspension threshold: `warningThreshold` (default 3).

Document the duplication with `dismissPointPenalty` and decide precedence before building F4. Recommendation: the offense policy owns the effect; the dismiss modal reads the same policy. Keep `dismissPointPenalty` as a fallback for one release.

---

## 4. Frontend design

### 4.1 Admin > Offenses & Warnings

Form changes:

1. Target user (existing).
2. Offense type/reason (existing textarea plus optional preset picker in F6).
3. Severity selector: three labeled radio cards (Warning / Deduct / Suspend).
   - Default: auto-suggested, marked with a "Suggested" badge.
   - Selecting another level marks "Manual override".
   - Each card shows its effect: "No points change", "-10 pts", "24h suspension".
4. Conditional inputs:
   - Deduct: points amount (default from settings, min 1, max available points shown).
   - Suspend: hours (default from settings, min 1, max 168).
5. Justification textarea (required by policy).
6. Effect summary line with `aria-live="polite"`:
   `"Jose Cruz - 2nd offense - 10 points deducted - final points 90"`.
7. Confirmation button label reflects the effect, not just "Submit".

List changes:

- Replace the local-only list with server history.
- Filters: user search, severity, date range, school year.
- Each row: user, description, level pill, effect (`-10 pts` / `24h`), source (manual or report dismissal), actor, date, status (active/expired/voided).
- Pagination or "Show more" with a bounded request.
- Empty state distinguishes "no offenses" from "still loading".

### 4.2 Dismiss Report modal

- Keep the auto suggestion, add the same selector and effect preview.
- Remove the separate `deductPoints` call in `useReportQueue.ts`.
- Send one atomic request with `severity` and optional `deductPoints`.
- Show the report title/location and the justification field; store `reportId` on the offense.
- After success, update both users and offense history from the server response.

### 4.3 Student view

- The student Overview already renders `offenses` for the current user (`OverviewTab.tsx:98,198-215`).
- Hydrate that list from `GET /api/offenses` scoped to the session user; keep the local cache only as a first-paint fallback.
- Show level, date, points deducted, and expiry. Do not show admin names if policy says otherwise.

### 4.4 Settings page (phase F4)

Add an "Offenses" section under Admin > Settings > Points & Rewards (next to Points System, Certificates, Challenges):

- Auto-escalation on/off.
- Suggestion sequence preview (1st, 2nd, 3rd+).
- Default deduction points.
- Default suspension hours.
- Allow manual override (on/off).
- Require justification (on/off).
- "Restore defaults" action.

Save through `apiService.updateSettings` and then `updateSettings` so the context updates immediately. Use the same pattern as `AdminCertificateTab.tsx:93-94`.

---

## 5. Backend refactor plan

### 5.1 Extract a pure policy module (shared logic, no DB)

`server/src/services/offense-policy.service.ts`

```ts
export type OffenseSeverity = 'WARNING' | 'DEDUCT' | 'SUSPENSION';

export function suggestSeverity(offenseCount: number, threshold = 3): OffenseSeverity {
  const level = Math.max(1, offenseCount + 1);
  if (level === 1) return 'WARNING';
  if (level === 2) return 'DEDUCT';
  return 'SUSPENSION';
}

export function resolveSeverity(
  requested: OffenseSeverity | undefined,
  offenseCount: number,
  threshold: number
): OffenseSeverity {
  return requested ?? suggestSeverity(offenseCount, threshold);
}
```

Frontend gets the same logic in `src/utils/offensePolicy.ts` and `reportQueueUtils.ts` re-exports it, so there is one mapping per side. Add unit tests for both.

### 5.2 Rewrite the warn handler

`server/src/routes/user.routes.ts` - `POST /:id/warn`

Steps:

1. Parse and validate input.
2. Load target user and settings inside the transaction.
3. Resolve severity.
4. Compute effects.
5. Apply updates atomically.
6. Create the offense row with the actual effects and actor.
7. Create the point history row for DEDUCT (if any).
8. Write the audit log.
9. Return the updated user and offense.
10. Retry once on transaction conflict (`P2034`).

Important fixes:

- Remove the `warningsCount >= warningThreshold` gate on deduction.
- Never allow a deduction to exceed the user's current points.
- Do not perform a separate client-side deduction.
- Suspension deletes sessions inside the same transaction.

### 5.3 New list service

`server/src/services/offense.service.ts`

- Build the `where` clause from role, user, severity, school year.
- `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]`.
- Select only the fields in the response contract.
- Join `user` for `name`; do not include `email`, `passwordHash`, or unrelated relations.
- Cursor: `createdAt < cursor.createdAt OR (createdAt = cursor.createdAt AND id < cursor.id)`.
- Return `{ items, nextCursor }`.

### 5.4 Audit log

- `OFFENSE_ISSUED` and `OFFENSE_VOIDED`.
- Details string includes target name, severity, points, hours, source (manual/report), report id.
- Actor from `AuthenticatedRequest` only; never trust a client-supplied actor.

---

## 6. Frontend data flow changes

### 6.1 `useMockData.tsx`

- Add `offensesLoadedRef` and a one-time fetch on authentication (and after role changes).
- Do not add offenses to the 20s poll; fetch once plus after mutations and on window focus if needed.
- Change-gate the server payload (same pattern as reports/challenges) to avoid re-render churn.
- Remove the assumption that `localStorage` is the source of truth:
  - Keep `sort_offenses` as a fast first paint cache.
  - Mark it with a schema/version key so stale local rows can be discarded after the server contract changes.
- `addOffense` signature:

```ts
addOffense: (
  userId: string,
  description: string,
  options?: {
    severity?: 'WARNING' | 'DEDUCT' | 'SUSPENSION';
    deductPoints?: number;
    suspensionHours?: number;
    reportId?: string;
    justification?: string;
  }
) => Promise<OffenseResult>
```

- Optimistic append only after the server responds (or immediately with rollback on failure). Prefer server-first: the current code already never falls back to local-only writes; keep that.
- Map server `createdAt` to the UI's `timestamp` field and include `pointsDeducted`, `suspensionHours`, `issuedByName`, `voidedAt`.

### 6.2 Remove duplicate deduction

- `useReportQueue.confirmRejectReport`: pass severity and deduction to `addOffense`; delete the `deductPoints` call.
- `AdminWarningsTab`: pass the chosen severity and values; remove "auto only".
- `DismissReportModal`: add the selector and emit `{ severity, deductPoints }` to the parent; keep the parent as the single submitter.

### 6.3 Types

Update `src/types/index.ts` `Offense`:

```ts
export interface Offense {
  id: string;
  userId: string;
  userName: string;
  description: string;
  severity: 'WARNING' | 'DEDUCT' | 'SUSPENSION';
  timestamp: string;          // mapped from createdAt
  createdAt?: string;
  pointsDeducted?: number;
  suspensionHours?: number;
  issuedByName?: string | null;
  reportId?: string | null;
  expiresAt?: string;
  voidedAt?: string | null;
}
```

---

## 7. Phases

### Phase F0 - Decision and safety (30 minutes)

- Decide scope: A only, A+B, or A+B+C.
- Confirm the defense-safe slice (below).
- Create branch `feat/offense-admin-control` after the performance work is frozen.
- Tag `pre-offense-control` before code changes.
- Back up the database (`pg_dump`) before the first additive migration.

**Gate F0:** scope approved, branch/tag created, DB backup exists.

---

### Phase F1 - Server contract and atomic fix (first, no UI change)

Files:

- `server/src/routes/user.routes.ts`
- new `server/src/services/offense-policy.service.ts`
- new `server/src/services/offense.service.ts` (list can come in F3)
- tests under `server/src/services/__tests__/`

Work:

1. Implement the policy module.
2. Rewrite the warn handler atomically.
3. Accept `deductPoints`, `suspensionHours`, `reportId`, `justification`.
4. Remove the threshold-gated deduction.
5. Add audit log write.
6. Keep the response backward compatible (existing fields remain).
7. Existing clients that omit severity still work (server computes the default).

**Gate F1:**

- `npm --prefix server run build`
- `npm --prefix server run test:services`
- New service tests:
  - WARNING increments count, no points write.
  - DEDUCT deducts exactly once, clamps at zero, writes one point history row.
  - SUSPENSION sets status/expiry, deletes sessions.
  - Manual override wins over suggestion.
  - Invalid input returns 400.
  - Concurrent requests produce consistent counts (transaction/retry).
- Manual API probe with a test account; capture before/after points, warnings, sessions.
- Log scan: no `P2028`, no `P2034` after retry, audit row present.

**Rollback F1:** revert the server commits; no schema change yet.

---

### Phase F2 - Admin manual selector and single submit (defense-safe slice)

Files:

- `src/pages/admin/components/warnings/AdminWarningsTab.tsx`
- `src/pages/admin/components/reports/DismissReportModal.tsx`
- `src/pages/admin/components/reports/useReportQueue.ts`
- `src/hooks/useMockData.tsx`
- `src/services/api.ts`
- `src/types/index.ts`

Work:

1. Add the severity selector with suggested/manual states and effect preview.
2. Add conditional deduction/suspension inputs.
3. Pass the chosen values in one request.
4. Remove the separate deduction call.
5. Update the local user and offense list from the server response.
6. Keep the current layout and design tokens; mobile-stack the selector cards.

**Gate F2:**

- Gate A (lint/build).
- Targeted Playwright:
  - Issue WARNING, DEDUCT, SUSPENSION as admin; verify points/status/history.
  - Override the suggestion; verify the effect preview matches the result.
  - Dismiss a report; verify exactly one deduction.
- No console errors; no double request for deduction.
- Screenshots at 390 px and 1440 px.

**Rollback F2:** the manual selector is removed and the server always applies the saved ladder; revert the ladder/UI commits if the policy flow itself must be rolled back.

---

### Phase F3 - Server-backed offense history

Files:

- `server/src/routes/offense.routes.ts` (new, mounted at `/api/offenses`)
- `server/src/index.ts` (mount route)
- new `server/src/services/offense.service.ts`
- `src/hooks/useMockData.tsx`
- `src/pages/admin/components/warnings/AdminWarningsTab.tsx`
- `src/pages/student/components/OverviewTab.tsx` (server mapping only)
- `src/services/api.ts`

Work:

1. Add `GET /api/offenses` with role scoping and bounds.
2. Add `getOffenses` to `apiService`.
3. Hydrate offenses on auth and after mutations.
4. Show the server history with filters and pagination.
5. Version the local cache; discard incompatible cached rows once.

**Schema note:** if phase F1 shipped without the `pointsDeducted` column, add the additive migration now; otherwise use the fields already added. Prefer adding the columns in F1 so history can show real effects immediately.

**Gate F3:**

- API tests: default limit, max 500, role scoping (student sees only own), school-year filter, newest-first.
- Playwright: issue an offense in one browser context; open a second context; both see it after reload.
- Payload budget: list response < 200 KB for 100 rows on seed data.
- `api-payload-guard.spec.ts` extended for the new endpoint.

**Rollback F3:** remove the route/mount and UI hydration; local cache remains functional.

---

### Phase F4 - Policy ladder editor - SHIPPED (file-backed for the defense)

Implemented: `Admin Settings -> Points & Rewards -> Offenses` edits an ordered ladder. Each tier chooses Log only / Deduct points / Suspend account, with custom points/hours; tiers can be added/removed; the last tier repeats. The server loads the ladder from `server/data/offense-policy.json` (atomic writes, mtime cache) and applies it automatically. The database migration to `system_settings` remains post-defense.

Original design notes:

- new `src/pages/admin/components/settings/AdminOffensePolicyTab.tsx`
- `src/pages/admin/components/settings/PointsRewardsPage.tsx` (new section)
- `src/pages/admin/components/settings/SettingsSectionTabs.tsx` (section list)
- `server/src/routes/settings.routes.ts` (accept the new booleans if added)
- `server/prisma/schema.prisma` (only if the booleans are added)

Work:

1. Add the section with auto-escalation, default points, default hours, override toggle, justification toggle.
2. Save through `apiService.updateSettings` then `updateSettings`.
3. The server reads the same settings when applying an offense.
4. The UI suggestion sequence preview updates live.

**Gate F4:**

- Settings PATCH persists and survives reload/another device.
- Server uses the configured points/hours.
- Playwright: change the deduction to 15, issue a DEDUCT, verify -15.
- Reset-to-defaults test.

**Rollback F4:** hide the section; existing fields keep their DB values.

---

### Phase F5 - Correction workflow (post-defense)

- Add `POST /api/offenses/:id/void`.
- Add a "Void" action with a required reason and confirmation.
- Reverse effects atomically; keep the row and audit log.
- Never allow in-place edits of severity/points on issued records.

**Gate F5:** points and counts return to the pre-offense values; audit trail shows both entries; voided rows are visually distinct.

**Rollback F5:** disable the endpoint/UI; no data deletion.

---

### Phase F6 - Offense catalog (optional)

- A list of standard reasons with default severity/points (for example: "Mixed waste", "Improper segregation", "False report", "Vandalism").
- Store as a settings JSON array or a small `offense_types` table.
- Admin selects a preset and can still edit the description.
- This is a UX convenience, not required for correctness.

---

## 8. Gate matrix

| Gate | Command / check | Green means |
|---|---|---|
| A | `npm run lint`, `npm run build`, `npm --prefix server run build` | 0 errors |
| B | `npm run test:unit`, `npm --prefix server run test:services` | 100% pass |
| C | `npm run test:auth`, `test:atlas`, `test:atlas:audit` | Existing API contracts intact |
| D | Targeted Playwright specs for offenses | All flows green, 0 console errors |
| E | Full `npm run test:ui` | No new failures |
| F | DB integrity probes (points, warnings, sessions, audit rows) | Before/after values match the expected effects |
| G | `node scripts/perf/log-scan.mjs --strict` | No transaction/pool errors |
| H | Cross-device Playwright (two contexts) | History consistent |
| I | `npm run verify` | Full pipeline green |
| J | Rollback rehearsal | Revert commit -> rebuild -> existing behavior restored |

### Regression corpus to extend

- `tests/ui/regression.spec.ts`
- new `tests/ui/offenses-admin.spec.ts`
- new `tests/ui/offenses-history.spec.ts`
- `tests/ui/api-payload-guard.spec.ts`
- server `__tests__/offense-policy.test.ts`, `offense-warn.test.ts`

### Test data safety

- Use a dedicated seeded test student, never a real account.
- Never suspend an admin or a shared demo account.
- Clean up test offenses and restore points after the test if the suite runs on a shared DB.
- Prefer a dedicated test DB or a transaction-wrapped integration test for mutation checks.

---

## 9. Log bug-catch loop

For every change:

1. Reproduce the current behavior (for example, show the Warnings tab deducting 0).
2. Capture the API request/response and the server log window.
3. Apply one atomic change.
4. Re-run the targeted spec and the DB integrity probe.
5. Attach evidence to the phase log.
6. If red, revert that commit; do not fix forward during the freeze.

Evidence to collect:

- `$env:TEMP\sort-logs\server-out.log` / `server-err.log`
- Audit log rows for each offense
- `PointHistory` rows for deductions
- Playwright traces and screenshots
- Before/after user JSON (`warningsCount`, `points`, `accountStatus`, `suspendedUntil`)

---

## 10. Rollback runbook

### 10.1 Revert one phase

```powershell
git log --oneline -10
git revert <phase-commit>
npm --prefix server run build
npm run build
# restart the API and the production instance if it is running
```

### 10.2 Emergency UI revert

- Hide the new selector and fall back to the auto suggestion.
- The server accepts requests without a severity, so old behavior resumes immediately.
- No database rollback needed.

### 10.3 Migration rollback

- All offense columns are additive and nullable/defaulted; the old code can ignore them.
- Do not drop columns during the defense week.
- If a migration must be undone in development, restore the `pg_dump` backup taken in F0.

### 10.4 Full revert

```powershell
git reset --hard pre-offense-control
npm --prefix server run build
npm run build
```

---

## 11. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Deduction behavior changes | Points differ from previous behavior | Explicit tests for 1st/2nd/3rd; before/after point probe; announce the fix |
| Double deduction | Users lose points twice | Remove the separate `deductPoints` call; single transaction; test dismiss flow |
| Concurrent warnings | Lost count, wrong escalation | Serializable transaction + retry; concurrency test |
| Suspension locks out a real user | High | Confirmation modal with target name; admin-only; test account only; easy early lift by clearing `suspensionUntil` |
| History duplication | Local + server rows | Version the cache; dedupe by offense id; server is authoritative |
| Migration failure | Deploy blocked | Additive columns, DB backup, `prisma migrate diff` check |
| Role data leak | Privacy | Explicit `where` scoping and bounded `select`; API tests |
| Policy settings confusion | Unexpected points/hours | One policy owner (`warningAutoDeductAmount`/`suspensionDurationHours`), UI preview, settings tests |
| Defense regression | High | Separate branch, gates, freeze, post-defense default schedule |

---

## 12. Timeline recommendation

### Recommended (safe)

| When | Work |
|---|---|
| Tue-Wed | Performance fix O1/O2 (existing plan) |
| Wed afternoon | Freeze performance changes; run full gates |
| Thursday | Defense; no offense changes |
| Friday onward | F1 -> F2 -> F3 -> F4 -> F5, one phase per session with gates |

### If the offense selector must be demoed Thursday

Only ship the **defense-safe slice** after the performance fix is fully green:

- F1 (server atomic fix + optional params)
- F2 (selector + single submit)
- Skip F3/F4/F5 (history/policy/corrections)

This slice is low-risk because it is backward compatible and does not require the list endpoint or new settings UI. It still needs one additive migration for `points_deducted` only if the demo needs to show recorded points; otherwise defer the column and show the response value for the current session. Recommendation: include the column; it is one nullable/defaulted field.

If any gate is red on Wednesday, cancel the offense demo and keep the performance fix only.

---

## 13. Open decisions for the owner

1. Scope: A (manual level at issue), A+B (policy settings), or A+B+C (void/correct)?
2. Is this needed for Thursday's demo, or post-defense?
3. Should teachers be able to view offenses for their students, or admin-only?
4. Should suspension be manually selectable for any user, or restricted to repeat offenders?
5. Should the default deduction stay at 10 points and suspension at 24 hours?
6. Should admin identity be visible to students in their offense list?

Recommended answers: A+B for now, post-defense; admin-only full history; suspension selectable by admin with confirmation; keep 10 points / 24 hours; do not show admin names to students.

---

## 14. Definition of Done

- [ ] Admin sees a suggested offense level but can choose Warning, Deduct, or Suspend.
- [ ] Every level applies exactly one consistent effect, atomically, recorded once.
- [ ] The 2nd-offense deduction actually deducts the configured points.
- [ ] Dismissing a report creates one offense and one deduction, not two calls.
- [ ] Offense history is server-backed, bounded, role-scoped, and visible across devices.
- [ ] Seeded and previously issued offenses are visible after reload.
- [ ] Policy values (points/hours/threshold) are configurable and enforced by the server.
- [ ] Audit log records actor, target, effect, report link, and school year.
- [ ] All gates A-J green, with logs and Playwright evidence attached.
- [ ] Rollback rehearsed; development DB backup taken before the migration.
