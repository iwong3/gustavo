# Gustavo — Project Context

## What this is
Personal app suite (PWA) for me (Ivan) and my partner Jenny, plus friends/family on trips:
- **Expenses** (`/gustavo/trips`) — travel expense tracking + debt settling. Used by the trip group.
- **Health** (`/gustavo/health`) — exercise, diet, supplements, symptoms, weight. Just me.
- **Watch** (`/gustavo/watch`) — movie + TV watchlist, private per person. Anyone who can sign in.
- More features will be added over time — treat the repo as a suite, not a single-purpose app.

Stack: Next.js 15 (App Router) + React 19 + TypeScript, MUI v7, Zustand 5, Neon Postgres, Auth.js v5 (Google OAuth + allowlist), Vercel Blob, deployed on Vercel. Node 24, ESLint 9 flat config.

## Project policies (from Ivan, July 2026)
- **Security**: Google SSO + allowlist is the right level. Follow general best
  practices for a project of this scope — no unauthenticated API/DB access ever —
  but don't add heavy security infrastructure. The data is personal, not financial.
- **Costs**: $0/month is the goal (not strict). ALWAYS check with Ivan before
  anything that could accrue a cost (paid APIs, tier upgrades). Google Places API
  usage must stay within free credit.
- **Backups**: Neon's built-in restore (~1 day window), plus on-demand
  `pnpm db:backup:prod` (pg_dump → gitignored `backups/` on Ivan's PC;
  `pnpm db:pull-prod` also restores it into local dev). Still wanted: an
  automated/off-PC copy (e.g. Google Drive).
- **UX priorities, in order**: (1) fast/snappy/native-feeling — the app should
  never feel like a mobile website; (2) minimal friction for data entry (fewer
  taps, less typing, but stay intuitive); (3) consistent neo-brutalist theme.
- **Testing**: thin unit-test layer on real logic only (debt calculation,
  permissions, split detection, OCC) — Vitest set up July 2026 (`pnpm test`);
  don't test forms/pages.
- **Observability**: no monitoring needed (app is light, deploys are verified).
  Wanted eventually: in-app bug reporting so users can flag issues with context.

## Rules
- **pnpm only** — never yarn or npm.
- **Soft deletes** — `deleted_at`, never hard DELETE. All queries filter `WHERE deleted_at IS NULL`.
- **No Postgres ENUMs** — TEXT columns validated in app code.
- **Wrap mutating transactions** in `withAuditUser(userId, fn)` from `lib/db-audit.ts` for audit attribution.
- **utils files must never import from component files** — extract shared enums/types to a leaf file (prevents circular-import TDZ crashes; check with `pnpm check:cycles`).
- **New migration ⇒ update `.claude/docs/schema.md`** in the same change.
- **UI**: neo-brutalist design system — read the `lib/colors.ts` header before styling; shared form styles in `lib/form-styles.ts`.
- **Forms are pages, not drawers**: every add/edit form is its own route
  (`<list>/new`, `<list>/[id]/edit`) rendered through `FormPage` with
  `FormDateField` for dates — follow `.claude/docs/code-guide.md` § Page-style
  Forms; migration checklist in `.claude/docs/todos/forms-todo.md`.
- **Per-page help**: use `PageInfo` from `components/page-info.tsx` (with `PageInfoSection`/`PageInfoNote` for the body) — the standardized ⓘ button in a page's title row (top right) that opens a "how this page works" modal. First use: debts page.
- **Custom touch gestures** (swipe, pull, drag) → follow `.claude/docs/code-guide.md` § Touch Gesture Conventions (axis-lock, `touch-action`, yield on `defaultPrevented`).
- **No `position: fixed` UI inside `#main-scroll`** (the layout's overflow scroller) — iOS clips fixed elements to the scroller's bounds, so bottom bars render invisible on phones while looking fine on desktop. Portal to `document.body` instead (see `components/page-action-bar.tsx`).
- **Runtime types lie for DB values.** ALL BIGINT ids (users, trips, expenses…) arrive as strings; NUMERIC fields typed `number` can be `null` (API `parseFloat(null)` → NaN → JSON serializes as null — e.g. `costConvertedUsd` on conversion-error rows). Never call number methods on raw API numerics (guard with `Number.isFinite`, or use `getUsdValue()` for expense amounts); never compare ids with `===` after a `Number()` cast — compare `String(a) === String(b)`. Gallery fixtures model runtime truth (string ids, `null` not `0`).
- **Leaving a page (cancel, save, delete, back) → `exitTo`** from `useExitTo()`,
  never a bare `router.push`/`router.replace` — otherwise swipe-back returns to the
  page you just left. See `.claude/docs/code-guide.md` § Navigation Chrome.
- **"Today" is the device's local date**: `localDateString()` (`utils/time`),
  or `useToday()` (`hooks/use-today`) in components that can sit open overnight.
  Never `new Date().toISOString().slice(0, 10)` — that's UTC, a day ahead on US
  evenings. Servers can't know the device's date; the client sends it.
  **Daily check-offs (supplements) use the log day instead**: `logDateString()` /
  `useLogDay()` — before 6am (`NIGHT_CUTOFF_HOUR`) it's still yesterday, so a 1am
  dose counts for last night.
- **Calendars start on Sunday** — every month grid / week row / weekday
  header is Sunday-first (`['S','M','T','W','T','F','S']`, column = `getDay()`).
- **Gate loading UI on `isPending`, never `isLoading`** — during the persisted
  cache restore `isLoading` is false with no data, so pages flash their empty
  state. See code-guide § Loading, Caching & Refresh.
- **`/gustavo` is force-static** (`app/gustavo/layout.tsx`; the client shell is
  `app-shell.tsx`) so every page, `[slug]`/`[id]` routes included, is CDN-cached.
  Never call `cookies()`/`headers()`/`auth()` in a server component under it —
  they silently come back empty — and per-user data must never reach a cached
  page. Middleware does the auth gating.
- **View state is in the URL**: a toggle, filter or sort that changes what a page
  shows goes through `useUrlView` (`hooks/use-url-view.ts`), so refresh and shared
  links open the same view. See code-guide § The view is in the URL.
- **State**: trip data lives in React state + Context (`app/providers/`); Zustand is for UI state only (filters, sort, view settings). Never `store.get()` inside computations.

## Branches & deploying
- Production: **https://gusfring.vercel.app** (Vercel project `gustavo`)
- `main` is the only active branch — push to `main` → Vercel auto-deploys.
- **Prod DB migrations are manual**: `pnpm db:migrate:prod` (uses .env.production.local). Nothing runs them automatically — coordinate with the deploy when a change needs a migration.
- `gh-pages` hosts the legacy static site — keep, don't touch.

## Local dev
- `pnpm docker:up` (Postgres 17 + Metabase) then `pnpm dev`
- **Port 3000 belongs to Ivan** — he usually has the app running there; never start
  a dev server on 3000. To verify in the browser, first try attaching to his server
  (`preview_start {url: "http://localhost:3000"}` — HMR already reflects your edits).
  Only if nothing is on 3000, start the `gustavo-dev` launch config (runs on **3100**).
  Never run both dev servers at once — they share `.next` and corrupt each other.
  He can start his mid-session, so re-check 3000 right before any `pnpm build` or
  dev-server start, not just at the start of the task.
- Verify: `pnpm tsc --noEmit`, `pnpm lint`, `pnpm build`
  - `pnpm lint` has ~25 files of pre-existing errors (React Compiler rules etc.)
    and Vercel builds skip lint (`ignoreDuringBuilds`) — before a push, lint the
    changed files (`pnpm exec eslint <files>`) and don't fix unrelated debt.
  - Don't run `pnpm build` in the main checkout while a dev server is up — it
    shares `.next`. Build in a throwaway worktree instead (deploy skill, step 1).
- Tests: `pnpm test` (Vitest, `tests/`) — DB-backed tests hit local docker Postgres, so `pnpm docker:up` first. Run at checkpoints when touching tested logic (OCC, and future real-logic suites).
- DB: localhost:5432, user `gus`, pass `yellow_shirt_dev`, db `gustavo_dev` (DBeaver); Metabase localhost:3001
- **Component gallery**: `localhost:3000/dev/gallery` — renders components/forms in
  isolation with mock data (`app/dev/gallery/fixtures.ts`). Dev-only: 404s in prod
  (layout gate) and skips auth (middleware exclusion). Use it to view/verify UI
  without clicking through app flows; add specimens when building new presentational
  components. Dev-only "Component gallery" link at the bottom of Settings.
- Migrations: `pnpm db:create-migration <name>`, `pnpm db:migrate`, reset with `pnpm db:reset`

## Doc map — read before working in an area
- **DB work (schema, migrations, queries)** → `.claude/docs/schema.md`
- **Repo structure, build, deployment detail** → `.claude/docs/repo-overview.md`
- **How the code is organized (App Router, patterns)** → `.claude/docs/code-guide.md`
- **Activity feed (audit timeline, intent, card merging)** → `.claude/docs/activity-feed.md`
- **Debts page (plans, proof math, settle lock, UI decisions)** → `.claude/docs/debts.md`
- **Supplements (daily stack, runs/Day X, calendar, 6am rule, pages)** → `.claude/docs/supplements.md`
- **Workouts (one per day, routine labels, List/Calendar page)** → `.claude/docs/workouts.md`
- **Watch (movies + TV: TMDB/OMDb cache, progress, ratings)** → `.claude/docs/watch.md`
- **Games / Fleetfall (engine, bots, save, scoped CSS, rules notes)** → `.claude/docs/fleetfall.md`
- **Permissions model** → schema.md § Permissions + `lib/permissions.ts` / `app/utils/permissions.ts`
- **Historical design plans** (point-in-time, may be stale) → `.claude/docs/plans/`
- **Idea/todo lists** → `.claude/docs/todos/`

## Key locations
- API routes: `app/api/` (App Router route handlers); auth: `app/auth.ts` checks the
  `allowed_emails` table at sign-in, and `requireAuthWithUserId` (`lib/api-helpers.ts`)
  re-checks it on every API request. Sign out only via `useSignOut()` (wipes the
  persisted query cache), never a bare `signOut()`.
- Debt calculation: `lib/debt.ts` + `lib/debt-proof.ts` (plans, proof math); debt UI: `app/components/debt/`
- Per-expense shares (even split, custom amounts, treats, tax refunds): `expenseShares()` in
  `lib/expense-shares.ts` — the one rule every debt/spend number uses; never divide a cost by hand
- Types: `lib/types.ts` (expenses), `lib/health-types.ts` (health)
- Migrations: `database/migrations/` (numbered SQL, runner `scripts/db/migrate.js`)
