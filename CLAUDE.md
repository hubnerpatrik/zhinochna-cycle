# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The user communicates in Czech — reply in Czech; code, comments, commits and docs stay in English.

## Project

Cycle Tracker: browser app for symptothermal cycle observations (calendar + Canvas temperature chart, PDF/XLSX/JSON export, import). Educational tool only — never add medical advice, contraception guidance or automated fertility assessment.

- Frontend: vanilla JavaScript ES modules (no framework), Vite, HTML Canvas, plain CSS. Entry: `index.html` → `bootstrap.js` → `app.js` (`startApplication`).
- Backend: Vercel serverless functions in `api/` (thin wrappers) with logic in `server/` (handlers take injected dependencies so tests run without a database).
- Data/auth: Neon Postgres (`cycle_private` schema, `migrations/*.sql`) and Neon Auth JWTs verified in `server/identity.js`.

## Commands

```bash
npm run check   # lint (syntax check) + tests + vite build — run before every commit
npm test        # node --test test/*.test.js
npm run e2e     # browser smoke tests of the new look's critical flows (e2e/, Playwright + Vite dev server with demo data)
node --test test/store.test.js                        # single test file
node --test --test-name-pattern="conflict" test/*.test.js  # tests matching a name
npm run dev     # Vite; set VITE_DEV_AUTH_BYPASS=true in .env.development.local for local UI without sign-in
                # (empty dev storage is seeded with a demo profile and map from dev/demo-data.js;
                # ?demo=garden = fixed garden story, ?demo=new = fresh unseeded account for the first run)
npx vercel dev  # full stack with API (needs .env with DATABASE_URL, VITE_NEON_AUTH_URL)
npm run db:migrate
```

Node ≥ 20.19 (`.nvmrc`). If `node` is not on PATH, say so instead of silently skipping checks.
`npm run lint` runs `node --check` over every `.js` file (`scripts/check-js.js`) and a minimal ESLint (`eslint.config.js`: only `no-undef` and `no-unused-vars`, no formatting rules). CI (`.github/workflows/ci.yml`) runs `npm run check` and `npm run e2e` on pushes to `main` and `develop` and on PRs.

## Architecture notes

- `store.js` — singleton `Store` holding UI state and the active map; `store.entries` is the active map's day records.
- `router.js` — screens and map pages with browser history; `app.js` `render()` re-renders the active map; `renderZoom()` changes geometry only.
- `active-map/` — chart interactions, gestures, mobile calendar/graph switching. `ui/` — modals and rendering pieces. `views/` — standalone screens.
- Persistence: `storage/local-storage-adapter.js` (per-account cache + upload queue) and `storage/cloud-storage-adapter.js`. Server stores the whole account state as one JSONB document (max 2 MB) with version compare-and-swap and idempotent `mutation_id` (`server/state-repository.js`). Do not break this conflict model.
- Auth: `bootstrap.js` owns the sign-in lifecycle (session checks, cloud setup) before calling `startApplication`; client logic is in `auth/`. `/api/auth/*` is rewritten (`vercel.json`) to `api/auth.js`, a proxy to Neon Auth. The dev auth bypass (`dev/local-preview.js`, isolated `cycle-development:` storage namespace) only works on localhost in Vite dev and is stripped from production builds.
- Endpoints: `api/state.js` (authenticated account state sync, logic in `server/state-repository.js`), `api/feedback.js` (UI-anchored feedback threads, see `docs/feedback.md`), `api/db_health.js`, and `api/share-map.js` (read-only shared map HTML; kept and tested but currently unused by the UI since the Share button was removed in 0.19.1). Cloud sync and recovery are described in `docs/cloud-storage.md`.
- `data-validation.js` normalizes all stored/imported data; `backup.js` handles the JSON backup embedded in PDF/XLSX/JSON exports — import reads that embedded backup, so export format changes must keep it parseable.
- New look (Variant D, "Cycle Garden", `?ui=d`): `garden/` (lazy chunk; `garden/spring/` scenes, `garden/chart/` chart page, `garden/auth-look.js` sign-in decor) and `styles/spring/`. `ui-variant.js` sets `html.theme-d`/`d-active`; `ui/variant-bridge.js` connects the garden to the classic app. The garden saves days through the classic path (`garden/spring/records.js` → `persistStore`). Keep the classic look and its data untouched: scope garden CSS that touches classic elements under `html.d-active`. Browser smoke tests of its flows are in `e2e/`.
- i18n: English source strings are the keys. `t()` in `i18n.js` looks up `messages[key]` as `[cs, sk, uk]` from `i18n/*.js`. Every new user-visible string needs Czech, Slovak and Ukrainian translations.

## Conventions

- Branches: work on `develop`; release by PR `develop → main`. No other branches for routine work. Don't commit or push unless asked.
- Commits: Conventional Commit subjects (`feat:`, `fix:`, `docs:`, `test:`, `chore:`), imperative, short.
- Record user-visible changes under `## Unreleased` in `CHANGELOG.md`.
- Releases (see `CONTRIBUTING.md`, `docs/release-notes.md`): bump `package.json` + `package-lock.json`, `currentRelease` in `release-notes.js` (with translations in `i18n/form-feedback.js`), changelog section, tag `vX.Y.Z` on `main`.
- Style: 2-space indent, LF, ES modules. No inline style writes from JS — toggle CSS classes (`ui/layout-classes.js`). Escape any user text inserted as HTML (`escapeHtml` in `views/view-utils.js`).
- Test-first: for behavior changes, write or update the failing test in `test/` first, confirm it fails, then implement until it passes. Never weaken or skip a test to make it pass. `test/setup.js` provides `MemoryStorage`.
- Mobile matters: check layouts at narrow widths (~320–390 px) as well as desktop.
- UI changes: always run a screenshot test — no exceptions, even for small CSS or icon tweaks. After `npm run check`, run `npm run dev` with `VITE_DEV_AUTH_BYPASS=true` (demo data is seeded), open the affected screens (including menus/dialogs the change touches) and take screenshots at ~320 px, ~390 px and desktop. Inspect them before reporting done, and show the user the relevant screenshots in the final report.
- Never commit secrets or personal data; `.env*` files are ignored except `.env.example`. `work/` is a local scratch area (ignored).
