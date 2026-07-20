# Stride100 — Project Guide for AI Assistants

## What this is
A 100-day running/walking challenge tracker. Users connect Strava; the app checks
whether they hit a minimum distance each day, computes streaks/consistency, and
shows a community leaderboard. There's also a small password-gated admin area for
manually correcting leaderboard data via Excel import/export.

## Status (as of 2026-07-18)
Built a few months ago, partly from an AI Studio/Gemini scaffold (see "Scaffold
leftovers" below). The whole app — UI, data flow, architecture — is being
**revamped incrementally**, one area at a time. Nothing in
the current code is sacred except the domain rules below; flag conflicts with
those rules rather than assuming the existing implementation is correct.

**UI revamp — done (2026-07-18):** full visual rebuild in an "Athletic & Bold"
direction with Strava-orange accent. See "Design system & theming" below. Data
flow, APIs, and domain logic were left untouched — this pass was presentation +
three new features (personal progress hero, top-3 podium + community-goal banner,
shareable stat card).

**Sync/data-logic + architecture/security revamp — done (2026-07-19):** sync is
now **server-owned and authenticated**. `POST /api/sync` is gated by an athlete
session cookie, and the server fetches from Strava + computes stats itself
instead of trusting client-submitted numbers. Strava tokens moved out of the
browser into an encrypted server table with a working refresh flow. Streak/day
math consolidated into one shared module. Security cleanup (CORS allowlist,
admin login rate limit, fail-fast env validation, db untracked from git, dead
OAuth callback removed) landed in the same pass. Details throughout below.

**Sick-pass challenge rules — done (2026-07-19):** the challenge gained new
rules — 3 sick passes over 100 days, a 06:00-IST daily logging deadline, and no
backlogs. Days now **settle** to `completed | sick | missed` and frozen history
is authoritative (leaderboard is no longer a pure Strava mirror). Challenge
start + enforcement dates are **admin-editable** at runtime. Full detail in
"Sick-pass settlement" below. See "Remaining / TODO" for go-live steps.

**Branding pass — in progress (2026-07-18):** the logo is now a single component,
`components/Logo.tsx` (`<LogoMark>` icon + `<Logo>` lockup), used everywhere (nav,
footer, share card) with a matching inline-SVG favicon in `index.html`. Current
mark: **Route** (a path climbing to a goal dot). The **wordmark is mid-rename**
from "Stride100" to a "Stride + …" name (not finalized) — don't hardcode
"Stride100" in new copy; when the name lands it must change in `Logo.tsx`, the
`index.html` `<title>`/meta, and the About/Support/ShareCard copy.

## Design system & theming
- **Tokens** (`index.css`): raw CSS vars in `:root` / `.dark` (surfaces, ink,
  brand orange scale, status, heatmap ramp), mapped into Tailwind's color
  namespace via `@theme inline` so utilities like `bg-card`, `text-ink`,
  `border-hairline`, `bg-brand-500`, `text-good` **flip automatically** with the
  theme. Prefer these semantic utilities over hard-coded `slate-*`/`zinc-*` +
  `dark:` pairs.
- **Dark is the default.** Theme is class-based (`.dark` on `<html>`), persisted
  in `localStorage` under `stride100-theme`. `contexts/ThemeContext.tsx` owns the
  state (`useTheme()` → `{ theme, isDark, toggleTheme, setTheme }`); an inline
  no-flash script in `index.html` sets the class + bg color before first paint.
- **Data-viz colors were validated** with the dataviz skill's script — the
  activity heatmap uses a green sequential ramp (mode-aware: brighter = more km on
  dark, darker = more km on light) and completed/missed use status green/neutral.
  If you touch chart or heatmap colors, re-run that validator; don't eyeball.
- Recharts needs explicit hex, not CSS vars — `UserDetailPage` reads `isDark`
  from `useTheme()` to pick chart fills. The `ShareCard` interior is intentionally
  hard-coded dark (not tokens) so the exported PNG looks the same in both themes.
- **Logo** lives only in `components/Logo.tsx` — swap the SVG paths there to
  restyle the mark everywhere. The favicon in `index.html` is a hand-mirrored
  inline SVG data-URI of the same mark; keep the two in sync when the mark changes.
- **Animation**: Motion runs in *lean mode* — `index.tsx` wraps the app in
  `<MotionConfig reducedMotion="user">` + `<LazyMotion features={domAnimation}
  strict>`. Because of `strict`, components must use `m.*` (not `motion.*`) and
  only `domAnimation` features (animations + hover/tap/focus gestures; **no**
  `layout`/drag — those need `domMax`). This keeps Motion ~28KB gzip vs ~42KB.
  Reach for Motion only where CSS can't (spring/stateful, e.g. `Podium`); simple
  fade/slide/hover still uses the CSS keyframes + `animate-*` utilities in
  `index.css`.

## Tech stack
- **Frontend**: React 19 + react-router-dom 7 (`HashRouter`) + Recharts 3 +
  **Motion** (`motion/react`) for animation. Styled with **Tailwind v4**
  (installed via `@tailwindcss/vite`); design tokens and dark/light theming live
  in `index.css`. `html-to-image` powers share-card PNG export.
- **Backend**: a single Express 5 server (`server.ts`) that also hosts Vite in
  middleware mode in dev and serves the built SPA in prod. Dev entry is
  `tsx server.ts`, not `vite dev`.
- **DB**: better-sqlite3 (WAL mode), file at `db/stride100.db`.
- **Auth**: Strava OAuth for athletes; separate password + JWT cookie auth for
  `/admin`.
- **Deploy**: Docker via GitHub Actions → Tailscale → SSH to a QA server on push
  to `development` (`.github/workflows/qa-deploy.yml`).

## Domain rules (don't silently change these)
- Challenge window: `CHALLENGE_DURATION_DAYS` (100) from `constants.ts`; the
  **start + enforcement dates are admin-editable** at runtime (`app_config` table
  via `services/config.ts`, edited in `/admin`). Constants are only fallbacks.
- **The 1km rule**: a day counts as "completed" if the sum of distances for
  activities of type Run/Walk/Hike (`ALLOWED_TYPES`) on that day is
  `>= MIN_DISTANCE_METERS` (1000m).
- **IST anchor (changed 2026-07-19)**: the challenge runs on one fixed clock,
  IST (UTC+5:30, `CHALLENGE_TZ_OFFSET_MIN`). A run's day = the IST date of its
  UTC `start_date` (`getIstDateString`) — so a run abroad is judged on the same
  clock as everyone. This *supersedes* the old raw-`start_date_local`-substring
  rule (still in `getLocalDateString`, now unused by sync). For in-India runs the
  two are identical; the README's timezone note predates this and is stale.
- **Sick-pass rules (added 2026-07-19)** — see "Sick-pass settlement" below.
  Each day settles to `completed | sick | missed` at its 06:00-IST deadline;
  `MAX_SICK_PASSES` (3) auto-cover misses before a day counts as `missed`.
- **Streak**: consecutive `completed` **or** `sick` days backwards from today;
  `missed` breaks it; today still `open` (or ≥1km already logged) = grace.
  **Pre-enforcement the streak is frozen at 0** (changed 2026-07-20): days before
  `enforcementStartDate` are display-only — they neither build nor break a
  streak and never spend a sick pass. `computeStats` takes an
  `enforcementStartDate` and gates the streak/sick walk to the live zone; the
  streak starts fresh on the enforcement date. Completed/missed counts + distance
  still show for backfill days.
- **Editable dates are now wired end-to-end** (changed 2026-07-20): the
  admin-editable `challengeStartDate` drives the Strava fetch window, settlement
  range, Excel import/export, and all UI day-numbers/calendars — not just
  settlement. `constants.ts` `CHALLENGE_START_DATE`/`ENFORCEMENT_START_DATE` are
  now only fallback defaults. Server threads `enforcementStartDate` into
  `getLeaderboardData`/`getUserStats`; the frontend reads `/api/config`.
- **Sync cooldown**: 15 minutes per user (`SYNC_COOLDOWN_MS`), enforced both
  client-side (optimistic, cached in localStorage) and server-side (authoritative,
  `sync_meta` table).

## Sick-pass settlement (added 2026-07-19)
The leaderboard is no longer a pure function of Strava — days **settle** to a
frozen status and stateful history becomes authoritative.
- **Two zones** split by the admin `enforcementStartDate`. *Backfill* (before):
  the onboarding/import window — status is re-derived from Strava truth (≥1km →
  completed, else missed) on **every** sync and **never frozen** (`settled=0`),
  no auto-sick. Admin reconciles pre-launch sick passes by hand. *Live*
  (on/after): at each day's 06:00-IST cutoff, ≥1km logged in time → completed;
  else a pass → sick (budget permitting); else missed.
- **Backfill no longer freezes (fixed 2026-07-20).** It used to set
  `settled=true`, which — combined with settlement running on every
  `/api/leaderboard` load, even before any activity was fetched — froze days to
  `missed/0km`, and the "no-backlog" write-guard then rejected the real run
  forever (the "run in Strava but missing in app" bug). Backfill days now stay
  writable and re-settle each sync. Only the **live** zone freezes.
- **Two mechanics** (`services/settlement.ts` pure + `services/settlementStore.ts`
  DB): (1) a sync only writes distances to days that are still writable
  (backfill — always — or live pre-cutoff); frozen (live, post-cutoff) days
  reject late data, enforcing "no backlog"; (2) settlement freezes each **live**
  day at its cutoff, chronologically, spending the 3-pass budget in date order.
  Runs lazily — on every sync (that user) and on `/api/leaderboard` (all users,
  via `settleAllUsers`). No cron.
- **Per-day columns** on `daily_records`: `status`, `settled`, `admin_override`.
- **Admin override** (`POST /api/admin/day-override`): force a day's status +
  lock it from settlement; `status:"clear"` unlocks. Can exceed the 3-cap by
  design (the exception mechanism).
- **Gotcha**: a user who first syncs *days after* enforcement starts auto-sicks
  the gap (they didn't log in time). Set `enforcementStartDate` to when everyone
  is actually onboarded, and/or fix genuine cases with admin override.

## Sync architecture (rewritten 2026-07-19 — server-owned)
The server now owns the whole sync. The browser never touches Strava tokens or
computes leaderboard numbers.
1. **Login** (`POST /api/auth/exchange`): server exchanges the OAuth `code`,
   stores the access+refresh tokens **encrypted** (`strava_tokens` table, AES-
   256-GCM via `services/crypto.ts` / `services/stravaTokens.ts`), sets an
   httpOnly athlete session cookie (`services/session.ts`), and returns only the
   public athlete profile to the client. The client keeps that profile in
   `localStorage` for UI; **no tokens client-side**.
2. **Sync** (`POST /api/sync`, `requireAthlete`): athlete id comes from the
   session cookie (never the body). Server gets a valid access token
   (`getValidAccessToken` refreshes on expiry), fetches activities + profile
   server-side (`services/stravaServer.ts`, paginated), computes `UserStats`
   (`services/processor.ts` → shared `services/stats.ts`), and upserts. A dead
   Strava connection clears the session and returns 401 `{reconnect:true}`.
3. **Cooldown**: still 15 min, server-authoritative via `sync_meta`, keyed off
   the session athlete id.

`GET /api/session` (who am I) and `POST /api/auth/logout` (clear cookie + delete
stored tokens) round it out. Tokens require `TOKEN_ENCRYPTION_KEY` (64 hex
chars) per env — see `.env.example`.

**Still fragile (deferred):** the Strava `redirect_uri` is `/api/auth/callback`,
which matches no explicit route — it works because unmatched GETs fall through
to the SPA shell and `App.tsx` sniffs `?code=` off the URL. Giving it a real
route means reconfiguring the redirect URI in each env's Strava app, so it was
left alone; the dead second callback impl (`pages/AuthCallback.tsx`) was removed.

## Known issues / technical debt (found in review, 2026-07-17)

### Critical — integrity & security (all resolved 2026-07-19)
- ✅ `POST /api/sync` unauthenticated + trusting client stats — **fixed**: now
  `requireAthlete` + server-derived stats (see "Sync architecture" above).
- ✅ Strava tokens in `localStorage`, no refresh flow — **fixed**: tokens are
  server-side + encrypted, `getValidAccessToken` refreshes on expiry.
- ✅ `db/stride100.db*` committed to git — **fixed**: `git rm --cached` +
  `.gitignore`. NOTE: still in git **history** — a history scrub is a separate,
  unfinished task if the committed data is sensitive.
- ✅ CORS `origin: true` — **fixed**: allowlist from `ALLOWED_ORIGINS` (dev
  falls back to localhost).
- ✅ No rate limiting on `/api/admin/login` — **fixed**: in-memory per-IP limiter
  (5 fails / 15 min). Behind a reverse proxy, set `trust proxy` so `req.ip` is
  the real client, not the proxy.
- ✅ Env vars failing obscurely at request time — **fixed**: `validateEnv()`
  fails fast at startup (also checks `TOKEN_ENCRYPTION_KEY` length).

### Scaffold leftovers
- ✅ **Resolved in the UI revamp:** the dead `importmap` + nonexistent
  `/index.css` link in `index.html`, the unused `GEMINI_API_KEY` define in
  `vite.config.ts`, and the `cdn.tailwindcss.com` runtime script are all gone —
  Tailwind is now an installed v4 build (see Design system). Also fixed an
  infinite reload loop in `AdminPage`'s auth check (it called
  `window.location.reload()` on every successful `/api/admin/me`).
- ✅ **Resolved 2026-07-19:** the dead `pages/AuthCallback.tsx` (routed at
  `/auth/callback`) is removed; `pages/AuthCallbackPage.tsx` (reached via
  `App.tsx` sniffing `?code=`) is the single impl. The `redirect_uri` still
  points at `/api/auth/callback` with no explicit route (works via SPA
  fall-through) — giving it a real route needs Strava app reconfiguration per
  env, so it stays as-is for now (see "Sync architecture").

### Code quality
- ✅ **Resolved 2026-07-19:** duplicate streak/completion logic consolidated into
  `services/stats.ts` (`computeStats`); both `processor.ts` and `rowsToUserStats`
  now delegate to it. NOTE: this also *fixed a latent drift* — the old
  `rowsToUserStats` had no "today grace" and would zero a user's current streak
  on the leaderboard if their last stored day was incomplete.
- ✅ **Resolved 2026-07-19:** `.env.example` now documents all required vars
  (incl. `TOKEN_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`).
- Scattered `any` typing (`Layout.tsx` user state, several `catch (error: any)`,
  `dataManager.ts` row mapping) in an otherwise-typed codebase.
- Inconsistent imports: `pages/AdminPage.tsx` uses the `@/` alias; everything
  else uses relative `../` imports.
- No tests, no ESLint/Prettier config.
- `tsconfig.json` is loose (`noImplicitAny` off, `strict` unset). `@types/react`
  + `@types/react-dom` were missing entirely until 2026-07-18 (now installed) —
  and because `noImplicitAny` is off *and* the Vite/esbuild build skips
  type-checking, CLI `tsc --noEmit` stayed green while the VS Code TS server
  flagged "no declaration file for 'react'". Enabling `strict`/`noImplicitAny` is
  worth a dedicated pass; it will surface findings in the server/logic code too.

## What's already solid — keep these patterns
- Timezone-safe day bucketing (see Domain rules) — deliberate and correct.
- better-sqlite3 with WAL + prepared statements + explicit `db.transaction(...)`
  for multi-row upserts — keep writes transactional here.
- Admin auth pattern (bcrypt + httpOnly/sameSite=strict JWT + `requireAdmin`
  middleware); rate limiting added 2026-07-19. The athlete session
  (`services/session.ts`) mirrors this same pattern.
- Excel admin-upload merge logic preserves existing avatar URLs instead of
  blindly overwriting — worth preserving.
- Single Express process serving Vite in dev / static build in prod keeps
  deployment (one Docker container, see `qa-deploy.yml`) simple — no reason to
  split this during the revamp.

## File map
- `App.tsx` — router root; also intercepts `?code=` globally for the OAuth callback.
- `server.ts` — all Express routes + Vite middleware wiring.
- `services/dataManager.ts` — SQLite access layer (schema, upserts, `strava_tokens`
  row CRUD, `rowsToUserStats`, Excel import/export).
- `services/stats.ts` — shared streak/completion calculator (`computeStats`),
  status-based (sick keeps streak); single source of truth for the read path.
  Takes an optional `enforcementStartDate` that gates the streak/sick walk to the
  live zone (pre-enforcement days are display-only, streak frozen at 0).
- `services/processor.ts` — `bucketByIstDay` (activities → per-IST-day distance).
- `services/settlement.ts` — **pure** settlement engine (`settleDays`): decides
  each day's frozen status + spends the sick-pass budget.
- `services/settlementStore.ts` — DB orchestration: `writeDayDistances` (writable
  days only), `settleUser`, `settleAllUsers`.
- `services/config.ts` — admin-editable challenge dates (`app_config` table),
  with `constants.ts` as fallback.
- `services/stravaServer.ts` — **server-side** Strava fetch (activities paginated
  + athlete profile).
- `services/stravaTokens.ts` — encrypted token vault + `getValidAccessToken`
  (refresh flow). `services/crypto.ts` — AES-256-GCM helpers.
- `services/session.ts` — athlete session cookie + `requireAthlete` middleware.
- `services/stravaAuth.ts` — **client** OAuth redirect + exchange call; stores only
  the public profile in localStorage (no tokens).
- `utils/dateUtils.ts` — timezone-safe date helpers (see Domain rules).
- `utils/admin.ts` — client-side admin whitelist, **UI-only**; real enforcement
  is the server-side JWT check in `server.ts`.
- `constants.ts` — challenge dates, distance threshold, allowed types, cooldown, Strava client ID.
- `index.css` — Tailwind v4 entry + all design tokens, dark variant, animations.
- `contexts/ThemeContext.tsx` — theme state/persistence; `components/ThemeToggle.tsx` — the switch.
- `pages/` — route screens. `components/` — shared UI: `Layout`, `Logo`,
  `StatCard`, `AnimatedCounter`, `ActivityCalendar` (heatmap grid + hover-readout
  side panel), `DailyDistanceChart` (a **weekly**-distance bar chart despite the
  filename), `Skeleton`, plus the revamp features `PersonalHero`,
  `Podium` (Motion-animated pedestal), `CommunityGoal`, `ShareCard`.
- `scripts/migrate.ts` — one-time JSON → SQLite migration; safe to delete once confirmed migrated.

## Remaining / TODO (as of 2026-07-19)

### Go-live actions (operator, not code)
- In `/admin` set **Challenge start = 2026-07-15** and **Enforcement start** =
  the announced go-live day. Both stored in `app_config`.
- Each user reconnects Strava + syncs once (genesis import backfills history;
  also required because the token revamp invalidated old localStorage sessions).
- Reconcile pre-launch sick passes (sub-1km / missing backfill days that were
  WhatsApp sick claims) via **Day override**.
- Set `TOKEN_ENCRYPTION_KEY` (64 hex) and `ALLOWED_ORIGINS` in each env's
  `.env` — the server fails fast without the key.

### Editable-dates + backfill pass — done (2026-07-20)
- **Start date wired end-to-end.** Admin `challengeStartDate` now drives the
  Strava fetch window, Excel import/export, and all UI day-numbers/calendars
  (previously pinned to the `constants.ts` value). See Domain rules.
- **Pre-enforcement = display-only.** Streak frozen at 0 and sick passes
  untouched before `enforcementStartDate`; rules begin on that date. See Domain
  rules / `computeStats`.
- **Backfill no-freeze bug fixed** (the "run in Strava, missing in app" report):
  backfill days no longer settle to `settled=true`. See "Sick-pass settlement".
- **DB wiped fresh** for the new challenge (kept `app_config` dates: start
  `2026-07-15`, enforcement `2026-07-28`). Cleared users/daily_records/
  sync_meta/strava_tokens → every athlete must reconnect Strava + sync again.

### Follow-up code/UI work (not yet done)
- **Surface sick passes in the UI.** `UserStats` now carries `sickDays` /
  `sickPassesRemaining` and each `DailyRecord` a `status`, but the components
  don't show them yet: the `ActivityCalendar` heatmap still colors only
  completed/missed (needs a distinct `sick` color), and `PersonalHero` /
  leaderboard don't display passes remaining. Data is ready; visuals aren't.
- **Wordmark rename** (branding pass, still open): "Stride100" is hardcoded in
  `components/ShareCard.tsx`, `index.html` `<title>`/meta, and About/Support.
  The new `#HDOR` caption tag is live in ShareCard regardless of the wordmark.
- **README** timezone note is stale (now IST-anchored, not raw substring).

### Deferred / known debt
- **Git history** still contains the old committed `db/stride100.db*` — scrub
  separately if that data is sensitive.
- **Reverse proxy**: set `app.set('trust proxy', 1)` so the admin-login rate
  limiter sees the real client IP, not the proxy.
- **`redirect_uri` `/api/auth/callback`** has no explicit route (works via SPA
  fall-through); a real route needs Strava app reconfig per env.
- **Admin Excel vs settlement**: Excel upload sets distances but not `status`,
  and won't recompute a `settled` day — use Day override for status changes.
- Code quality: scattered `any`, `@/` vs relative imports, no tests/ESLint,
  loose `tsconfig` (`strict` off — a dedicated pass would surface real findings).

## Working agreement for the revamp
Going through this incrementally, area by area (UI first, then sync/data logic,
then architecture/security), rather than a big-bang rewrite. Confirm scope
before large structural changes (e.g. moving stat computation server-side,
rewriting the OAuth flow) since those touch the DB schema and deployed
environments (dev/qa/prod each have their own `.env` and their own Strava app
redirect URI).
