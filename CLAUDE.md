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
- Challenge window comes from `CHALLENGE_START_DATE` + `CHALLENGE_DURATION_DAYS`
  in `constants.ts`.
- **The 1km rule**: a day counts as "completed" if the sum of distances for
  activities of type Run/Walk/Hike (`ALLOWED_TYPES`) on that *local calendar day*
  is `>= MIN_DISTANCE_METERS` (1000m).
- **Timezone handling**: never bucket a day by converting Strava's
  `start_date_local` through a UTC-aware `Date`. The app deliberately takes the
  raw `YYYY-MM-DD` substring (`utils/dateUtils.ts:getLocalDateString`) so a late
  night run doesn't get shifted to the wrong day. This is intentional and
  documented in `README.md` — preserve it in any rewrite.
- **Streak**: consecutive completed days counting backwards from today; if today
  isn't done yet, count backwards starting from yesterday instead of zeroing out.
- **Sync cooldown**: 15 minutes per user (`SYNC_COOLDOWN_MS`), enforced both
  client-side (optimistic, cached in localStorage) and server-side (authoritative,
  `sync_meta` table).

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
- `services/stats.ts` — shared streak/completion/total calculator (`computeStats`),
  single source of truth for both the activity and DB read paths.
- `services/processor.ts` — activity → `DailyRecord` bucketing + 1km rule, then
  delegates stats to `stats.ts`. Now server-side (called from `/api/sync`).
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

## Working agreement for the revamp
Going through this incrementally, area by area (UI first, then sync/data logic,
then architecture/security), rather than a big-bang rewrite. Confirm scope
before large structural changes (e.g. moving stat computation server-side,
rewriting the OAuth flow) since those touch the DB schema and deployed
environments (dev/qa/prod each have their own `.env` and their own Strava app
redirect URI).
